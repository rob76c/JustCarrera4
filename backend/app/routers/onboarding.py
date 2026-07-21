from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..core.security import require_client
from ..database import get_db
from ..models import ClientProfile, User

router = APIRouter(prefix="/onboarding", tags=["onboarding"])


class OnboardingPayload(BaseModel):
    """Partial saves allowed — each of the 9 screens PATCHes what it collected."""
    goals: list[str] | None = None                # 1
    fitness_habits: str | None = None             # 2
    fitness_experience: str | None = None         # 3
    workout_location_type: str | None = None      # 4
    gym_place: dict | None = None                 # 5
    equipment_ids: list[str] | None = None        # 6
    schedule_mode: str | None = None              # 7
    days_per_week: int | None = None
    specific_days: list[str] | None = None
    date_of_birth: str | None = None              # 8
    gender: str | None = None
    height_cm: float | None = None
    weight_kg: float | None = None
    attribution: str | None = None                # 9
    complete: bool | None = None


def _get_or_create_profile(db: Session, user: User) -> ClientProfile:
    profile = db.query(ClientProfile).filter(ClientProfile.user_id == user.id).first()
    if not profile:
        profile = ClientProfile(user_id=user.id)
        db.add(profile)
        db.flush()
    return profile


@router.get("/profile")
def get_profile(user: User = Depends(require_client), db: Session = Depends(get_db)):
    profile = _get_or_create_profile(db, user)
    db.commit()
    return {
        c.name: getattr(profile, c.name)
        for c in ClientProfile.__table__.columns
        if c.name not in ("id", "user_id")
    }


@router.patch("/profile")
def update_profile(
    body: OnboardingPayload,
    user: User = Depends(require_client),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, user)
    data = body.model_dump(exclude_unset=True)
    complete = data.pop("complete", None)
    for field, value in data.items():
        setattr(profile, field, value)
    if complete:
        user.onboarding_complete = True
    db.commit()
    return {"ok": True, "onboarding_complete": user.onboarding_complete}
