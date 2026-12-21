from datetime import datetime, timezone
import uuid
from typing import Any, List, Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session
from sqlalchemy import desc, or_

from app.api import deps
from app.core.rate_limit import enforce_rate_limit
from app.models import AuditLog, Grievance, AIAnalysis, GrievanceEmbedding, GrievanceRelation, User
from app.schemas.enums import RoleEnum
from app.schemas.grievance import (
    AIAnalysisResult,
    ResponseDraftRequest,
    ResponseDraftResponse,
    RelatedGrievanceResponse,
)
from app.ai.ai_service import ai_client
from app.ai.embeddings import cosine_similarity, validate_bge_m3_embedding, coerce_vector
from app.services.duplicate_service import canonical_pair, evaluate_duplicate_candidate

router = APIRouter()


def build_ai_analysis_result(latest_ai: AIAnalysis, grievance: Grievance) -> AIAnalysisResult:
    """Build a consistent AIAnalysisResult payload for both grievance details and /ai-analysis."""
    ext = latest_ai.extracted_json or {}
    return AIAnalysisResult(
        language=ext.get("language"),
        issue_summary=ext.get("issue_summary"),
        category=ext.get("category"),
        subcategory=ext.get("subcategory"),
        location=ext.get("location", grievance.location),
        duration_days=ext.get("duration_days"),
        previously_reported=ext.get("previously_reported"),
        reported_to=ext.get("reported_to"),
        affected_scope=ext.get("affected_scope"),
        safety_signal=bool(ext.get("safety_signal", False)),
        essential_service_signal=bool(ext.get("essential_service_signal", False)),
        confidence=float(latest_ai.classification_confidence or 0.0),
        provider=latest_ai.provider or ext.get("provider"),
        model_name=latest_ai.model_name,
        model_version=latest_ai.model_version,
        fallback=bool(ext.get("fallback", False)),
        fallback_reason=latest_ai.fallback_reason or ext.get("fallback_reason"),
        status=latest_ai.status,
        stage=latest_ai.stage,
        scoring_breakdown=latest_ai.scoring_breakdown,
        priority_reasons=grievance.priority_reasons,
    )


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

    return build_ai_analysis_result(latest_ai, grievance)


@router.get("/grievances/{id}/related", response_model=List[RelatedGrievanceResponse])
def get_related_grievances(
    id: uuid.UUID,
    threshold: float = Query(0.75, ge=-1.0, le=1.0),
    limit: int = Query(5, ge=1, le=20),
    candidate_limit: int = Query(500, ge=1, le=2000),
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.require_role(["authority", "admin"])),
) -> Any:
    """
    Semantic similarity search scoped to grievances the caller is authorized to access.
    Uses pgvector cosine distance on PostgreSQL and exact cosine_similarity fallback on SQLite.
    """
    target_grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not target_grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    deps.assert_grievance_access(target_grievance, current_user)

    target_emb = db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == id).first()
    if target_emb is None or target_emb.embedding is None:
        return []

    target_vec = validate_bge_m3_embedding(target_emb.embedding)
    if target_vec is None:
        return []

    emb_query = (
        db.query(GrievanceEmbedding)
        .join(Grievance, GrievanceEmbedding.grievance_id == Grievance.id)
        .filter(
            GrievanceEmbedding.grievance_id != id,
            GrievanceEmbedding.embedding_model == target_emb.embedding_model,
        )
    )
    role = deps.get_user_role(current_user, default="authority")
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

    dialect_name = db.bind.dialect.name if db.bind is not None else "sqlite"
    results = []
    if dialect_name == "postgresql":
        distance_expr = GrievanceEmbedding.embedding.cosine_distance(target_vec)
        rows = (
            emb_query.add_columns((1.0 - distance_expr).label("sim_score"))
            .order_by(distance_expr.asc())
            .limit(candidate_limit)
            .all()
        )
        for other, sim_score in rows:
            score = float(sim_score) if sim_score is not None else None
            if score is None or score < threshold:
                continue
            g = other.grievance
            if g:
                decision = evaluate_duplicate_candidate(target_grievance, g, score)
                rel_type = decision.proposed_relation or ("DUPLICATE" if score >= 0.85 else "RELATED")
                if rel_type == "POTENTIAL_DUPLICATE":
                    rel_type = "DUPLICATE"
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
    else:
        all_embeddings = emb_query.order_by(desc(Grievance.created_at)).limit(candidate_limit).all()
        for other in all_embeddings:
            other_vec = validate_bge_m3_embedding(other.embedding)
            if other_vec is None:
                continue
            score = cosine_similarity(target_vec, other_vec)
            if score is None or score < threshold:
                continue
            g = other.grievance
            if g:
                decision = evaluate_duplicate_candidate(target_grievance, g, score)
                rel_type = decision.proposed_relation or ("DUPLICATE" if score >= 0.85 else "RELATED")
                if rel_type == "POTENTIAL_DUPLICATE":
                    rel_type = "DUPLICATE"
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


class DuplicateReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    target_id: uuid.UUID
    decision: Literal["CONFIRMED", "REJECTED"]
    primary_id: Optional[uuid.UUID] = None
    reason: str = Field(..., min_length=3, max_length=1000)
    relation_type: Literal["DUPLICATE", "RELATED", "UNRELATED"] = "DUPLICATE"


@router.get("/grievances/{id}/duplicate-evaluate")
def evaluate_duplicate_pair(
    id: uuid.UUID,
    target_id: uuid.UUID = Query(...),
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.require_role(["authority", "admin"])),
) -> Any:
    """Evaluate contextual duplicate decision and existing review state for a pair of grievances."""
    if id == target_id:
        raise HTTPException(status_code=400, detail="Cannot compare a grievance with itself.")

    g_a = db.query(Grievance).filter(Grievance.id == id).first()
    g_b = db.query(Grievance).filter(Grievance.id == target_id).first()
    if not g_a or not g_b:
        raise HTTPException(status_code=404, detail="One or both grievances not found.")

    deps.assert_grievance_access(g_a, current_user)
    deps.assert_grievance_access(g_b, current_user)

    emb_a = db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == id).first()
    emb_b = db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == target_id).first()
    vec_a = validate_bge_m3_embedding(emb_a.embedding) if emb_a is not None else None
    vec_b = validate_bge_m3_embedding(emb_b.embedding) if emb_b is not None else None
    sim = cosine_similarity(vec_a, vec_b) if (vec_a is not None and vec_b is not None) else None

    decision = evaluate_duplicate_candidate(g_a, g_b, sim)
    pair_a, pair_b = canonical_pair(id, target_id)
    existing_rel = db.query(GrievanceRelation).filter(
        GrievanceRelation.grievance_id_a == pair_a,
        GrievanceRelation.grievance_id_b == pair_b,
    ).first()

    return {
        "grievance_id": str(id),
        "target_id": str(target_id),
        "decision": decision.to_dict(),
        "review_state": existing_rel.review_state if existing_rel else None,
        "relation_type": existing_rel.relation_type if existing_rel else None,
        "primary_grievance_id": str(existing_rel.primary_grievance_id) if existing_rel and existing_rel.primary_grievance_id else None,
        "confirmed_by": str(existing_rel.confirmed_by) if existing_rel and existing_rel.confirmed_by else None,
        "confirmed_at": existing_rel.confirmed_at.isoformat() if existing_rel and existing_rel.confirmed_at else None,
        "review_reason": existing_rel.review_reason if existing_rel else None,
    }


