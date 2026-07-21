"""Computer Vision Equipment Scanner — Claude multimodal identifies gym machines."""
import base64
import json

from anthropic import Anthropic
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..config import settings
from ..core.rate_limit import consume_token
from ..core.security import require_client
from ..database import get_db
from ..models import ClientProfile, Equipment, User

router = APIRouter(prefix="/vision", tags=["vision"])

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_BYTES = 8 * 1024 * 1024


@router.post("/scan-equipment")
async def scan_equipment(
    photo: UploadFile = File(...),
    user: User = Depends(require_client),
    db: Session = Depends(get_db),
):
    consume_token("vision_scan", str(user.id), settings.VISION_SCAN_DAILY_LIMIT)

    if not settings.ANTHROPIC_API_KEY:
        raise HTTPException(status_code=503, detail="Vision engine not configured (missing API key)")
    if photo.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, or WebP image")
    data = await photo.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Image too large (max 8MB)")

    equipment = db.query(Equipment).all()
    names = [e.name for e in equipment]

    client = Anthropic(api_key=settings.ANTHROPIC_API_KEY)
    try:
        msg = client.messages.create(
            model="claude-sonnet-5",
            max_tokens=1000,
            system=(
                "Identify the gym equipment in the photo. Respond ONLY with JSON: "
                '{"match": "<exact name from the list, or null>", '
                '"identified_as": "<what you see>", "function": "<what it trains>", '
                '"confidence": "high|medium|low"}\n\nKnown equipment list:\n' + "\n".join(names)
            ),
            messages=[{
                "role": "user",
                "content": [
                    {"type": "image", "source": {
                        "type": "base64",
                        "media_type": photo.content_type,
                        "data": base64.b64encode(data).decode(),
                    }},
                    {"type": "text", "text": "What machine is this?"},
                ],
            }],
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Vision analysis failed: {exc}")

    raw = msg.content[0].text.strip()
    if raw.startswith("```"):
        raw = raw.strip("`")
        raw = raw[raw.find("{"):]
    try:
        result = json.loads(raw)
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="Vision model returned malformed JSON")

    # Flag matched equipment as available in this client's equipment profile.
    matched = None
    if result.get("match"):
        matched = next((e for e in equipment if e.name.lower() == result["match"].lower()), None)
    if matched:
        profile = db.query(ClientProfile).filter(ClientProfile.user_id == user.id).first()
        if not profile:
            profile = ClientProfile(user_id=user.id)
            db.add(profile)
            db.flush()
        ids = list(profile.equipment_ids or [])
        if str(matched.id) not in ids:
            ids.append(str(matched.id))
            profile.equipment_ids = ids
        db.commit()
        result["equipment_id"] = str(matched.id)
        result["added_to_profile"] = True
    else:
        result["added_to_profile"] = False

    return result
