import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload, selectinload

from ..core.security import get_current_user, require_trainer
from ..database import get_db
from ..models import (
    Equipment, Exercise, ExerciseSetLog, ScheduledWorkout, Set, User, Workout, utcnow,
)

router = APIRouter(prefix="/workouts", tags=["workouts"])


class SetIn(BaseModel):
    set_number: int
    target_reps: int | None = None
    target_weight: float | None = None
    target_time_seconds: int | None = None
    rest_seconds: int | None = None


class ExerciseIn(BaseModel):
    sequence_order: int
    name: str
    equipment_id: str | None = None
    catalog_exercise_id: str | None = None
    mode: Literal["reps", "time"] = "reps"
    target_time_seconds: int | None = None
    rest_seconds: int | None = None
    sets: list[SetIn] = Field(default_factory=list)


class WorkoutIn(BaseModel):
    title: str
    assigned_to_client_id: str | None = None
    phase_id: str | None = None
    exercises: list[ExerciseIn] = Field(default_factory=list)


class SetLog(BaseModel):
    logged_reps: int | None = None
    logged_weight: float | None = None


def _exercise_key(e: Exercise) -> str:
    """Stable identity for an exercise within a workout — survives the trainer
    rebuilding the exercise rows on edit."""
    return e.catalog_exercise_id or (e.name or "").strip().lower()


def _logs_for(db: Session, workouts: list[Workout]) -> dict:
    """{workout_id: {(exercise_key, set_number): log}} for the assigned client."""
    ids = [w.id for w in workouts if w.assigned_to_client_id]
    if not ids:
        return {}
    out: dict = {}
    for row in db.query(ExerciseSetLog).filter(ExerciseSetLog.workout_id.in_(ids)).all():
        out.setdefault(row.workout_id, {})[(row.exercise_key, row.set_number)] = row
    return out


def _serialize(w: Workout, logs: dict | None = None) -> dict:
    logs = logs or {}
    return {
        "id": str(w.id),
        "title": w.title,
        "created_by_trainer_id": str(w.created_by_trainer_id),
        "assigned_to_client_id": str(w.assigned_to_client_id) if w.assigned_to_client_id else None,
        "phase_id": str(w.phase_id) if w.phase_id else None,
        "scheduled_dates": [s.scheduled_date.isoformat() for s in w.scheduled],
        "deleted": w.deleted_at is not None,
        "created_at": w.created_at.isoformat() if w.created_at else None,
        "exercises": [
            {
                "id": str(e.id),
                "sequence_order": e.sequence_order,
                "name": e.name,
                "equipment_id": str(e.equipment_id) if e.equipment_id else None,
                "catalog_exercise_id": e.catalog_exercise_id,
                "mode": e.mode or "reps",
                "target_time_seconds": e.target_time_seconds,
                "rest_seconds": e.rest_seconds,
                "sets": [
                    {
                        "id": str(s.id),
                        "set_number": s.set_number,
                        "target_reps": s.target_reps,
                        "target_weight": s.target_weight,
                        "target_time_seconds": s.target_time_seconds,
                        "rest_seconds": s.rest_seconds,
                        # Logged values live in exercise_set_logs, keyed by
                        # exercise identity rather than the prescription row.
                        "logged_reps": getattr(logs.get((_exercise_key(e), s.set_number)), "logged_reps", None),
                        "logged_weight": getattr(logs.get((_exercise_key(e), s.set_number)), "logged_weight", None),
                    }
                    for s in e.sets
                ],
            }
            for e in w.exercises
        ],
    }


def _visible_workout(db: Session, workout_id: str, user: User, include_deleted: bool = False) -> Workout:
    """RLS-style boundary enforced in the app layer: trainers see their own,
    clients see what is assigned to them. Deleted workouts stay reachable for
    clients so their history keeps rendering."""
    q = (
        db.query(Workout)
        .options(joinedload(Workout.exercises).joinedload(Exercise.sets), selectinload(Workout.scheduled))
        .filter(Workout.id == uuid.UUID(workout_id))
        .filter(or_(Workout.created_by_trainer_id == user.id, Workout.assigned_to_client_id == user.id))
    )
    if not include_deleted and user.role == "trainer":
        q = q.filter(Workout.deleted_at.is_(None))
    w = q.first()
    if not w:
        raise HTTPException(status_code=404, detail="Workout not found")
    return w


@router.get("")
def list_workouts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(Workout).options(
        joinedload(Workout.exercises).joinedload(Exercise.sets),
        selectinload(Workout.scheduled),
    ).filter(Workout.deleted_at.is_(None))
    if user.role == "trainer":
        q = q.filter(Workout.created_by_trainer_id == user.id)
    else:
        q = q.filter(Workout.assigned_to_client_id == user.id)
    workouts = q.order_by(Workout.created_at.desc()).all()
    logs = _logs_for(db, workouts)
    return [_serialize(w, logs.get(w.id)) for w in workouts]


def _add_exercises(db: Session, workout: Workout, exercises: list[ExerciseIn]) -> None:
    for ex in exercises:
        e = Exercise(
            workout_id=workout.id,
            sequence_order=ex.sequence_order,
            name=ex.name,
            equipment_id=uuid.UUID(ex.equipment_id) if ex.equipment_id else None,
            catalog_exercise_id=ex.catalog_exercise_id,
            mode=ex.mode,
            target_time_seconds=ex.target_time_seconds,
            rest_seconds=ex.rest_seconds,
        )
        db.add(e)
        db.flush()
        for st in ex.sets:
            db.add(Set(exercise_id=e.id, set_number=st.set_number,
                       target_reps=st.target_reps, target_weight=st.target_weight,
                       target_time_seconds=st.target_time_seconds, rest_seconds=st.rest_seconds))


