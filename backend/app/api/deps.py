from datetime import datetime
import threading
from typing import List, Optional
import uuid
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core import security
from app.core.config import settings
from app.core.database import get_db
from app.schemas.auth import TokenPayload, UserResponse
from app.schemas.enums import RoleEnum
from app.models import Grievance, RevokedToken, User

reusable_oauth2 = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/token"
)

_REVOKED_TOKENS_LOCK = threading.Lock()
_INITIALIZED_BINDS: set[int] = set()


def _credentials_exception(detail: str = "Could not validate credentials") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def ensure_revoked_tokens_table(db: Session) -> None:
    """Create the token blocklist table once per SQLAlchemy engine."""
    bind = db.get_bind()
    if bind is None:
        return
    bind_key = id(bind)
    if bind_key in _INITIALIZED_BINDS:
        return
    with _REVOKED_TOKENS_LOCK:
        if bind_key not in _INITIALIZED_BINDS:
            RevokedToken.__table__.create(bind=bind, checkfirst=True)
            _INITIALIZED_BINDS.add(bind_key)


def revoke_token_jti(
    db: Session,
    jti: str,
    user_id: Optional[uuid.UUID] = None,
    expires_at: Optional[datetime] = None,
) -> None:
    ensure_revoked_tokens_table(db)
    existing = db.query(RevokedToken).filter(RevokedToken.jti == jti).first()
    if existing:
        return
    db.add(
        RevokedToken(
            jti=jti,
            user_id=user_id,
            expires_at=expires_at,
        )
    )
    db.commit()


def get_current_user(
    db: Session = Depends(get_db), token: str = Depends(reusable_oauth2)
) -> User:
    try:
        payload = security.decode_access_token(token)
        token_data = TokenPayload(**payload)
    except (JWTError, ValidationError, ValueError):
        raise _credentials_exception()

    if not token_data.sub or not token_data.jti:
        raise _credentials_exception()

    try:
        user_uuid = uuid.UUID(str(token_data.sub))
    except ValueError:
        raise _credentials_exception()

    ensure_revoked_tokens_table(db)
    revoked = db.query(RevokedToken).filter(RevokedToken.jti == token_data.jti).first()
    if revoked:
        raise _credentials_exception("Token has been revoked")

    user = db.query(User).filter(User.id == user_uuid).first()
    if not user or not user.is_active:
        raise _credentials_exception()
    return user


def get_current_active_user(
    current_user: User = Depends(get_current_user),
) -> User:
    if not current_user.is_active:
        raise _credentials_exception()
    return current_user


def require_role(allowed_roles: List[str]):
    allowed = {r.lower() for r in allowed_roles}

    def role_checker(current_user: User = Depends(get_current_active_user)) -> User:
        if not current_user.role or current_user.role.name.lower() not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Operation not permitted. Required roles: {allowed_roles}",
            )
        return current_user

    return role_checker


def get_user_role(user: User, default: str = "student") -> str:
    """Return normalized lowercase role name for a user."""
    return user.role.name.lower() if user.role else default


def build_user_response(user: User) -> UserResponse:
    """Map a SQLAlchemy User ORM instance to a UserResponse schema."""
    return UserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role.name if user.role else None,
        role_id=user.role_id,
        department=user.department.name if user.department else None,
        department_id=user.department_id,
        avatar_url=user.avatar_url,
        is_active=user.is_active,
        created_at=user.created_at,
    )


def assert_grievance_access(
    grievance: Grievance,
    current_user: User,
    student_detail: str = "You are not authorized to access this grievance.",
) -> None:
    """Enforce object-level student ownership and authority department scoping (IDOR/BOLA)."""
    role = get_user_role(current_user)
    if role == RoleEnum.ADMIN.value:
        return
    if role == RoleEnum.STUDENT.value:
        if grievance.student_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=student_detail)
        return
    if role == RoleEnum.AUTHORITY.value:
        if grievance.assigned_authority_id == current_user.id:
            return
        if grievance.assigned_department_id:
            if current_user.department_id != grievance.assigned_department_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Unauthorized: Grievance belongs to a different department.",
                )
            return
        if grievance.assigned_authority_id and grievance.assigned_authority_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Unauthorized: Grievance is assigned to another authority.",
            )
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Operation not permitted.",
    )
