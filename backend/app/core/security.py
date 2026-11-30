import bcrypt
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Union, Optional
from jose import jwt
from app.core.config import settings

MAX_BCRYPT_PASSWORD_BYTES = 72


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not plain_password or not hashed_password:
        return False
    pwd_bytes = plain_password.encode("utf-8")
    # Reject >72-byte passwords cleanly rather than silently truncating prefix matches
    if len(pwd_bytes) > MAX_BCRYPT_PASSWORD_BYTES:
        return False
    try:
        return bcrypt.checkpw(pwd_bytes, hashed_password.encode("utf-8"))
    except Exception:
        return False


def get_password_hash(password: str) -> str:
    pwd_bytes = password.encode("utf-8")
    if len(pwd_bytes) > MAX_BCRYPT_PASSWORD_BYTES:
        raise ValueError("Password exceeds maximum length of 72 UTF-8 bytes.")
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(pwd_bytes, salt).decode("utf-8")


def create_access_token(
    subject: Union[str, Any],
    role: Optional[str] = None,
    department_id: Optional[str] = None,
    expires_delta: Optional[timedelta] = None,
) -> str:
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))

    to_encode: Dict[str, Any] = {
        "exp": expire,
        "iat": now,
        "nbf": now,
        "iss": settings.JWT_ISSUER,
        "typ": "access",
        "jti": str(uuid.uuid4()),
        "sub": str(subject),
    }
    if role:
        to_encode["role"] = str(role)
    if department_id:
        to_encode["department_id"] = str(department_id)

    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm="HS256")


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and strictly verify signature, expiry, issuer, and token type."""
    payload = jwt.decode(
        token,
        settings.SECRET_KEY,
        algorithms=["HS256"],
        issuer=settings.JWT_ISSUER,
    )
    if payload.get("typ") != "access" or not payload.get("jti"):
        raise ValueError("Invalid token claims.")
    return payload
