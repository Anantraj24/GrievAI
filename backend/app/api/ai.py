import uuid
from typing import Any, List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc, or_

from app.api import deps
from app.core.rate_limit import enforce_rate_limit
from app.models import Grievance, AIAnalysis, GrievanceEmbedding, User
from app.schemas.enums import RoleEnum
from app.schemas.grievance import (
    AIAnalysisResult,
    ResponseDraftRequest,
    ResponseDraftResponse,
    RelatedGrievanceResponse,
)
from app.ai.ai_service import ai_client

router = APIRouter()


def cosine_similarity(v1: List[float], v2: List[float]) -> float:
    """Compute cosine similarity between two float vectors."""
    if not v1 or not v2 or len(v1) != len(v2):
        return 0.0
    dot = sum(a * b for a, b in zip(v1, v2))
    norm_a = sum(a * a for a in v1) ** 0.5
    norm_b = sum(b * b for b in v2) ** 0.5
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm_a * norm_b)))


@router.get("/grievances/{id}/ai-analysis", response_model=AIAnalysisResult)
def get_grievance_ai_analysis(
    id: uuid.UUID,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """
    Fetch the latest structured AI analysis for a grievance with object-level authorization.
    """
    grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    deps.assert_grievance_access(
        grievance,
        current_user,
        student_detail="Unauthorized to view this grievance analysis.",
    )

    latest_ai = db.query(AIAnalysis).filter(
        AIAnalysis.grievance_id == id
    ).order_by(desc(AIAnalysis.created_at)).first()

    if not latest_ai:
        raise HTTPException(status_code=404, detail="AI analysis not yet generated for this grievance.")

    ext = latest_ai.extracted_json or {}
    return AIAnalysisResult(
        language=ext.get("language", "English"),
        issue_summary=ext.get("issue_summary", grievance.description[:100]),
        category=ext.get("category"),
        subcategory=ext.get("subcategory"),
        location=ext.get("location", grievance.location),
        duration_days=ext.get("duration_days", 1),
        previously_reported=ext.get("previously_reported", False),
        reported_to=ext.get("reported_to"),
        affected_scope=ext.get("affected_scope", "Individual"),
        safety_signal=ext.get("safety_signal", False),
        essential_service_signal=ext.get("essential_service_signal", False),
        confidence=float(latest_ai.classification_confidence or 0.0),
    )


@router.get("/grievances/{id}/related", response_model=List[RelatedGrievanceResponse])
def get_related_grievances(
    id: uuid.UUID,
    threshold: float = Query(0.65, ge=0.0, le=1.0),
    limit: int = Query(5, ge=1, le=20),
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.require_role(["authority", "admin"])),
) -> Any:
    """
    Semantic similarity search scoped to grievances the caller is authorized to access.
    """
    target_grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not target_grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    deps.assert_grievance_access(target_grievance, current_user)

    target_emb = db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == id).first()
    if not target_emb or not target_emb.embedding:
        return []

    target_vec = target_emb.embedding
    if isinstance(target_vec, dict) or not isinstance(target_vec, list):
        target_vec = list(target_vec)

    emb_query = (
        db.query(GrievanceEmbedding)
        .join(Grievance, GrievanceEmbedding.grievance_id == Grievance.id)
        .filter(GrievanceEmbedding.grievance_id != id)
    )
    role = current_user.role.name.lower() if current_user.role else "authority"
    if role == RoleEnum.AUTHORITY.value:
        if current_user.department_id:
            emb_query = emb_query.filter(
                or_(
                    Grievance.assigned_department_id == current_user.department_id,
                    Grievance.assigned_authority_id == current_user.id,
                    Grievance.assigned_department_id.is_(None),
                )
            )
        else:
            emb_query = emb_query.filter(
                or_(
                    Grievance.assigned_authority_id == current_user.id,
                    Grievance.assigned_department_id.is_(None),
                )
            )

    all_embeddings = emb_query.order_by(desc(Grievance.created_at)).limit(500).all()

    results = []
    for other in all_embeddings:
        other_vec = other.embedding
        if isinstance(other_vec, dict) or not isinstance(other_vec, list):
            other_vec = list(other_vec)

        score = cosine_similarity(target_vec, other_vec)
        if score >= threshold:
            g = other.grievance
            if g:
                rel_type = "DUPLICATE" if score >= 0.85 else "RELATED"
                results.append(RelatedGrievanceResponse(
                    id=g.id,
                    grievance_code=g.grievance_code,
                    title=g.title,
                    description=g.description,
                    status=g.status,
                    category=g.category.name if g.category else None,
                    similarity_score=round(score, 3),
                    relation_type=rel_type,
                    created_at=g.created_at,
                ))

    results.sort(key=lambda x: x.similarity_score, reverse=True)
    return results[:limit]


@router.post(
    "/grievances/{id}/response-draft",
    response_model=ResponseDraftResponse,
    dependencies=[Depends(enforce_rate_limit("ai_response_draft", limit=30, window_seconds=60))],
)
async def generate_response_draft(
    id: uuid.UUID,
    draft_req: ResponseDraftRequest,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.require_role(["authority", "admin"])),
) -> Any:
    """
    Generate an AI response draft for authorities with adjustable tone (Formal, Empathetic, Direct).
    """
    grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    deps.assert_grievance_access(grievance, current_user)

    tone = draft_req.tone
    resolution_context = f"Category: {grievance.category.name if grievance.category else 'General'}. Status: {grievance.status}."

    draft_text = await ai_client.draft_response(
        grievance_text=f"{grievance.title or ''}\n{grievance.description}",
        resolution_notes=resolution_context,
        tone=tone,
    )

    return ResponseDraftResponse(
        draft=draft_text,
        tone=tone,
    )
