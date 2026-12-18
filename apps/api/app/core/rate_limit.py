"""HTTP Sliding-Window Rate Limiting, Token Revocation Store & Structured Request Logging."""

from __future__ import annotations

import contextlib
import hashlib
import json
import logging
import secrets
import time
from collections import defaultdict, deque

import redis.asyncio as aioredis
from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import Response
from starlette.types import ASGIApp

from app.core.config import Settings

logger = logging.getLogger("navisure.api")

_LOCAL_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_LOCAL_REVOKED_TOKENS: dict[str, float] = {}
_REDIS_CLIENTS: dict[str, aioredis.Redis] = {}


def _get_redis_client(redis_url: str) -> aioredis.Redis | None:
    url = redis_url.strip()
    if not url:
        return None
    client = _REDIS_CLIENTS.get(url)
    if client is None:
        client = aioredis.from_url(
            url,
            encoding="utf-8",
            decode_responses=True,
            socket_connect_timeout=0.35,
            socket_timeout=0.35,
        )
        _REDIS_CLIENTS[url] = client
    return client


def _token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


async def revoke_bearer_token(token: str, settings: Settings, ttl_seconds: int = 86400) -> None:
    """Record a logged-out JWT digest in Redis (with local process fallback)."""
    digest = _token_digest(token)
    _LOCAL_REVOKED_TOKENS[digest] = time.time() + ttl_seconds
    client = _get_redis_client(settings.redis_url)
    if client is not None:
        with contextlib.suppress(Exception):
            await client.setex(f"navisure:revoked_jwt:{digest}", ttl_seconds, "1")


async def is_token_revoked(token: str, settings: Settings) -> bool:
    """Return True if a token was explicitly revoked via /auth/logout."""
    digest = _token_digest(token)
    exp_local = _LOCAL_REVOKED_TOKENS.get(digest)
    if exp_local is not None:
        if exp_local > time.time():
            return True
        _LOCAL_REVOKED_TOKENS.pop(digest, None)
    client = _get_redis_client(settings.redis_url)
    if client is not None:
        try:
            val = await client.get(f"navisure:revoked_jwt:{digest}")
            return bool(val == "1")
        except Exception as exc:  # noqa: BLE001
            if settings.is_non_dev_env:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Session revocation store is temporarily unavailable.",
                ) from exc
            return False
    return False


def clear_in_memory_rate_limit_state() -> None:
    """Clear local in-memory buckets (for deterministic security tests)."""
    _LOCAL_BUCKETS.clear()
    _LOCAL_REVOKED_TOKENS.clear()


async def _check_rate_limit(key: str, limit: int, window_seconds: int, settings: Settings) -> int | None:
    client = _get_redis_client(settings.redis_url)
    if client is not None:
        try:
            pipe = client.pipeline()
            pipe.incr(key)
            pipe.expire(key, window_seconds, nx=True)
            res = await pipe.execute()
            count = int(res[0])
            if count > limit:
                return window_seconds
            return None
        except Exception:  # noqa: BLE001
            pass

    now = time.monotonic()
    q = _LOCAL_BUCKETS[key]
    cutoff = now - window_seconds
    while q and q[0] < cutoff:
        q.popleft()
    if len(q) >= limit:
        retry_after = max(1, int(window_seconds - (now - q[0])))
        return retry_after
    q.append(now)
    return None


class RateLimitAndAuditMiddleware(BaseHTTPMiddleware):
    """Apply per-IP/route rate limits and structured PII-safe request logging."""

    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        super().__init__(app)
        self.settings = settings

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        req_id = request.headers.get("X-Request-Id") or f"req-{secrets.token_hex(6)}"
        path = request.url.path
        started = time.perf_counter()

        if (
            self.settings.rate_limit_enabled
            and request.method != "OPTIONS"
            and not path.startswith("/api/v1/health")
        ):
            client_ip = request.client.host if request.client else "unknown"
            is_auth_sensitive = (
                "/auth/" in path
                or "/policy-lens/documents" in path
                or "/policylens/upload" in path
                or "/ai/" in path
            )
            limit = (
                self.settings.rate_limit_auth_per_minute
                if is_auth_sensitive
                else self.settings.rate_limit_default_per_minute
            )
            bucket_scope = "auth_ai" if is_auth_sensitive else "api"
            bucket_key = f"navisure:rl:{bucket_scope}:{client_ip}:{path}"
            retry_after = await _check_rate_limit(bucket_key, limit, 60, self.settings)
            if retry_after is not None:
                resp = JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. Please retry later."},
                    headers={"Retry-After": str(retry_after), "X-Request-Id": req_id},
                )
                return resp

        response = await call_next(request)
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        response.headers.setdefault("X-Request-Id", req_id)
        logger.info(
            json.dumps(
                {
                    "event": "http_request",
                    "request_id": req_id,
                    "method": request.method,
                    "path": path,
                    "status": response.status_code,
                    "duration_ms": duration_ms,
                }
            )
        )
        return response
