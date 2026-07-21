"""AI Workout Engine — Claude generates structured workout JSON server-side."""
import json

from anthropic import Anthropic
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..config import settings
from ..core.rate_limit import consume_token
from ..core.security import require_trainer
from ..database import get_db
from ..models import Equipment, User

router = APIRouter(prefix="/ai", tags=["ai"])


class GenerateRequest(BaseModel):
    prompt: str


SYSTEM_FRAME = """You are the JustCarrera workout programming engine.
Given a trainer's natural-language request, output ONLY a JSON object (no prose,
no markdown fences) matching exactly this schema:

{
  "title": "string",
  "exercises": [
    {
      "sequence_order": 1,
      "name": "string (generic exercise name)",
      "equipment_name": "string or null (must be chosen from the provided equipment list, or null for bodyweight)",
      "sets": [
        {"set_number": 1, "target_reps": 10, "target_weight": null}
      ]
    }
  ]
}

Rules:
- 4 to 8 exercises unless the trainer specifies otherwise.
- Sensible set/rep schemes for the stated goal and experience level.
- target_weight null unless the trainer gives loads.
- equipment_name must match one entry from the equipment list verbatim, or be null.
"""


@router.post("/generate-workout")
def generate_workout(
    body: GenerateRequest,
    user: User = Depends(require_trainer),
    db: Session = Depends(get_db),
):
    consume_token("ai_generation", str(user.id), settings.AI_GENERATION_DAILY_LIMIT)

    if not settings.ANTHROPIC_API_KEY:
        raise HTTPException(status_code=503, detail="AI engine not configured (missing API key)")

    equipment = db.query(Equipment).all()
    equipment_names = [e.name for e in equipment]
    name_to_id = {e.name.lower(): str(e.id) for e in equipment}

    client = Anthropic(api_key=settings.ANTHROPIC_API_KEY)
    try:
        msg = client.messages.create(
            model="claude-sonnet-5",
            max_tokens=4000,
            system=SYSTEM_FRAME + "\n\nEquipment list:\n" + "\n".join(equipment_names),
            messages=[{"role": "user", "content": body.prompt}],
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AI generation failed: {exc}")

    raw = msg.content[0].text.strip()
    if raw.startswith("```"):
        raw = raw.strip("`")
        raw = raw[raw.find("{"):]
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="AI returned malformed JSON")

    # Map equipment names back to database IDs for the workout builder.
    for ex in data.get("exercises", []):
        eq_name = (ex.pop("equipment_name", None) or "")
        ex["equipment_id"] = name_to_id.get(eq_name.lower())

    return data
