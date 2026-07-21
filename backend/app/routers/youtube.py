"""Automated YouTube Previews — cached lookups of short-form exercise guides."""
import json

import httpx
import redis
from fastapi import APIRouter, Depends, HTTPException

from ..config import settings
from ..core.rate_limit import _client as redis_client
from ..core.security import get_current_user
from ..models import User

router = APIRouter(prefix="/youtube", tags=["youtube"])

CACHE_TTL = 60 * 60 * 24 * 7  # 7 days


@router.get("/exercise-short")
async def exercise_short(exercise_name: str, _: User = Depends(get_current_user)):
    if not settings.YOUTUBE_API_KEY:
        raise HTTPException(status_code=503, detail="YouTube previews not configured (missing API key)")

    cache_key = f"yt:short:{exercise_name.strip().lower()}"
    try:
        cached = redis_client().get(cache_key)
        if cached:
            return json.loads(cached)
    except redis.RedisError:
        pass

    async with httpx.AsyncClient() as client:
        r = await client.get(
            "https://www.googleapis.com/youtube/v3/search",
            params={
                "part": "snippet",
                "q": f"How to {exercise_name}",
                "type": "video",
                "videoDuration": "short",
                "maxResults": 3,
                "key": settings.YOUTUBE_API_KEY,
            },
        )
    if r.status_code != 200:
        raise HTTPException(status_code=502, detail="YouTube search failed")

    items = r.json().get("items", [])
    if not items:
        raise HTTPException(status_code=404, detail="No video guide found")

    top = items[0]
    result = {
        "video_id": top["id"]["videoId"],
        "title": top["snippet"]["title"],
        "thumbnail": top["snippet"]["thumbnails"].get("high", {}).get("url"),
        "embed_url": f"https://www.youtube.com/embed/{top['id']['videoId']}",
    }
    try:
        redis_client().setex(cache_key, CACHE_TTL, json.dumps(result))
    except redis.RedisError:
        pass
    return result
