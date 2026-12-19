import uuid
import asyncio
import logging
from sqlalchemy import or_
from app.models import Category, Grievance, GrievanceEmbedding, AIAnalysis, GrievanceRelation, Subcategory
from app.ai.ai_service import ai_client
from app.ai.embeddings import cosine_similarity, validate_bge_m3_embedding
from app.core.database import SessionLocal
from app.services.routing_service import apply_routing, TERMINAL_STATUSES

logger = logging.getLogger(__name__)


def _store_embedding_and_relations(
    db,
    grievance_id: uuid.UUID,
    embedding: list[float],
    *,
    input_revision: int = 1,
    embedding_model: str = "bge-m3",
) -> None:
    """Persist validated BGE-M3 embedding and record semantic duplicate/related links."""
    validated = validate_bge_m3_embedding(embedding)
    if validated is None:
        return

    existing_emb = db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == grievance_id).first()
    if existing_emb is None:
        db.add(
            GrievanceEmbedding(
                grievance_id=grievance_id,
                embedding=validated,
                embedding_model=embedding_model,
                input_revision=input_revision,
            )
        )
        db.flush()
    else:
        existing_emb.embedding = validated
        existing_emb.embedding_model = embedding_model
        existing_emb.input_revision = input_revision

    current_grievance = db.query(Grievance).filter(Grievance.id == grievance_id).first()
    previous_embeddings = db.query(GrievanceEmbedding).filter(
        GrievanceEmbedding.grievance_id != grievance_id,
        GrievanceEmbedding.embedding_model == embedding_model,
    ).all()

    from app.services.duplicate_service import canonical_pair, evaluate_duplicate_candidate

    for prev in previous_embeddings:
        if prev.embedding is None:
            continue
        prev_vec = validate_bge_m3_embedding(prev.embedding)
        if prev_vec is None:
            continue
        score = cosine_similarity(validated, prev_vec)
        if score is None or score < 0.75:
            continue

        other_grievance = prev.grievance or db.query(Grievance).filter(Grievance.id == prev.grievance_id).first()
        if not current_grievance or not other_grievance:
            continue

        decision = evaluate_duplicate_candidate(current_grievance, other_grievance, score)
        if decision.proposed_relation is None:
            continue

        pair_a, pair_b = canonical_pair(grievance_id, prev.grievance_id)
        existing_rel = db.query(GrievanceRelation).filter(
            GrievanceRelation.grievance_id_a == pair_a,
            GrievanceRelation.grievance_id_b == pair_b,
        ).first()
        if existing_rel is None:
            db.add(
                GrievanceRelation(
                    grievance_id_a=pair_a,
                    grievance_id_b=pair_b,
                    similarity_score=round(score, 3),
                    relation_type=decision.proposed_relation,
                    review_state="PROPOSED",
                    policy_version=decision.policy_version,
                    context_summary=decision.to_dict(),
                )
            )
        elif existing_rel.review_state == "PROPOSED":
            # Update unreviewed score/proposal without touching CONFIRMED or REJECTED human decisions
            existing_rel.similarity_score = round(score, 3)
            existing_rel.relation_type = decision.proposed_relation
            existing_rel.policy_version = decision.policy_version
            existing_rel.context_summary = decision.to_dict()


def _match_predicted_taxonomy(db, analysis_data: dict) -> tuple[uuid.UUID | None, uuid.UUID | None]:
    """Resolve predicted category and subcategory IDs from NLU output."""
    cat_name = analysis_data.get("category")
    if not cat_name:
        return None, None
    matched_cat = db.query(Category).filter(Category.name.ilike(f"%{cat_name.strip()}%")).first()
    if not matched_cat:
        return None, None

    subcat_name = analysis_data.get("subcategory")
    if not subcat_name:
        return matched_cat.id, None
    matched_sub = db.query(Subcategory).filter(
        Subcategory.category_id == matched_cat.id,
        Subcategory.name.ilike(f"%{subcat_name.strip()}%"),
    ).first()
    return matched_cat.id, matched_sub.id if matched_sub else None


