"""Workout log — history, calendar dates, total count, and current streak."""
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..core.security import get_current_user
from ..database import get_db
from ..models import User, Workout, WorkoutLog

router = APIRouter(prefix="/logs", tags=["logs"])


class LogCreate(BaseModel):
    workout_id: str | None = None
    title: str | None = None  # required when no workout_id (freestyle session)


def _current_streak(dates: set, tz_offset: int) -> int:
    """Consecutive training days counting back from today (or yesterday,
    so an unfinished today doesn't break the run)."""
    today = (datetime.now(timezone.utc) - timedelta(minutes=tz_offset)).date()
    anchor = today if today in dates else today - timedelta(days=1)
    if anchor not in dates:
        return 0
    streak = 0
    day = anchor
    while day in dates:
        streak += 1
        day -= timedelta(days=1)
    return streak


@router.post("", status_code=201)
def create_log(body: LogCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    title = (body.title or "").strip()
    if body.workout_id:
        w = (
            db.query(Workout)
            .filter(Workout.id == uuid.UUID(body.workout_id))
            .filter(or_(Workout.created_by_trainer_id == user.id, Workout.assigned_to_client_id == user.id))
            .first()
        )
        if not w:
            raise HTTPException(status_code=404, detail="Workout not found")
        title = title or w.title
    if not title:
        raise HTTPException(status_code=422, detail="title required when no workout_id given")

    log = WorkoutLog(
        user_id=user.id,
        workout_id=uuid.UUID(body.workout_id) if body.workout_id else None,
        title=title,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return {"id": str(log.id), "title": log.title, "completed_at": log.completed_at.isoformat()}


@router.get("/summary")
def summary(
    tz_offset: int = 0,  # JS Date.getTimezoneOffset(): minutes, positive west of UTC
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tz_offset = max(-840, min(840, tz_offset))

    # Trainers see the programs they built — one entry per workout, stamped
    # at creation time. Nothing is written when they visit the Trainer Log.
    if user.role == "trainer":
        workouts = (
            db.query(Workout)
            .filter(Workout.created_by_trainer_id == user.id, Workout.deleted_at.is_(None))
            .order_by(Workout.created_at.desc())
            .all()
        )
        dates = {(w.created_at - timedelta(minutes=tz_offset)).date() for w in workouts if w.created_at}
        return {
            "total_workouts": len(workouts),
            "current_streak": _current_streak(dates, tz_offset),
            "dates": sorted(d.isoformat() for d in dates),
            "entries": [
                {
                    "id": str(w.id),
                    "title": w.title,
                    "workout_id": str(w.id),
                    "completed_at": w.created_at.isoformat() if w.created_at else None,
                }
                for w in workouts[:50]
            ],
        }

    logs = (
        db.query(WorkoutLog)
        .filter(WorkoutLog.user_id == user.id)
        .order_by(WorkoutLog.completed_at.desc())
        .all()
    )
    dates = {(l.completed_at - timedelta(minutes=tz_offset)).date() for l in logs}
    return {
        "total_workouts": len(logs),
        "current_streak": _current_streak(dates, tz_offset),
        "dates": sorted(d.isoformat() for d in dates),
        "entries": [
            {
                "id": str(l.id),
                "title": l.title,
                "workout_id": str(l.workout_id) if l.workout_id else None,
                "completed_at": l.completed_at.isoformat(),
            }
            for l in logs[:50]
        ],
    }


@router.delete("/{log_id}", status_code=204)
def delete_log(log_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    log = db.query(WorkoutLog).filter(
        WorkoutLog.id == uuid.UUID(log_id), WorkoutLog.user_id == user.id
    ).first()
    if not log:
        raise HTTPException(status_code=404, detail="Log entry not found")
    db.delete(log)
    db.commit()
