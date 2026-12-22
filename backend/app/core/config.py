import ipaddress
from pathlib import Path
from typing import List, Union, Optional
from urllib.parse import urlparse
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator, model_validator

BACKEND_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SQLITE_DB_URL = f"sqlite:///{(BACKEND_ROOT / 'grievai_offline.db').as_posix()}"

DEFAULT_DEV_SECRET_KEY = "CHANGE_ME_IN_PRODUCTION_USE_ENV_VAR_32chars_minimum"
DEFAULT_DEV_CORS_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
]


class Settings(BaseSettings):
    PROJECT_NAME: str = "GrievAI"
    API_V1_STR: str = "/api/v1"

    # JWT Secret — MUST be set via environment variable in production.
    # Never use this fallback in production; validated on startup.
    SECRET_KEY: str = DEFAULT_DEV_SECRET_KEY
    AUDIT_HMAC_KEY: Optional[str] = None
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    JWT_ISSUER: str = "grievai-api"

    # Environment & Server
    ENVIRONMENT: str = "development"
    PORT: int = 8000

    # Security & Rate Limiting
    TRUST_PROXY_HEADERS: bool = False
    RATE_LIMIT_ENABLED: bool = True
    AUTH_FAILURE_MAX_ATTEMPTS: int = 5
    AUTH_FAILURE_WINDOW_SECONDS: int = 300
    MAX_UPLOAD_BYTES: int = 10 * 1024 * 1024
    MAX_JSON_BODY_BYTES: int = 1024 * 1024

    # Database — SQLite offline WAL is the authoritative default database
    DATABASE_URL: str = DEFAULT_SQLITE_DB_URL

    # Connection pool — Render free Postgres has a 25-connection limit.
    # Use a conservative pool to avoid "too many connections" errors.
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 5
    DB_POOL_TIMEOUT: int = 30
    DB_POOL_RECYCLE: int = 1800  # Recycle connections every 30 min

    # AI / Ollama & Groq Cloud
    GROQ_API_KEY: Optional[str] = None
    GROQ_MODEL: str = "llama3-8b-8192"
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_LLM_MODEL: str = "llama3"
    OLLAMA_EMBED_MODEL: str = "bge-m3"
    OLLAMA_TIMEOUT_SECONDS: float = 15.0

    # CORS — comma-separated list of allowed origins in production
    CORS_ORIGINS: Union[List[str], str] = DEFAULT_DEV_CORS_ORIGINS.copy()

    # Storage
    EVIDENCE_STORAGE_DIR: str = "storage/evidence"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            stripped = v.strip()
            if not stripped:
                return DEFAULT_DEV_CORS_ORIGINS.copy()
            if not stripped.startswith("["):
                origins = [i.strip().rstrip("/") for i in stripped.split(",") if i.strip()]
                return origins if origins else DEFAULT_DEV_CORS_ORIGINS.copy()
        elif isinstance(v, list):
            origins = [i.strip().rstrip("/") for i in v if isinstance(i, str) and i.strip()]
            return origins if origins else DEFAULT_DEV_CORS_ORIGINS.copy()
        return DEFAULT_DEV_CORS_ORIGINS.copy()

    @field_validator("OLLAMA_BASE_URL")
    @classmethod
    def validate_ollama_base_url(cls, v: str) -> str:
        parsed = urlparse((v or "").strip())
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("OLLAMA_BASE_URL must be a valid http(s) URL.")
        host = parsed.hostname.lower()
        if host in {"metadata.google.internal", "169.254.169.254"}:
            raise ValueError("OLLAMA_BASE_URL cannot point to cloud metadata endpoints.")
        try:
            ip = ipaddress.ip_address(host)
            if ip.is_link_local:
                raise ValueError("OLLAMA_BASE_URL cannot point to link-local metadata ranges.")
        except ValueError as err:
            if "metadata" in str(err) or "link-local" in str(err):
                raise
        return v.strip().rstrip("/")

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def assemble_db_connection(cls, v: str | None) -> str:
        if v:
            clean_v = v.strip().strip("'\"")
            if clean_v.startswith("sqlite:///./"):
                rel = clean_v[len("sqlite:///./"):]
                return f"sqlite:///{(BACKEND_ROOT / rel).as_posix()}"
            if clean_v.startswith("postgres://"):
                return clean_v.replace("postgres://", "postgresql+psycopg://", 1)
            elif clean_v.startswith("postgresql://") and not clean_v.startswith("postgresql+psycopg://"):
                return clean_v.replace("postgresql://", "postgresql+psycopg://", 1)
            return clean_v
        return DEFAULT_SQLITE_DB_URL

    @model_validator(mode="after")
    def validate_production_security(self) -> "Settings":
        env = (self.ENVIRONMENT or "").lower()
        if env == "production":
            if self.SECRET_KEY == DEFAULT_DEV_SECRET_KEY or len(self.SECRET_KEY.strip()) < 32:
                raise ValueError(
                    "Production startup blocked: SECRET_KEY must be overridden with >= 32 random characters."
                )
            if "*" in (self.CORS_ORIGINS or []):
                raise ValueError(
                    "Production startup blocked: wildcard '*' is not allowed in CORS_ORIGINS."
                )
        else:
            # In dev/testing, automatically pair localhost and 127.0.0.1 loopback aliases
            expanded: List[str] = []
            for origin in (self.CORS_ORIGINS or []):
                if origin not in expanded:
                    expanded.append(origin)
                if origin.startswith("http://localhost:"):
                    alias = origin.replace("http://localhost:", "http://127.0.0.1:", 1)
                    if alias not in expanded:
                        expanded.append(alias)
                elif origin.startswith("http://127.0.0.1:"):
                    alias = origin.replace("http://127.0.0.1:", "http://localhost:", 1)
                    if alias not in expanded:
                        expanded.append(alias)
            self.CORS_ORIGINS = expanded
        return self

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


settings = Settings()
