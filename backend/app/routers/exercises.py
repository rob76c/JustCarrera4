"""Exercise catalog — the searchable library behind the trainer's
drag-and-drop workout builder."""
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..config import settings
from ..core import exercise_media
from ..core.security import get_current_user, require_trainer
from ..database import get_db
from ..models import ExerciseCatalog, User

router = APIRouter(prefix="/exercises", tags=["exercises"])


class ExerciseIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    equipment: str | None = None
    instructions: str = ""


def _summary(e: ExerciseCatalog) -> dict:
    """Everything the exercise chooser needs. The catalog runs to over a
    thousand rows, so the long-form text is left to the detail endpoint."""
    return {
        "exerciseId": e.id,
        "name": e.name,
        "bodyParts": e.body_parts or [],
        "targetMuscles": e.target_muscles or [],
        "secondaryMuscles": e.secondary_muscles or [],
        "equipments": e.equipments or [],
        "difficulty": e.difficulty,
        "exerciseTypes": e.exercise_types or [],
        "imageUrls": e.image_urls or {},
        "gifUrls": e.gif_urls or {},
        "isCustom": bool(e.is_custom),
        "mediaStatus": e.media_status or "none",
    }


def _serialize(e: ExerciseCatalog) -> dict:
    return {
        **_summary(e),
        "overview": e.overview,
        "instructions": e.instructions or [],
    }


@router.get("")
def list_exercises(
    search: str = "",
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(ExerciseCatalog)
    if search:
        q = q.filter(ExerciseCatalog.name.ilike(f"%{search}%"))
    return [_summary(e) for e in q.order_by(ExerciseCatalog.name).all()]


@router.post("", status_code=201)
def create_exercise(
    body: ExerciseIn,
    background: BackgroundTasks,
    user: User = Depends(require_trainer),
    db: Session = Depends(get_db),
):
    """Add a trainer's own exercise to the catalog. Media is generated later,
    in batches — see core/exercise_media.py."""
    name = body.name.strip()
    if db.query(ExerciseCatalog).filter(ExerciseCatalog.name.ilike(name)).first():
        raise HTTPException(status_code=409, detail="An exercise with that name already exists")

    # One step per non-empty line, matching the catalog's existing shape.
    steps = [line.strip() for line in body.instructions.splitlines() if line.strip()]
    equipment = (body.equipment or "").strip()

    exercise = ExerciseCatalog(
        id=f"cus_{uuid.uuid4().hex[:10]}",
        name=name,
        body_parts=[],
        target_muscles=[],
        secondary_muscles=[],
        equipments=[equipment] if equipment else [],
        difficulty=None,
        exercise_types=["strength"],
        image_urls={},
        gif_urls={},
        overview=None,
        instructions=[f"Step:{i} {s}" for i, s in enumerate(steps, start=1)],
        related_exercise_ids=[],
        is_custom=True,
        created_by_trainer_id=user.id,
        media_status="pending",
    )
    db.add(exercise)
    db.commit()
    db.refresh(exercise)

    waiting = exercise_media.pending_count(db)
    batch_size = max(1, settings.EXERCISE_MEDIA_BATCH_SIZE)
    queued = waiting >= batch_size and exercise_media.is_configured()
    if queued:
        background.add_task(exercise_media.run_pending_media_job)

    return {
        "exercise": _serialize(exercise),
        "pendingMedia": waiting,
        "batchSize": batch_size,
        "mediaGenerationQueued": queued,
        "mediaGenerationConfigured": exercise_media.is_configured(),
    }


@router.get("/media/status")
def media_status(_: User = Depends(require_trainer), db: Session = Depends(get_db)):
    counts = {"pending": 0, "generating": 0, "ready": 0, "failed": 0}
    rows = (
        db.query(ExerciseCatalog.media_status, ExerciseCatalog.id)
        .filter(ExerciseCatalog.is_custom.is_(True))
        .all()
    )
    for status, _id in rows:
        counts[status] = counts.get(status, 0) + 1
    return {
        **counts,
        "batchSize": max(1, settings.EXERCISE_MEDIA_BATCH_SIZE),
        "configured": exercise_media.is_configured(),
    }


@router.post("/media/generate")
def generate_media_now(
    background: BackgroundTasks,
    _: User = Depends(require_trainer),
    db: Session = Depends(get_db),
):
    """Run the batch job immediately, even below the batch threshold."""
    if not exercise_media.is_configured():
        raise HTTPException(status_code=503, detail="Media generation is not configured (GEMINI_API_KEY / S3_BUCKET)")
    waiting = exercise_media.pending_count(db)
    background.add_task(exercise_media.run_pending_media_job, True)
    return {"started": True, "pending": waiting}


@router.get("/{exercise_id}")
def get_exercise(
    exercise_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    e = db.query(ExerciseCatalog).filter(ExerciseCatalog.id == exercise_id).first()
    if not e:
        raise HTTPException(status_code=404, detail="Exercise not found")
    return _serialize(e)
