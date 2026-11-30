import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from jose import JWTError
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core import security
from app.core.config import settings
from app.core.rate_limit import enforce_rate_limit, get_client_ip, rate_limiter
from app.schemas.auth import Token, UserResponse, UserRegister, UserLogin
from app.models import User, Role
from app.api import deps

logger = logging.getLogger(__name__)

router = APIRouter()


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _authenticate_user(db: Session, email: str, password: str, request: Request) -> User:
    norm_email = _normalize_email(email)
    client_ip = get_client_ip(request)
    rate_limiter.check_failed_login_allowed(client_ip, norm_email)

    user = db.query(User).filter(func.lower(User.email) == norm_email).first()
    if not user or not security.verify_password(password, user.password_hash):
        rate_limiter.record_failed_login(client_ip, norm_email)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect email or password.",
        )
    if not user.is_active:
        rate_limiter.record_failed_login(client_ip, norm_email)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Account is inactive or suspended.",
        )

    rate_limiter.clear_failed_logins(client_ip, norm_email)
    return user


def _issue_token_response(user: User, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    role_name = user.role.name if user.role else "student"
    dept_id = str(user.department_id) if user.department_id else None

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token = security.create_access_token(
        subject=user.id,
        role=role_name,
        department_id=dept_id,
        expires_delta=access_token_expires,
    )

    return {
        "access_token": token,
        "token_type": "bearer",
        "role": role_name,
        "user_id": user.id,
    }


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_rate_limit("auth_register", limit=20, window_seconds=60))],
)
def register_user(
    user_in: UserRegister,
    response: Response,
    db: Session = Depends(deps.get_db),
) -> Any:
    """
    Register a new student account.
    """
    response.headers["Cache-Control"] = "no-store"
    norm_email = _normalize_email(user_in.email)
    existing_user = db.query(User).filter(func.lower(User.email) == norm_email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists.",
        )

    # Get or create default 'student' role
    student_role = db.query(Role).filter(Role.name.ilike("student")).first()
    if not student_role:
        student_role = Role(name="student", permissions={"can_submit": True, "can_view_own": True})
        db.add(student_role)
        db.flush()

    user = User(
        email=norm_email,
        full_name=user_in.full_name.strip(),
        password_hash=security.get_password_hash(user_in.password),
        role_id=student_role.id,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return UserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=student_role.name,
        role_id=student_role.id,
        department=None,
        department_id=None,
        avatar_url=user.avatar_url,
        is_active=user.is_active,
        created_at=user.created_at,
    )


@router.post(
    "/login",
    response_model=Token,
    dependencies=[Depends(enforce_rate_limit("auth_login", limit=120, window_seconds=60))],
)
def login_json(
    user_in: UserLogin,
    request: Request,
    response: Response,
    db: Session = Depends(deps.get_db),
) -> Any:
    """
    Authenticate user with JSON credentials and generate Bearer JWT token.
    """
    user = _authenticate_user(db, user_in.email, user_in.password, request)
    return _issue_token_response(user, response)


@router.post(
    "/token",
    response_model=Token,
    dependencies=[Depends(enforce_rate_limit("auth_token", limit=120, window_seconds=60))],
)
def login_oauth2_form(
    request: Request,
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(deps.get_db),
) -> Any:
    """
    OAuth2 compatible token login for Swagger UI.
    """
    user = _authenticate_user(db, form_data.username, form_data.password, request)
    return _issue_token_response(user, response)


@router.get("/me", response_model=UserResponse)
def read_users_me(
    response: Response,
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """
    Fetch the profile of the currently logged-in user.
    """
    response.headers["Cache-Control"] = "no-store"
    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role.name if current_user.role else None,
        role_id=current_user.role_id,
        department=current_user.department.name if current_user.department else None,
        department_id=current_user.department_id,
        avatar_url=current_user.avatar_url,
        is_active=current_user.is_active,
        created_at=current_user.created_at,
    )


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(deps.get_db),
) -> Any:
    """
    Revoke active Bearer JWT token server-side on logout.
    """
    response.headers["Cache-Control"] = "no-store"
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        try:
            payload = security.decode_access_token(token)
            jti = payload.get("jti")
            sub = payload.get("sub")
            exp_ts = payload.get("exp")
            expires_at = (
                datetime.fromtimestamp(exp_ts, tz=timezone.utc)
                if isinstance(exp_ts, (int, float))
                else None
            )
            user_uuid: Optional[uuid.UUID] = None
            if sub:
                try:
                    user_uuid = uuid.UUID(str(sub))
                except ValueError:
                    user_uuid = None
            if jti:
                deps.revoke_token_jti(db, jti=jti, user_id=user_uuid, expires_at=expires_at)
        except (JWTError, ValueError):
            # Ignore invalid/already-expired tokens on logout
            pass
    return {"message": "Successfully logged out."}


class ForgotPasswordRequest(BaseModel):
    email: EmailStr = Field(..., max_length=254)


@router.post(
    "/forgot-password",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(enforce_rate_limit("auth_forgot_password", limit=10, window_seconds=60))],
)
def forgot_password(
    body: ForgotPasswordRequest,
    response: Response,
    db: Session = Depends(deps.get_db),
) -> Any:
    """
    Initiate password reset. Always returns 202 to prevent user enumeration.
    Email delivery should be wired up when an email service is configured.
    """
    response.headers["Cache-Control"] = "no-store"
    norm_email = _normalize_email(body.email)
    user = db.query(User).filter(func.lower(User.email) == norm_email).first()
    if user and user.is_active:
        # Avoid generating predictable tokens without an email delivery channel configured.
        logger.info(f"Password reset requested for user: {user.id}")
    return {"message": "If that account exists, a reset link has been sent."}
