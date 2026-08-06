"""Trainer activity feed — workout assignments, client completions, and
client goals, merged into one reverse-chronological stream."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..core.security import require_trainer
from ..database import get_db
from ..models import ClientProfile, User, Workout, WorkoutLog

router = APIRouter(prefix="/activity", tags=["activity"])

FEED_LIMIT = 50


@router.get("/feed")
def feed(user: User = Depends(require_trainer), db: Session = Depends(get_db)):
    clients = db.query(User).filter(User.role == "client").all()
    client_name = {c.id: c.name for c in clients}
    client_ids = list(client_name.keys())

    events = []

    # Workouts this trainer assigned to clients.
    assigned = (
        db.query(Workout)
        .filter(
            Workout.created_by_trainer_id == user.id,
            Workout.assigned_to_client_id.isnot(None),
            Workout.deleted_at.is_(None),
        )
        .all()
    )
    for w in assigned:
        events.append({
            "type": "workout_assigned",
            "at": w.created_at.isoformat() if w.created_at else None,
            "workout_id": str(w.id),
            "workout_title": w.title,
            "client_name": client_name.get(w.assigned_to_client_id, "a client"),
        })

    # Workouts clients finished (their Log entries).
    if client_ids:
        logs = db.query(WorkoutLog).filter(WorkoutLog.user_id.in_(client_ids)).all()
        for l in logs:
            events.append({
                "type": "workout_completed",
                "at": l.completed_at.isoformat() if l.completed_at else None,
                "workout_id": str(l.workout_id) if l.workout_id else None,
                "workout_title": l.title,
                "client_name": client_name.get(l.user_id, "a client"),
            })

        # Goals clients set during onboarding, stamped with when they joined.
        users_by_id = {c.id: c for c in clients}
        profiles = db.query(ClientProfile).filter(ClientProfile.user_id.in_(client_ids)).all()
        for p in profiles:
            if p.goals:
                u = users_by_id.get(p.user_id)
                events.append({
                    "type": "goals_set",
                    "at": u.created_at.isoformat() if u and u.created_at else None,
                    "client_name": client_name.get(p.user_id, "a client"),
                    "goals": p.goals,
                })

    events.sort(key=lambda e: e["at"] or "", reverse=True)
    return events[:FEED_LIMIT]
