"""Exercise catalog — the searchable library behind the trainer's
drag-and-drop workout builder."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..core.security import get_current_user
from ..database import get_db
from ..models import ExerciseCatalog, User

router = APIRouter(prefix="/exercises", tags=["exercises"])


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
