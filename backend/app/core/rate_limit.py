"""Sliding-window rate limiting backed by Redis (atomic Lua sorted-set), with safe failover.

Usage in a route::

    @router.post("/login", dependencies=[Depends(rate_limit("login", limit=10, window=60))])
"""

import hashlib
import logging
import threading
import time
import uuid
from collections import deque
from collections.abc import Callable

from fastapi import Request

from app.core.config import settings
from app.core.errors import ServiceUnavailable, TooManyRequests
from app.core.redis_client import get_redis, reset_redis

logger = logging.getLogger("arabdev.rate_limit")

# Atomic sliding-window log in Redis: removes expired timestamps, checks limit,
# adds current hit only when allowed, refreshes TTL, and returns {allowed, retry_after}.
_SLIDING_WINDOW_LUA = """
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
local cutoff = now - window

redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)
local count = redis.call('ZCARD', key)
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local retry_after = window
  if oldest and #oldest >= 2 then
    retry_after = math.max(1, math.ceil((tonumber(oldest[2]) + window) - now))
  end
  redis.call('EXPIRE', key, math.ceil(window) + 1)
  return {0, retry_after}
end
redis.call('ZADD', key, now, member)
redis.call('EXPIRE', key, math.ceil(window) + 1)
return {1, 0}
"""


