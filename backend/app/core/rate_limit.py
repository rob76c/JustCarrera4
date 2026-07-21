"""Redis token-bucket rate limiter for cost-heavy routes (AI generation, vision)."""
import time

import redis
from fastapi import HTTPException, status

from ..config import settings

_pool = redis.ConnectionPool.from_url(settings.REDIS_URL, decode_responses=True)


def _client() -> redis.Redis:
    return redis.Redis(connection_pool=_pool)


# Refill-over-time token bucket: capacity tokens per `period` seconds.
_LUA_TOKEN_BUCKET = """
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local period = tonumber(ARGV[2])
local now = tonumber(ARGV[3])

local bucket = redis.call('HMGET', key, 'tokens', 'ts')
local tokens = tonumber(bucket[1])
local ts = tonumber(bucket[2])
if tokens == nil then
  tokens = capacity
  ts = now
end

local refill = ((now - ts) / period) * capacity
tokens = math.min(capacity, tokens + refill)

if tokens < 1 then
  redis.call('HMSET', key, 'tokens', tokens, 'ts', now)
  redis.call('EXPIRE', key, period * 2)
  return 0
end

tokens = tokens - 1
redis.call('HMSET', key, 'tokens', tokens, 'ts', now)
redis.call('EXPIRE', key, period * 2)
return 1
"""


def consume_token(bucket: str, user_id: str, capacity: int, period_seconds: int = 86400):
    """Consume one token from `bucket` for `user_id`, or raise 429."""
    key = f"rl:{bucket}:{user_id}"
    try:
        allowed = _client().eval(_LUA_TOKEN_BUCKET, 1, key, capacity, period_seconds, time.time())
    except redis.RedisError:
        # Fail open if Redis is down — availability over strict limiting in dev.
        return
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit reached: {capacity} requests per {period_seconds // 3600}h. Try again later.",
        )
