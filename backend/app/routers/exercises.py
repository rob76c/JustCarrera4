"""Exercise catalog — the searchable library behind the trainer's
drag-and-drop workout builder."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..core.security import get_current_user
from ..database import get_db
from ..models import ExerciseCatalog, User

router = APIRouter(prefix="/exercises", tags=["exercises"])


def _serialize(e: ExerciseCatalog) -> dict:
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
    return [_serialize(e) for e in q.order_by(ExerciseCatalog.name).all()]