class MemoryRateLimiter:
    """Thread-safe sliding-window limiter used in dev/test and non-critical fallbacks."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window: int) -> tuple[bool, int]:
        now = time.time()
        cutoff = now - window
        with self._lock:
            bucket = self._hits.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, int(bucket[0] + window - now) + 1)
                return False, retry_after
            bucket.append(now)
            if len(self._hits) > 50_000:
                self._hits = {k: v for k, v in self._hits.items() if v and v[-1] > cutoff}
            return True, 0

    def peek(self, key: str, limit: int, window: int) -> tuple[bool, int]:
        now = time.time()
        cutoff = now - window
        with self._lock:
            bucket = self._hits.get(key)
            if not bucket:
                return True, 0
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                return False, max(1, int(bucket[0] + window - now) + 1)
            return True, 0

    def clear(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


class RedisRateLimiter:
    def __init__(self, client) -> None:
        self._client = client

    def hit(self, key: str, limit: int, window: int) -> tuple[bool, int]:
        now = time.time()
        redis_key = f"rl:sw:{key}"
        member = f"{now:.6f}:{uuid.uuid4().hex[:8]}"
        allowed, retry_after = self._client.eval(_SLIDING_WINDOW_LUA, 1, redis_key, now, window, limit, member)
        return bool(int(allowed)), int(retry_after)

    def peek(self, key: str, limit: int, window: int) -> tuple[bool, int]:
        now = time.time()
        cutoff = now - window
        redis_key = f"rl:sw:{key}"
        pipe = self._client.pipeline()
        pipe.zremrangebyscore(redis_key, "-inf", cutoff)
        pipe.zcard(redis_key)
        pipe.zrange(redis_key, 0, 0, withscores=True)
        _, count, oldest = pipe.execute()
        if int(count) >= limit:
            retry_after = max(1, int(oldest[0][1] + window - now) + 1) if oldest else window
            return False, retry_after
        return True, 0

    def clear(self, key: str) -> None:
        self._client.delete(f"rl:sw:{key}")

    def reset(self) -> None:  # pragma: no cover - only used in tests with memory backend
        pass


_memory_limiter = MemoryRateLimiter()


def get_limiter() -> MemoryRateLimiter | RedisRateLimiter:
    client = get_redis()
    if client is not None:
        return RedisRateLimiter(client)
    return _memory_limiter


def _hash_identifier(identifier: str) -> str:
    return hashlib.sha256(identifier.strip().lower().encode("utf-8")).hexdigest()[:32]


def client_ip(request: Request) -> str:
    """The address a request came from, as recorded by trusted proxies in front of the API.

    Each proxy appends the address it received the request from to X-Forwarded-For, so only the
    right-most entries can be trusted. Anything to their left was sent by the client, and taking
    it would let anyone dodge rate limits by sending a different value with every request.
    """
    hops = settings.trusted_proxy_hops
    if hops > 0:
        entries = [
            entry.strip()
            for header in request.headers.getlist("x-forwarded-for")
            for entry in header.split(",")
            if entry.strip()
        ]
        if entries:
            return entries[-min(hops, len(entries))]
        real_ip = request.headers.get("x-real-ip")
        if real_ip and real_ip.strip():
            return real_ip.strip()
    return request.client.host if request.client else "unknown"


def _handle_redis_failure(exc: Exception, *, key: str, limit: int, window: int, fail_closed: bool) -> tuple[bool, int]:
    reset_redis(failed=True)
    if fail_closed and settings.environment == "production" and settings.rate_limit_fail_closed:
        logger.error("Shared rate limiter unavailable in production (%s); failing closed", type(exc).__name__)
        raise ServiceUnavailable(
            "Security rate limiting is temporarily unavailable. Please try again shortly.",
            "rate_limiter_unavailable",
        ) from None
    logger.warning("Shared rate limiter unavailable (%s), using local counters", type(exc).__name__)
    return _memory_limiter.hit(key, limit, window)


def _hit(key: str, limit: int, window: int, *, fail_closed: bool = False) -> tuple[bool, int]:
    if not settings.rate_limit_enabled and settings.environment != "production":
        return True, 0
    try:
        limiter = get_limiter()
        if isinstance(limiter, MemoryRateLimiter):
            if fail_closed and settings.environment == "production" and settings.rate_limit_fail_closed:
                logger.error("Redis rate limiter missing in production for %s; failing closed", key.split(":", 1)[0])
                raise ServiceUnavailable(
                    "Security rate limiting is temporarily unavailable. Please try again shortly.",
                    "rate_limiter_unavailable",
                )
            return limiter.hit(key, limit, window)
        return limiter.hit(key, limit, window)
    except ServiceUnavailable:
        raise
    except Exception as exc:
        return _handle_redis_failure(exc, key=key, limit=limit, window=window, fail_closed=fail_closed)


def _refuse(retry_after: int) -> TooManyRequests:
    return TooManyRequests(
        "Too many requests. Please wait a moment and try again.",
        headers={"Retry-After": str(max(retry_after, 1))},
    )


def consume(scope: str, identifier: str, limit: int, window: int, *, fail_closed: bool = False) -> tuple[bool, int]:
    """Count one attempt against `identifier` (hashed so PII never enters Redis)."""
    return _hit(f"{scope}:{_hash_identifier(identifier)}", limit, window, fail_closed=fail_closed)


def check_identifier(
    scope: str, identifier: str, limit: int, window: int, *, fail_closed: bool = False
) -> tuple[bool, int]:
    """Check whether `identifier` is still within its allowance WITHOUT consuming a hit."""
    if not settings.rate_limit_enabled and settings.environment != "production":
        return True, 0
    key = f"{scope}:{_hash_identifier(identifier)}"
    try:
        limiter = get_limiter()
        if isinstance(limiter, MemoryRateLimiter):
            if fail_closed and settings.environment == "production" and settings.rate_limit_fail_closed:
                raise ServiceUnavailable(
                    "Security rate limiting is temporarily unavailable. Please try again shortly.",
                    "rate_limiter_unavailable",
                )
            return limiter.peek(key, limit, window)
        return limiter.peek(key, limit, window)
    except ServiceUnavailable:
        raise
    except Exception as exc:
        reset_redis(failed=True)
        if fail_closed and settings.environment == "production" and settings.rate_limit_fail_closed:
            raise ServiceUnavailable(
                "Security rate limiting is temporarily unavailable. Please try again shortly.",
                "rate_limiter_unavailable",
            ) from None
        logger.warning("Shared rate limiter check unavailable (%s), using local counters", type(exc).__name__)
        return _memory_limiter.peek(key, limit, window)


def reset_identifier(scope: str, identifier: str) -> None:
    """Clear the counter for `identifier` (e.g. after a successful sign-in)."""
    key = f"{scope}:{_hash_identifier(identifier)}"
    try:
        limiter = get_limiter()
        limiter.clear(key)
    except Exception:
        reset_redis(failed=True)
    _memory_limiter.clear(key)


def limit_identifier(scope: str, identifier: str, limit: int, window: int, *, fail_closed: bool = False) -> None:
    """Like consume(), but answers 429 straight away once the allowance is used up."""
    allowed, retry_after = consume(scope, identifier, limit, window, fail_closed=fail_closed)
    if not allowed:
        raise _refuse(retry_after)


def rate_limit(scope: str, limit: int, window: int, *, fail_closed: bool = False) -> Callable[[Request], None]:
    def dependency(request: Request) -> None:
        allowed, retry_after = _hit(f"{scope}:{client_ip(request)}", limit, window, fail_closed=fail_closed)
        if not allowed:
            raise _refuse(retry_after)

    return dependency