@router.post("/grievances/{id}/duplicate-review")
def submit_duplicate_review(
    id: uuid.UUID,
    payload: DuplicateReviewRequest,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.require_role(["authority", "admin"])),
) -> Any:
    """
    Persistently confirm or reject a duplicate/related relation without erasing or closing either case.
    """
    if id == payload.target_id:
        raise HTTPException(status_code=400, detail="Cannot link a grievance to itself.")

    g_a = db.query(Grievance).filter(Grievance.id == id).first()
    g_b = db.query(Grievance).filter(Grievance.id == payload.target_id).first()
    if not g_a or not g_b:
        raise HTTPException(status_code=404, detail="One or both grievances not found.")

    deps.assert_grievance_access(g_a, current_user)
    deps.assert_grievance_access(g_b, current_user)

    chosen_primary = payload.primary_id
    if payload.decision == "CONFIRMED":
        if chosen_primary is None:
            chosen_primary = payload.target_id
        if chosen_primary not in {id, payload.target_id}:
            raise HTTPException(status_code=400, detail="primary_id must be one of the two compared grievances.")
        # Prevent circular or chained primary assignment
        other_id = id if chosen_primary == payload.target_id else payload.target_id
        existing_as_dup = db.query(GrievanceRelation).filter(
            GrievanceRelation.review_state == "CONFIRMED",
            GrievanceRelation.relation_type == "DUPLICATE",
            or_(GrievanceRelation.grievance_id_a == chosen_primary, GrievanceRelation.grievance_id_b == chosen_primary),
            GrievanceRelation.primary_grievance_id != chosen_primary,
            GrievanceRelation.primary_grievance_id.isnot(None),
        ).first()
        if existing_as_dup:
            raise HTTPException(
                status_code=409,
                detail="Chosen primary grievance is already confirmed as a duplicate of another case.",
            )
    else:
        chosen_primary = None

    pair_a, pair_b = canonical_pair(id, payload.target_id)
    existing_rel = db.query(GrievanceRelation).filter(
        GrievanceRelation.grievance_id_a == pair_a,
        GrievanceRelation.grievance_id_b == pair_b,
    ).first()

    final_rel_type = "UNRELATED" if payload.decision == "REJECTED" else payload.relation_type

    if existing_rel and existing_rel.review_state in {"CONFIRMED", "REJECTED"}:
        same_decision = (
            existing_rel.review_state == payload.decision
            and existing_rel.relation_type == final_rel_type
            and existing_rel.primary_grievance_id == chosen_primary
        )
        if same_decision:
            return {
                "id": str(existing_rel.id),
                "review_state": existing_rel.review_state,
                "relation_type": existing_rel.relation_type,
                "primary_grievance_id": str(existing_rel.primary_grievance_id) if existing_rel.primary_grievance_id else None,
                "similarity_score": float(existing_rel.similarity_score),
                "confirmed_by": str(existing_rel.confirmed_by) if existing_rel.confirmed_by else None,
                "confirmed_at": existing_rel.confirmed_at.isoformat() if existing_rel.confirmed_at else None,
                "idempotent": True,
            }
        raise HTTPException(
            status_code=409,
            detail=f"Relation already {existing_rel.review_state.lower()} by another reviewer.",
        )

    emb_a = db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == id).first()
    emb_b = db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == payload.target_id).first()
    vec_a = validate_bge_m3_embedding(emb_a.embedding) if emb_a is not None else None
    vec_b = validate_bge_m3_embedding(emb_b.embedding) if emb_b is not None else None
    sim = cosine_similarity(vec_a, vec_b) if (vec_a is not None and vec_b is not None) else None
    decision = evaluate_duplicate_candidate(g_a, g_b, sim)

    now = datetime.now(timezone.utc)
    if existing_rel is None:
        existing_rel = GrievanceRelation(
            grievance_id_a=pair_a,
            grievance_id_b=pair_b,
            similarity_score=round(sim, 3) if sim is not None else 0.0,
            relation_type=final_rel_type,
            review_state=payload.decision,
            primary_grievance_id=chosen_primary,
            review_reason=payload.reason.strip(),
            policy_version=decision.policy_version,
            context_summary=decision.to_dict(),
            confirmed_by=current_user.id,
            confirmed_at=now,
        )
        db.add(existing_rel)
    else:
        existing_rel.relation_type = final_rel_type
        existing_rel.review_state = payload.decision
        existing_rel.primary_grievance_id = chosen_primary
        existing_rel.review_reason = payload.reason.strip()
        existing_rel.policy_version = decision.policy_version
        existing_rel.context_summary = decision.to_dict()
        existing_rel.confirmed_by = current_user.id
        existing_rel.confirmed_at = now

    db.flush()
    from app.services.audit_service import record_audit_log
    record_audit_log(
        db,
        actor_id=current_user.id,
        action=f"DUPLICATE_REVIEW_{payload.decision}",
        entity_type="grievance_relation",
        entity_id=existing_rel.id,
        metadata_json={
            "grievance_id": str(id),
            "target_id": str(payload.target_id),
            "primary_grievance_id": str(chosen_primary) if chosen_primary else None,
            "relation_type": final_rel_type,
            "reason": payload.reason.strip(),
        },
    )
    db.commit()
    db.refresh(existing_rel)

    return {
        "id": str(existing_rel.id),
        "review_state": existing_rel.review_state,
        "relation_type": existing_rel.relation_type,
        "primary_grievance_id": str(existing_rel.primary_grievance_id) if existing_rel.primary_grievance_id else None,
        "similarity_score": float(existing_rel.similarity_score),
        "confirmed_by": str(existing_rel.confirmed_by) if existing_rel.confirmed_by else None,
        "confirmed_at": existing_rel.confirmed_at.isoformat() if existing_rel.confirmed_at else None,
        "idempotent": False,
    }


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
