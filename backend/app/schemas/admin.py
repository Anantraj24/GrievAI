import uuid
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field

class DepartmentCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    description: Optional[str] = Field(None, max_length=1000)
    is_active: bool = True

class DepartmentUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    description: Optional[str] = Field(None, max_length=1000)
    is_active: Optional[bool] = None

class DepartmentResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class SubcategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)

class SubcategoryResponse(BaseModel):
    id: uuid.UUID
    category_id: uuid.UUID
    name: str
    created_at: datetime

    class Config:
        from_attributes = True

class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    default_priority_policy: Optional[str] = Field("MEDIUM", max_length=32)
    is_active: bool = True

class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    default_priority_policy: Optional[str] = Field(None, max_length=32)
    is_active: Optional[bool] = None

class CategoryResponse(BaseModel):
    id: uuid.UUID
    name: str
    default_priority_policy: Optional[str] = None
    is_active: bool
    subcategories: List[SubcategoryResponse] = []
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

from pydantic import BaseModel, Field, model_validator


class SLARuleUpdate(BaseModel):
    hours: int = Field(..., ge=1, le=8760)
    first_response_hours: Optional[int] = Field(None, ge=1, le=8760)
    auto_escalate_on_breach: Optional[bool] = None

    @model_validator(mode="after")
    def validate_windows(self):
        if self.first_response_hours is not None and self.first_response_hours > self.hours:
            raise ValueError("first_response_hours cannot exceed resolution hours.")
        return self


class SLARuleResponse(BaseModel):
    id: uuid.UUID
    priority: str
    first_response_hours: int = 24
    hours: int
    auto_escalate_on_breach: bool = True
    policy_version: str = "sla-v1.0"
    created_at: datetime

    class Config:
        from_attributes = True

class InstitutionalIssueMemberResponse(BaseModel):
    grievance_id: uuid.UUID
    grievance_code: str
    title: Optional[str] = None
    status: str
    added_at: datetime

class InstitutionalIssueResponse(BaseModel):
    id: uuid.UUID
    title: str
    category_id: Optional[uuid.UUID] = None
    category_name: Optional[str] = None
    status: str
    related_grievance_count: int
    distinct_reporters_count: int = 0
    is_reviewed: bool = False
    needs_review_flag: bool = False
    affected_locations: Optional[List[str]] = None
    first_reported_at: datetime
    last_reported_at: datetime
    members: List[InstitutionalIssueMemberResponse] = []
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
