import uuid
import asyncio
import logging
from typing import List
from sqlalchemy import or_
from app.models import Grievance, GrievanceEmbedding, AIAnalysis, GrievanceRelation
from app.ai.ai_service import ai_client
from app.core.database import SessionLocal
from app.services.routing_service import apply_routing
from app.api.ai import cosine_similarity

logger = logging.getLogger(__name__)

async def process_grievance_ai(grievance_id: uuid.UUID):
    """
    Background task to process grievance with AI without holding a DB pool
    connection open across slow external LLM HTTP calls:
    1. Load grievance text & close session before network I/O
    2. Run embedding & NLU extraction concurrently
    3. Re-acquire DB session to persist embeddings, duplicate relations, analysis & routing
    """
    text_content = ""
    location = None
    db = SessionLocal()
    try:
        grievance = db.query(Grievance).filter(Grievance.id == grievance_id).first()
        if not grievance:
            return
        text_content = f"{grievance.title or ''}\n{grievance.description}".strip()
        location = grievance.location
    finally:
        db.close()

    # Run external AI HTTP calls with zero DB connections checked out
    embedding, analysis_data = await asyncio.gather(
        ai_client.generate_embedding(text_content),
        ai_client.analyze_grievance(text=text_content, location=location),
    )

    db = SessionLocal()
    try:
        grievance = db.query(Grievance).filter(Grievance.id == grievance_id).first()
        if not grievance:
            return

        # 1. Save Embeddings
        if embedding and len(embedding) == 1024:
            existing_emb = db.query(GrievanceEmbedding).filter(GrievanceEmbedding.grievance_id == grievance_id).first()
            if not existing_emb:
                db_embedding = GrievanceEmbedding(
                    grievance_id=grievance_id,
                    embedding=embedding,
                    embedding_model="bge-m3"
                )
                db.add(db_embedding)
                db.flush()

            # 2. Semantic Similarity Scan against previous embeddings
            previous_embeddings = db.query(GrievanceEmbedding).filter(
                GrievanceEmbedding.grievance_id != grievance_id
            ).all()

            for prev in previous_embeddings:
                if prev.embedding:
                    score = cosine_similarity(list(embedding), list(prev.embedding))
                    if score >= 0.75:
                        rel_type = "DUPLICATE" if score >= 0.85 else "RELATED"
                        existing_rel = db.query(GrievanceRelation).filter(
                            or_(
                                (GrievanceRelation.grievance_id_a == grievance_id) & (GrievanceRelation.grievance_id_b == prev.grievance_id),
                                (GrievanceRelation.grievance_id_a == prev.grievance_id) & (GrievanceRelation.grievance_id_b == grievance_id)
                            )
                        ).first()
                        if not existing_rel:
                            rel = GrievanceRelation(
                                grievance_id_a=grievance_id,
                                grievance_id_b=prev.grievance_id,
                                similarity_score=round(score, 3),
                                relation_type=rel_type
                            )
                            db.add(rel)

        # 3. Store Structured NLU Analysis
        pred_cat_id = None
        pred_subcat_id = None
        from app.models import Category, Subcategory
        if analysis_data.get("category"):
            matched_c = db.query(Category).filter(Category.name.ilike(f"%{analysis_data.get('category').strip()}%")).first()
            if matched_c:
                pred_cat_id = matched_c.id
                if analysis_data.get("subcategory"):
                    matched_sc = db.query(Subcategory).filter(
                        Subcategory.category_id == matched_c.id,
                        Subcategory.name.ilike(f"%{analysis_data.get('subcategory').strip()}%")
                    ).first()
                    if matched_sc:
                        pred_subcat_id = matched_sc.id

        ai_analysis = AIAnalysis(
            grievance_id=grievance_id,
            model_name="llama3",
            extracted_json=analysis_data,
            predicted_category_id=pred_cat_id,
            predicted_subcategory_id=pred_subcat_id,
            classification_confidence=analysis_data.get("confidence", 0.0),
            priority_signals={
                "safety_signal": analysis_data.get("safety_signal", False),
                "essential_service_signal": analysis_data.get("essential_service_signal", False),
                "affected_scope": analysis_data.get("affected_scope", "Individual")
            },
            status="COMPLETED" if not analysis_data.get("fallback") else "LOW_CONFIDENCE"
        )
        db.add(ai_analysis)
        db.commit()

        # 4. Apply Deterministic Priority & Routing
        apply_routing(db, grievance_id)

    except Exception as e:
        logger.error(f"Error in background AI task: {e}")
        db.rollback()
    finally:
        db.close()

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
