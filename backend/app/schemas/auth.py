from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from typing import Optional
from uuid import UUID
from datetime import datetime
from urllib.parse import urlparse


def _validate_bcrypt_password(v: str) -> str:
    if len(v.encode("utf-8")) > 72:
        raise ValueError("Password cannot exceed 72 UTF-8 bytes.")
    return v


def _validate_safe_avatar_url(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    cleaned = v.strip()
    if not cleaned:
        return None
    if len(cleaned) > 512:
        raise ValueError("Avatar URL is too long.")
    if cleaned.startswith("/") and not cleaned.startswith("//"):
        return cleaned
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() in {"http", "https"} and parsed.netloc:
        return cleaned
    raise ValueError("Avatar URL must be a relative path or an http(s) URL.")


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: Optional[str] = None
    user_id: Optional[UUID] = None


class TokenPayload(BaseModel):
    sub: Optional[str] = None
    role: Optional[str] = None
    department_id: Optional[str] = None
    jti: Optional[str] = None
    typ: Optional[str] = None
    iss: Optional[str] = None


class UserLogin(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr = Field(..., max_length=254)
    password: str = Field(..., min_length=1, max_length=128)


class UserRegister(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr = Field(..., max_length=254)
    password: str = Field(..., min_length=8, max_length=72)
    full_name: str = Field(..., min_length=2, max_length=120)

    _check_password_bytes = field_validator("password")(_validate_bcrypt_password)


class UserCreate(BaseModel):
    email: EmailStr = Field(..., max_length=254)
    password: str = Field(..., min_length=8, max_length=72)
    full_name: str = Field(..., min_length=2, max_length=120)
    role_id: Optional[UUID] = None
    role: Optional[str] = Field(None, max_length=32)
    department_id: Optional[UUID] = None

    _check_password_bytes = field_validator("password")(_validate_bcrypt_password)


class UserUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    avatar_url: Optional[str] = Field(None, max_length=512)
    department_id: Optional[UUID] = None
    is_active: Optional[bool] = None

    _check_avatar_url = field_validator("avatar_url")(_validate_safe_avatar_url)


class UserResponse(BaseModel):
    id: UUID
    email: str
    full_name: str
    role: Optional[str] = None
    role_id: UUID
    department: Optional[str] = None
    department_id: Optional[UUID] = None
    avatar_url: Optional[str] = None
    is_active: bool
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True
