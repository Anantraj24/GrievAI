from collections import defaultdict, deque
import threading
import time
from typing import Deque, Dict, Tuple
from fastapi import HTTPException, Request, status

from app.core.config import settings


def get_client_ip(request: Request) -> str:
    """Resolve client IP without trusting spoofable forwarding headers unless configured."""
    if settings.TRUST_PROXY_HEADERS:
        forwarded_for = request.headers.get("x-forwarded-for", "")
        if forwarded_for:
            # Right-most non-empty entry appended by the trusted edge proxy
            parts = [part.strip() for part in forwarded_for.split(",") if part.strip()]
            if parts:
                return parts[-1]
        real_ip = request.headers.get("x-real-ip", "").strip()
        if real_ip:
            return real_ip
    return request.client.host if request.client and request.client.host else "unknown"


def escape_like_pattern(value: str) -> str:
    """Escape SQL LIKE/ILIKE wildcards to prevent wildcard DoS and pattern injection."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class SlidingWindowLimiter:
    """Thread-safe in-memory sliding-window rate limiter and failed-auth throttle."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._failed_logins: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)
        self._ip_failures: Dict[str, Deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        """Clear all recorded rate-limit state (used by test isolation fixtures)."""
        with self._lock:
            self._buckets.clear()
            self._failed_logins.clear()
            self._ip_failures.clear()

    @staticmethod
    def _prune(bucket: Deque[float], now: float, window_seconds: int) -> None:
        cutoff = now - window_seconds
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

    def check_rate_limit(
        self,
        key: str,
        limit: int,
        window_seconds: int,
        detail: str = "Too many requests. Please slow down and try again.",
    ) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets[key]
            self._prune(bucket, now, window_seconds)
            if len(bucket) >= limit:
                retry_after = max(1, int(window_seconds - (now - bucket[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=detail,
                    headers={"Retry-After": str(retry_after)},
                )
            bucket.append(now)

    def check_failed_login_allowed(self, ip: str, email: str) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        now = time.monotonic()
        window = settings.AUTH_FAILURE_WINDOW_SECONDS
        norm_email = email.strip().lower()
        with self._lock:
            pair_bucket = self._failed_logins[(ip, norm_email)]
            self._prune(pair_bucket, now, window)
            if len(pair_bucket) >= settings.AUTH_FAILURE_MAX_ATTEMPTS:
                retry_after = max(1, int(window - (now - pair_bucket[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many failed login attempts. Please wait before trying again.",
                    headers={"Retry-After": str(retry_after)},
                )

            ip_bucket = self._ip_failures[ip]
            self._prune(ip_bucket, now, window)
            if len(ip_bucket) >= max(20, settings.AUTH_FAILURE_MAX_ATTEMPTS * 4):
                retry_after = max(1, int(window - (now - ip_bucket[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many failed authentication attempts from this address.",
                    headers={"Retry-After": str(retry_after)},
                )

    def record_failed_login(self, ip: str, email: str) -> None:
        if not settings.RATE_LIMIT_ENABLED:
            return
        now = time.monotonic()
        window = settings.AUTH_FAILURE_WINDOW_SECONDS
        norm_email = email.strip().lower()
        with self._lock:
            pair_bucket = self._failed_logins[(ip, norm_email)]
            self._prune(pair_bucket, now, window)
            pair_bucket.append(now)

            ip_bucket = self._ip_failures[ip]
            self._prune(ip_bucket, now, window)
            ip_bucket.append(now)

    def clear_failed_logins(self, ip: str, email: str) -> None:
        norm_email = email.strip().lower()
        with self._lock:
            self._failed_logins.pop((ip, norm_email), None)


rate_limiter = SlidingWindowLimiter()


def enforce_rate_limit(scope: str, limit: int, window_seconds: int = 60):
    """FastAPI dependency factory applying sliding-window IP rate limiting."""

    def _dependency(request: Request) -> None:
        client_ip = get_client_ip(request)
        rate_limiter.check_rate_limit(
            key=f"{scope}:{client_ip}",
            limit=limit,
            window_seconds=window_seconds,
        )

    return _dependency