def _build_unavailable_analysis_payload(fallback_reason: str) -> dict:
    return {
        "language": "unknown",
        "issue_summary": None,
        "category": "Other",
        "subcategory": None,
        "location": None,
        "duration_days": 1,
        "previously_reported": False,
        "reported_to": None,
        "affected_scope": "Individual",
        "safety_signal": False,
        "essential_service_signal": False,
        "confidence": 0.0,
        "provider": "unavailable",
        "model_name": "unknown",
        "model_version": "unknown",
        "fallback": True,
        "fallback_reason": fallback_reason,
    }


async def process_grievance_ai(grievance_id: uuid.UUID):
    """
    Background task to process grievance with AI without holding a DB pool
    connection open across slow external LLM HTTP calls:
    1. Load grievance text & input_revision, then close session before network I/O
    2. Run embedding & NLU extraction independently (return_exceptions=True)
    3. Re-acquire DB session, verify revision/human-review/terminal guards, then persist
    """
    text_content = ""
    location = None
    target_revision = 1
    db = SessionLocal()
    try:
        grievance = db.query(Grievance).filter(Grievance.id == grievance_id).first()
        if not grievance or grievance.status in TERMINAL_STATUSES:
            return
        text_content = f"{grievance.title or ''}\n{grievance.description}".strip()
        location = grievance.location
        target_revision = grievance.input_revision or 1
    finally:
        db.close()

    emb_res, nlu_res = await asyncio.gather(
        ai_client.generate_embedding(text_content),
        ai_client.analyze_grievance(text=text_content, location=location),
        return_exceptions=True,
    )

    embedding = emb_res if isinstance(emb_res, list) else None
    if isinstance(nlu_res, dict):
        analysis_data = nlu_res
    else:
        logger.warning(f"NLU analysis raised exception for {grievance_id}: {nlu_res}")
        analysis_data = _build_unavailable_analysis_payload("analysis_exception")

    db = SessionLocal()
    try:
        grievance = db.query(Grievance).filter(Grievance.id == grievance_id).first()
        if not grievance:
            return

        # Stale-write protection: never overwrite newer text, human decision, or terminal status
        current_revision = grievance.input_revision or 1
        if current_revision != target_revision or grievance.human_reviewed_at is not None or grievance.status in TERMINAL_STATUSES:
            stale_record = AIAnalysis(
                grievance_id=grievance_id,
                model_name=analysis_data.get("model_name") or "unknown",
                model_version=analysis_data.get("model_version") or "unknown",
                provider=analysis_data.get("provider") or "unknown",
                fallback_reason="stale_or_human_reviewed",
                input_revision=target_revision,
                stage="STALE_SKIPPED",
                extracted_json=analysis_data,
                classification_confidence=analysis_data.get("confidence", 0.0),
                status="SKIPPED_STALE",
            )
            db.add(stale_record)
            db.commit()
            return

        if embedding is not None:
            _store_embedding_and_relations(
                db,
                grievance_id,
                embedding,
                input_revision=target_revision,
                embedding_model=ai_client.embed_model,
            )

        pred_cat_id, pred_subcat_id = _match_predicted_taxonomy(db, analysis_data)
        is_fallback = bool(analysis_data.get("fallback"))
        ai_status = "LOW_CONFIDENCE" if is_fallback else "COMPLETED"
        stage = "UNAVAILABLE" if analysis_data.get("provider") == "unavailable" else ("FALLBACK" if is_fallback else "COMPLETED")

        # Update existing PENDING placeholder for this revision if present, else insert new
        pending_row = db.query(AIAnalysis).filter(
            AIAnalysis.grievance_id == grievance_id,
            AIAnalysis.status == "PENDING",
        ).order_by(AIAnalysis.created_at.desc()).first()

        if pending_row:
            pending_row.model_name = analysis_data.get("model_name") or "unknown"
            pending_row.model_version = analysis_data.get("model_version") or "unknown"
            pending_row.provider = analysis_data.get("provider") or "unknown"
            pending_row.fallback_reason = analysis_data.get("fallback_reason")
            pending_row.input_revision = target_revision
            pending_row.stage = stage
            pending_row.extracted_json = analysis_data
            pending_row.predicted_category_id = pred_cat_id
            pending_row.predicted_subcategory_id = pred_subcat_id
            pending_row.classification_confidence = analysis_data.get("confidence", 0.0)
            pending_row.priority_signals = {
                "safety_signal": bool(analysis_data.get("safety_signal", False)),
                "essential_service_signal": bool(analysis_data.get("essential_service_signal", False)),
                "affected_scope": analysis_data.get("affected_scope", "Individual"),
            }
            pending_row.status = ai_status
        else:
            ai_analysis = AIAnalysis(
                grievance_id=grievance_id,
                model_name=analysis_data.get("model_name") or "unknown",
                model_version=analysis_data.get("model_version") or "unknown",
                provider=analysis_data.get("provider") or "unknown",
                fallback_reason=analysis_data.get("fallback_reason"),
                input_revision=target_revision,
                stage=stage,
                extracted_json=analysis_data,
                predicted_category_id=pred_cat_id,
                predicted_subcategory_id=pred_subcat_id,
                classification_confidence=analysis_data.get("confidence", 0.0),
                priority_signals={
                    "safety_signal": bool(analysis_data.get("safety_signal", False)),
                    "essential_service_signal": bool(analysis_data.get("essential_service_signal", False)),
                    "affected_scope": analysis_data.get("affected_scope", "Individual"),
                },
                status=ai_status,
            )
            db.add(ai_analysis)

        db.commit()
        apply_routing(db, grievance_id)

    except Exception as e:
        logger.error(f"Error in background AI task: {e}")
        db.rollback()
    finally:
        db.close()


