from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, List, Literal
from uuid import UUID
from datetime import datetime
from app.schemas.enums import GrievanceStatus

class GrievanceBase(BaseModel):
    title: Optional[str] = Field(None, max_length=200)
    description: str = Field(..., min_length=1, max_length=10000, description="The raw natural-language complaint")
    location: Optional[str] = Field(None, max_length=300)
    incident_date: Optional[datetime] = None
    is_anonymous: bool = False

class GrievanceCreate(GrievanceBase):
    category_id: Optional[UUID] = None
    subcategory_id: Optional[UUID] = None

class TriagePreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = Field(None, max_length=200)
    description: str = Field(..., min_length=15, max_length=4000)
    location: Optional[str] = Field(None, max_length=300)
    category_id: Optional[UUID] = None
    use_ai: bool = False


class TriagePreviewResponse(BaseModel):
    mode: Literal["rule_based_preliminary", "ollama_live", "rule_fallback"]
    is_real_ai: bool
    provider: str
    model_name: Optional[str] = None
    fallback: bool = False
    fallback_reason: Optional[str] = None
    category: str
    subcategory: Optional[str] = None
    recommended_department: str
    routing_reason: str
    priority: str
    priority_reasons: List[str]
    scoring_breakdown: dict
    confidence: float = Field(..., ge=0.0, le=1.0)
    issue_summary: str
    safety_signal: bool = False


class StatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: GrievanceStatus
    reason: Optional[str] = Field(None, max_length=4000)

class AssignmentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assigned_to_user_id: UUID
    department_id: Optional[UUID] = None
    notes: Optional[str] = Field(None, max_length=1000)


class TriageCorrectionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category_id: Optional[UUID] = None
    subcategory_id: Optional[UUID] = None
    priority: Optional[Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]] = None
    assigned_department_id: Optional[UUID] = None
    assigned_to_user_id: Optional[UUID] = None
    reason: str = Field(..., min_length=3, max_length=1000)
    expected_revision: Optional[int] = Field(None, ge=1)

class CommentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    content: str = Field(..., min_length=1, max_length=5000)
    is_internal_only: bool = False

class CommentResponse(BaseModel):
    id: UUID
    author_id: UUID
    author_name: Optional[str] = None
    author_role: Optional[str] = None
    content: str
    is_internal_only: bool = False
    created_at: datetime

    class Config:
        from_attributes = True

class EvidenceResponse(BaseModel):
    id: UUID
    original_filename: str
    mime_type: str
    file_size_bytes: int
    storage_key: str
    is_resolution_evidence: bool = False
    created_at: datetime

    class Config:
        from_attributes = True

class StatusHistoryResponse(BaseModel):
    id: UUID
    actor_id: UUID
    actor_name: Optional[str] = None
    previous_status: Optional[str] = None
    new_status: str
    reason: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

class AIAnalysisResult(BaseModel):
    language: Optional[str] = None
    issue_summary: Optional[str] = None
    category: Optional[str] = None
    subcategory: Optional[str] = None
    location: Optional[str] = None
    duration_days: Optional[int] = None
    previously_reported: Optional[bool] = None
    reported_to: Optional[str] = None
    affected_scope: Optional[str] = None
    safety_signal: bool = False
    essential_service_signal: bool = False
    confidence: float = Field(..., ge=0, le=1)
    provider: Optional[str] = None
    model_name: Optional[str] = None
    model_version: Optional[str] = None
    fallback: bool = False
    fallback_reason: Optional[str] = None
    status: Optional[str] = None
    stage: Optional[str] = None
    scoring_breakdown: Optional[dict] = None
    priority_reasons: Optional[List[str]] = None

class FeedbackCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: int = Field(..., ge=1, le=5)
    ease_of_use: Optional[int] = Field(None, ge=1, le=5)
    accessibility_rating: Optional[int] = Field(None, ge=1, le=5)
    response_time_rating: Optional[int] = Field(None, ge=1, le=5)
    tags: Optional[List[str]] = Field(None, max_length=10)
    feedback_text: Optional[str] = Field(None, max_length=2000)

class FeedbackResponse(BaseModel):
    id: UUID
    rating: int
    ease_of_use: Optional[int] = None
    accessibility_rating: Optional[int] = None
    response_time_rating: Optional[int] = None
    tags: Optional[List[str]] = None
    feedback_text: Optional[str] = None
    submitted_at: datetime

    class Config:
        from_attributes = True

class ResponseDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tone: Literal["Formal", "Empathetic", "Direct"] = "Formal"

class ResponseDraftResponse(BaseModel):
    draft: str
    tone: str

class RelatedGrievanceResponse(BaseModel):
    id: UUID
    grievance_code: str
    title: Optional[str] = None
    description: str
    status: str
    category: Optional[str] = None
    similarity_score: float
    relation_type: str
    created_at: datetime

class GrievanceResponse(GrievanceBase):
    id: UUID
    grievance_code: str
    student_id: UUID
    student_name: Optional[str] = None
    student_email: Optional[str] = None
    status: str
    priority: Optional[str] = None
    priority_reasons: Optional[List[str]] = None
    category_id: Optional[UUID] = None
    category_name: Optional[str] = None
    subcategory_id: Optional[UUID] = None
    subcategory_name: Optional[str] = None
    assigned_department_id: Optional[UUID] = None
    assigned_department_name: Optional[str] = None
    assigned_authority_id: Optional[UUID] = None
    assigned_authority_name: Optional[str] = None
    routing_decision: Optional[str] = None
    routing_reason: Optional[str] = None
    first_response_deadline: Optional[datetime] = None
    first_responded_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    sla_policy_snapshot: Optional[dict] = None
    sla_cycle: int = 1
    sla_deadline: Optional[datetime] = None
    sla_breached: bool = False
    ai_analysis: Optional[AIAnalysisResult] = None
    comments: List[CommentResponse] = []
    evidence: List[EvidenceResponse] = []
    status_history: List[StatusHistoryResponse] = []
    feedback: Optional[FeedbackResponse] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class GrievanceListResponse(BaseModel):
    total: int
    items: List[GrievanceResponse]
    page: int = 1
    page_size: int = 20