@router.post("", status_code=201)
def create_workout(body: WorkoutIn, user: User = Depends(require_trainer), db: Session = Depends(get_db)):
    w = Workout(
        title=body.title,
        created_by_trainer_id=user.id,
        assigned_to_client_id=uuid.UUID(body.assigned_to_client_id) if body.assigned_to_client_id else None,
        phase_id=uuid.UUID(body.phase_id) if body.phase_id else None,
    )
    db.add(w)
    db.flush()
    _add_exercises(db, w, body.exercises)
    db.commit()
    fresh = _visible_workout(db, str(w.id), user)
    return _serialize(fresh, _logs_for(db, [fresh]).get(fresh.id))


@router.put("/{workout_id}")
def update_workout(workout_id: str, body: WorkoutIn, user: User = Depends(require_trainer), db: Session = Depends(get_db)):
    w = _visible_workout(db, workout_id, user)
    if w.created_by_trainer_id != user.id:
        raise HTTPException(status_code=403, detail="Not your workout")
    w.title = body.title
    w.assigned_to_client_id = uuid.UUID(body.assigned_to_client_id) if body.assigned_to_client_id else None
    w.phase_id = uuid.UUID(body.phase_id) if body.phase_id else None
    # Replace the whole exercise tree; delete-orphan cascade removes old sets.
    # Client logs are keyed by exercise identity, not these rows, so they
    # survive the rebuild.
    w.exercises.clear()
    db.flush()
    _add_exercises(db, w, body.exercises)
    db.commit()
    fresh = _visible_workout(db, workout_id, user)
    return _serialize(fresh, _logs_for(db, [fresh]).get(fresh.id))


@router.get("/{workout_id}")
def get_workout(workout_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    w = _visible_workout(db, workout_id, user, include_deleted=True)
    return _serialize(w, _logs_for(db, [w]).get(w.id))


@router.delete("/{workout_id}", status_code=204)
def delete_workout(workout_id: str, user: User = Depends(require_trainer), db: Session = Depends(get_db)):
    """Soft delete: the workout leaves the trainer's UI and any upcoming
    sessions drop off the client's calendar, but everything the client already
    logged — and their past schedule — stays intact."""
    w = _visible_workout(db, workout_id, user)
    if w.created_by_trainer_id != user.id:
        raise HTTPException(status_code=403, detail="Not your workout")
    w.deleted_at = utcnow()
    db.query(ScheduledWorkout).filter(
        ScheduledWorkout.workout_id == w.id,
        ScheduledWorkout.scheduled_date >= date.today(),
    ).delete(synchronize_session=False)
    db.commit()


@router.patch("/sets/{set_id}")
def log_set(set_id: str, body: SetLog, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Record what was actually done. Stored against the exercise (via
    exercise_set_logs), not the prescription row, so trainer edits to the
    workout never wipe it."""
    s = db.query(Set).filter(Set.id == uuid.UUID(set_id)).first()
    if not s:
        raise HTTPException(status_code=404, detail="Set not found")
    w = _visible_workout(db, str(s.exercise.workout_id), user, include_deleted=True)

    client_id = w.assigned_to_client_id or (user.id if user.role == "client" else None)
    if not client_id:
        raise HTTPException(status_code=422, detail="Workout is not assigned to a client")

    key = _exercise_key(s.exercise)
    log = (
        db.query(ExerciseSetLog)
        .filter(
            ExerciseSetLog.client_id == client_id,
            ExerciseSetLog.workout_id == w.id,
            ExerciseSetLog.exercise_key == key,
            ExerciseSetLog.set_number == s.set_number,
        )
        .first()
    )
    if not log:
        log = ExerciseSetLog(
            client_id=client_id, workout_id=w.id, workout_title=w.title,
            exercise_key=key, exercise_name=s.exercise.name, set_number=s.set_number,
        )
        db.add(log)

    # Only touch what the caller actually sent, so an explicit null clears it.
    sent = body.model_fields_set
    if "logged_reps" in sent:
        log.logged_reps = body.logged_reps
    if "logged_weight" in sent:
        log.logged_weight = body.logged_weight
    log.logged_at = utcnow()
    log.exercise_name = s.exercise.name
    log.workout_title = w.title
    db.commit()
    return {"ok": True, "logged_reps": log.logged_reps, "logged_weight": log.logged_weight}


@router.post("/exercises/{exercise_id}/swap")
def swap_occupied_machine(exercise_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Crowded Gym Fallback: machine occupied -> swap to an is_alternative
    equipment mapped to the same parent cluster."""
    e = db.query(Exercise).filter(Exercise.id == uuid.UUID(exercise_id)).first()
    if not e:
        raise HTTPException(status_code=404, detail="Exercise not found")
    _visible_workout(db, str(e.workout_id), user)
    if not e.equipment_id:
        raise HTTPException(status_code=422, detail="Exercise has no equipment to swap")

    current = db.query(Equipment).filter(Equipment.id == e.equipment_id).first()
    cluster_parent = current.parent_equipment_id or current.id
    alt = (
        db.query(Equipment)
        .filter(
            Equipment.parent_equipment_id == cluster_parent,
            Equipment.is_alternative.is_(True),
            Equipment.id != current.id,
        )
        .first()
    )
    if not alt:
        raise HTTPException(status_code=404, detail="No alternative equipment available")
    e.equipment_id = alt.id
    db.commit()
    return {"ok": True, "swapped_to": {"id": str(alt.id), "name": alt.name}}