async def repair_missing_embeddings(db, *, dry_run: bool = True, batch_size: int = 50) -> dict:
    """
    Idempotent, resumable embedding repair for grievances missing a compatible embedding.
    Preserves existing valid rows.
    """
    existing_ids = {
        row.grievance_id
        for row in db.query(GrievanceEmbedding.grievance_id)
        .filter(GrievanceEmbedding.embedding_model == ai_client.embed_model)
        .all()
    }
    candidates = (
        db.query(Grievance)
        .order_by(Grievance.created_at.asc())
        .all()
    )
    missing = [g for g in candidates if g.id not in existing_ids]
    if dry_run:
        return {"dry_run": True, "missing_count": len(missing), "repaired_count": 0}

    repaired = 0
    for g in missing[:batch_size]:
        text_content = f"{g.title or ''}\n{g.description}".strip()
        vec = await ai_client.generate_embedding(text_content)
        if vec is not None:
            _store_embedding_and_relations(
                db,
                g.id,
                vec,
                input_revision=g.input_revision or 1,
                embedding_model=ai_client.embed_model,
            )
            repaired += 1
    db.commit()
    return {"dry_run": False, "missing_count": len(missing), "repaired_count": repaired}


def recover_pending_ai_tasks(limit: int = 20) -> int:
    """Recover PENDING AIAnalysis rows left behind after a process restart."""
    db = SessionLocal()
    try:
        pending_ids = [
            row.grievance_id
            for row in db.query(AIAnalysis.grievance_id)
            .filter(AIAnalysis.status == "PENDING")
            .distinct()
            .limit(limit)
            .all()
        ]
    finally:
        db.close()

    for gid in pending_ids:
        process_grievance_ai_sync(gid)
    return len(pending_ids)


def process_grievance_ai_sync(grievance_id: uuid.UUID):
    """Synchronous wrapper for FastAPI BackgroundTasks."""
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            asyncio.create_task(process_grievance_ai(grievance_id))
        else:
            asyncio.run(process_grievance_ai(grievance_id))
    except RuntimeError:
        asyncio.run(process_grievance_ai(grievance_id))
