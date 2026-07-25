import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload, selectinload

from ..core.security import get_current_user, require_trainer
from ..database import get_db
from ..models import Equipment, Exercise, Set, User, Workout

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


def _serialize(w: Workout) -> dict:
    return {
        "id": str(w.id),
        "title": w.title,
        "created_by_trainer_id": str(w.created_by_trainer_id),
        "assigned_to_client_id": str(w.assigned_to_client_id) if w.assigned_to_client_id else None,
        "phase_id": str(w.phase_id) if w.phase_id else None,
        "scheduled_dates": [s.scheduled_date.isoformat() for s in w.scheduled],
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
                        "logged_reps": s.logged_reps,
                        "logged_weight": s.logged_weight,
                    }
                    for s in e.sets
                ],
            }
            for e in w.exercises
        ],
    }


def _visible_workout(db: Session, workout_id: str, user: User) -> Workout:
    """RLS-style boundary enforced in the app layer: trainers see their own,
    clients see what is assigned to them."""
    w = (
        db.query(Workout)
        .options(joinedload(Workout.exercises).joinedload(Exercise.sets), selectinload(Workout.scheduled))
        .filter(Workout.id == uuid.UUID(workout_id))
        .filter(or_(Workout.created_by_trainer_id == user.id, Workout.assigned_to_client_id == user.id))
        .first()
    )
    if not w:
        raise HTTPException(status_code=404, detail="Workout not found")
    return w


@router.get("")
def list_workouts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(Workout).options(
        joinedload(Workout.exercises).joinedload(Exercise.sets),
        selectinload(Workout.scheduled),
    )
    if user.role == "trainer":
        q = q.filter(Workout.created_by_trainer_id == user.id)
    else:
        q = q.filter(Workout.assigned_to_client_id == user.id)
    return [_serialize(w) for w in q.order_by(Workout.created_at.desc()).all()]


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
    return _serialize(_visible_workout(db, str(w.id), user))


@router.put("/{workout_id}")
def update_workout(workout_id: str, body: WorkoutIn, user: User = Depends(require_trainer), db: Session = Depends(get_db)):
    w = _visible_workout(db, workout_id, user)
    if w.created_by_trainer_id != user.id:
        raise HTTPException(status_code=403, detail="Not your workout")
    w.title = body.title
    w.assigned_to_client_id = uuid.UUID(body.assigned_to_client_id) if body.assigned_to_client_id else None
    w.phase_id = uuid.UUID(body.phase_id) if body.phase_id else None
    # Replace the whole exercise tree; delete-orphan cascade removes old sets.
    w.exercises.clear()
    db.flush()
    _add_exercises(db, w, body.exercises)
    db.commit()
    return _serialize(_visible_workout(db, workout_id, user))


@router.get("/{workout_id}")
def get_workout(workout_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize(_visible_workout(db, workout_id, user))


@router.delete("/{workout_id}", status_code=204)
def delete_workout(workout_id: str, user: User = Depends(require_trainer), db: Session = Depends(get_db)):
    w = _visible_workout(db, workout_id, user)
    if w.created_by_trainer_id != user.id:
        raise HTTPException(status_code=403, detail="Not your workout")
    db.delete(w)
    db.commit()


@router.patch("/sets/{set_id}")
def log_set(set_id: str, body: SetLog, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = db.query(Set).filter(Set.id == uuid.UUID(set_id)).first()
    if not s:
        raise HTTPException(status_code=404, detail="Set not found")
    _visible_workout(db, str(s.exercise.workout_id), user)  # authorization check
    if body.logged_reps is not None:
        s.logged_reps = body.logged_reps
    if body.logged_weight is not None:
        s.logged_weight = body.logged_weight
    db.commit()
    return {"ok": True}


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
