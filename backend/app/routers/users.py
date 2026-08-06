import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from ..core.security import get_current_user, require_trainer
from ..database import get_db
from ..models import ClientProfile, Exercise, ExerciseSetLog, Friendship, User, Workout, WorkoutLog

router = APIRouter(prefix="/users", tags=["users"])


class FriendRequest(BaseModel):
    username: str


@router.get("/clients")
def list_clients(_: User = Depends(require_trainer), db: Session = Depends(get_db)):
    """Clients available for workout assignment."""
    clients = db.query(User).filter(User.role == "client").order_by(User.name).all()
    return [{"id": str(c.id), "name": c.name, "username": c.username} for c in clients]


@router.get("/clients/{client_id}/summary")
def client_summary(client_id: str, _: User = Depends(require_trainer), db: Session = Depends(get_db)):
    """Everything a trainer sees when opening a client from the Clients tab."""
    try:
        cid = uuid.UUID(client_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Client not found")
    client = db.query(User).filter(User.id == cid, User.role == "client").first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")
    profile = db.query(ClientProfile).filter(ClientProfile.user_id == client.id).first()

    total_workouts = db.query(WorkoutLog).filter(WorkoutLog.user_id == client.id).count()

    # No explicit trainer assignment yet — attribute the client to whoever
    # assigned them a workout most recently.
    last_assigned = (
        db.query(Workout)
        .filter(Workout.assigned_to_client_id == client.id, Workout.deleted_at.is_(None))
        .order_by(Workout.created_at.desc())
        .first()
    )
    trainer = (
        db.query(User).filter(User.id == last_assigned.created_by_trainer_id).first()
        if last_assigned else None
    )

    # Exercise compliance: logged sets vs. prescribed sets across every
    # workout assigned to this client.
    assigned = (
        db.query(Workout)
        .options(joinedload(Workout.exercises).joinedload(Exercise.sets))
        .filter(Workout.assigned_to_client_id == client.id, Workout.deleted_at.is_(None))
        .all()
    )
    prescribed = {
        (w.id, e.catalog_exercise_id or (e.name or "").strip().lower(), s.set_number)
        for w in assigned for e in w.exercises for s in e.sets
    }
    logged = {
        (l.workout_id, l.exercise_key, l.set_number)
        for l in db.query(ExerciseSetLog).filter(
            ExerciseSetLog.client_id == client.id,
            or_(ExerciseSetLog.logged_reps.isnot(None), ExerciseSetLog.logged_weight.isnot(None)),
        )
    }
    all_sets = prescribed
    completed_sets = len(prescribed & logged)

    age = None
    dob = profile.date_of_birth if profile else None
    if dob:
        try:
            born = datetime.strptime(dob, "%Y-%m-%d").date()
            today = datetime.now(timezone.utc).date()
            age = today.year - born.year - ((today.month, today.day) < (born.month, born.day))
        except ValueError:
            pass

    gym = (profile.gym_place or {}) if profile else {}
    return {
        "id": str(client.id),
        "name": client.name,
        "username": client.username,
        "email": client.email,
        "total_workouts": total_workouts,
        "total_cardio_activities": 0,  # cardio tracking not implemented yet
        "last_signed_in": client.last_login_at.isoformat() if client.last_login_at else None,
        "last_message_sent": None,      # messaging not implemented yet
        "last_message_received": None,  # messaging not implemented yet
        "assigned_trainer": trainer.name if trainer else None,
        "assigned_location": gym.get("name"),
        "gym_address": gym.get("address"),
        "age": age,
        "date_of_birth": dob,
        "height_cm": profile.height_cm if profile else None,
        "activity_level": (profile.fitness_habits or profile.fitness_experience) if profile else None,
        "country": profile.country if profile else None,
        "state_province": profile.state_province if profile else None,
        "added_on": client.created_at.isoformat() if client.created_at else None,
        "trial_status": (profile.trial_status if profile and profile.trial_status else "active"),
        "timezone": profile.timezone if profile else None,
        "calendar_lookahead_days": (
            profile.calendar_lookahead_days
            if profile and profile.calendar_lookahead_days is not None else 7
        ),
        "units": (profile.units if profile and profile.units else "imperial"),
        "meal_workflow": (profile.meal_workflow if profile and profile.meal_workflow else "manual"),
        "compliance": {
            "total_sets": len(all_sets),
            "completed_sets": completed_sets,
            "percent": round(completed_sets / len(all_sets) * 100) if all_sets else None,
        },
        "body_weight_kg": profile.weight_kg if profile else None,
    }


@router.get("/friends")
def list_friends(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    links = db.query(Friendship).filter(
        or_(Friendship.user_id == user.id, Friendship.friend_id == user.id)
    ).all()
    ids = {l.friend_id if l.user_id == user.id else l.user_id for l in links}
    friends = db.query(User).filter(User.id.in_(ids)).all() if ids else []
    return [{"id": str(f.id), "name": f.name, "username": f.username} for f in friends]


@router.post("/friends", status_code=201)
def add_friend(body: FriendRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    friend = db.query(User).filter(User.username == body.username.lower()).first()
    if not friend:
        raise HTTPException(status_code=404, detail="User not found")
    if friend.id == user.id:
        raise HTTPException(status_code=422, detail="Cannot friend yourself")
    exists = db.query(Friendship).filter(
        or_(
            (Friendship.user_id == user.id) & (Friendship.friend_id == friend.id),
            (Friendship.user_id == friend.id) & (Friendship.friend_id == user.id),
        )
    ).first()
    if exists:
        raise HTTPException(status_code=409, detail="Already friends")
    db.add(Friendship(user_id=user.id, friend_id=friend.id))
    db.commit()
    return {"ok": True, "friend": {"id": str(friend.id), "name": friend.name, "username": friend.username}}
