"""Training programs — per-client folder of phases ('Week 1-4', …) plus
workout scheduling onto the client's calendar."""
import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, joinedload

from ..core.security import require_client, require_trainer
from ..database import get_db
from ..models import Exercise, ProgramPhase, ScheduledWorkout, Set, TrainingProgram, User, Workout
from .workouts import _serialize as _serialize_workout

router = APIRouter(prefix="/programs", tags=["programs"])


class PhaseIn(BaseModel):
    weeks: int = Field(default=4, ge=1, le=52)
    name: str | None = None  # auto-named "Week N-M" when omitted


class ScheduleIn(BaseModel):
    dates: list[date] = Field(default_factory=list)


class PhaseWorkoutIn(BaseModel):
    workout_id: str


def _phase_out(p: ProgramPhase) -> dict:
    return {"id": str(p.id), "name": p.name, "weeks": p.weeks, "sequence_order": p.sequence_order}


@router.get("/client/{client_id}")
def get_client_program(client_id: str, _: User = Depends(require_trainer), db: Session = Depends(get_db)):
    """Fetch (or lazily create) the client's program. A new program starts
    with the default 'Week 1-4' phase — the client's first month."""
    try:
        cid = uuid.UUID(client_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Client not found")
    client = db.query(User).filter(User.id == cid, User.role == "client").first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found")

    program = db.query(TrainingProgram).filter(TrainingProgram.client_id == client.id).first()
    if not program:
        program = TrainingProgram(client_id=client.id, name=f"{client.name} Program")
        db.add(program)
        db.flush()
        db.add(ProgramPhase(program_id=program.id, sequence_order=1, name="Week 1-4", weeks=4))
        db.commit()
        db.refresh(program)

    schedules = db.query(ScheduledWorkout).filter(ScheduledWorkout.client_id == client.id).all()
    return {
        "id": str(program.id),
        "name": program.name,
        "client_id": str(client.id),
        "client_name": client.name,
        "phases": [_phase_out(p) for p in program.phases],
        "scheduled": [
            {"workout_id": str(s.workout_id), "date": s.scheduled_date.isoformat()}
            for s in schedules
        ],
    }


@router.get("/my-schedule")
def my_schedule(user: User = Depends(require_client), db: Session = Depends(get_db)):
    """The signed-in client's own scheduled workouts, for their calendar."""
    rows = (
        db.query(ScheduledWorkout, Workout)
        .join(Workout, Workout.id == ScheduledWorkout.workout_id)
        .filter(ScheduledWorkout.client_id == user.id)
        .order_by(ScheduledWorkout.scheduled_date)
        .all()
    )
    return [
        {
            "workout_id": str(w.id),
            "title": w.title,
            "date": s.scheduled_date.isoformat(),
        }
        for s, w in rows
    ]


@router.post("/{program_id}/phases", status_code=201)
def add_phase(program_id: str, body: PhaseIn, _: User = Depends(require_trainer), db: Session = Depends(get_db)):
    program = db.query(TrainingProgram).filter(TrainingProgram.id == uuid.UUID(program_id)).first()
    if not program:
        raise HTTPException(status_code=404, detail="Program not found")
    covered = sum(p.weeks or 0 for p in program.phases)
    name = (body.name or "").strip() or f"Week {covered + 1}-{covered + body.weeks}"
    phase = ProgramPhase(
        program_id=program.id,
        sequence_order=len(program.phases) + 1,
        name=name,
        weeks=body.weeks,
    )
    db.add(phase)
    db.commit()
    db.refresh(phase)
    return _phase_out(phase)


@router.post("/phases/{phase_id}/workouts", status_code=201)
def add_workout_to_phase(
    phase_id: str,
    body: PhaseWorkoutIn,
    user: User = Depends(require_trainer),
    db: Session = Depends(get_db),
):
    """File a workout from the trainer's library into a program phase.

    If the workout already belongs to this client it is moved into the
    phase; otherwise (unassigned or another client's) a copy is created for
    this client so the original program is never disturbed."""
    try:
        pid = uuid.UUID(phase_id)
        wid = uuid.UUID(body.workout_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Not found")

    phase = db.query(ProgramPhase).filter(ProgramPhase.id == pid).first()
    if not phase:
        raise HTTPException(status_code=404, detail="Phase not found")
    program = db.query(TrainingProgram).filter(TrainingProgram.id == phase.program_id).first()

    src = (
        db.query(Workout)
        .options(joinedload(Workout.exercises).joinedload(Exercise.sets))
        .filter(Workout.id == wid, Workout.deleted_at.is_(None))
        .first()
    )
    if not src or src.created_by_trainer_id != user.id:
        raise HTTPException(status_code=404, detail="Workout not found")

    if src.assigned_to_client_id == program.client_id:
        src.phase_id = phase.id
        db.commit()
        result_id, action = src.id, "moved"
    else:
        w = Workout(
            title=src.title,
            created_by_trainer_id=user.id,
            assigned_to_client_id=program.client_id,
            phase_id=phase.id,
        )
        db.add(w)
        db.flush()
        for e in src.exercises:
            ne = Exercise(
                workout_id=w.id,
                sequence_order=e.sequence_order,
                name=e.name,
                equipment_id=e.equipment_id,
                catalog_exercise_id=e.catalog_exercise_id,
                mode=e.mode,
                target_time_seconds=e.target_time_seconds,
                rest_seconds=e.rest_seconds,
            )
            db.add(ne)
            db.flush()
            for s in e.sets:
                # Copy prescription only — logged values stay with the source.
                db.add(Set(exercise_id=ne.id, set_number=s.set_number,
                           target_reps=s.target_reps, target_weight=s.target_weight,
                           target_time_seconds=s.target_time_seconds, rest_seconds=s.rest_seconds))
        db.commit()
        result_id, action = w.id, "copied"

    result = (
        db.query(Workout)
        .options(joinedload(Workout.exercises).joinedload(Exercise.sets))
        .filter(Workout.id == result_id)
        .first()
    )
    return {"action": action, "workout": _serialize_workout(result)}


@router.put("/workouts/{workout_id}/schedule")
def set_workout_schedule(
    workout_id: str,
    body: ScheduleIn,
    user: User = Depends(require_trainer),
    db: Session = Depends(get_db),
):
    """Replace the set of days this workout is scheduled on."""
    w = db.query(Workout).filter(Workout.id == uuid.UUID(workout_id), Workout.deleted_at.is_(None)).first()
    if not w or w.created_by_trainer_id != user.id:
        raise HTTPException(status_code=404, detail="Workout not found")
    if not w.assigned_to_client_id:
        raise HTTPException(status_code=422, detail="Assign the workout to a client before scheduling it")

    db.query(ScheduledWorkout).filter(ScheduledWorkout.workout_id == w.id).delete()
    unique_dates = sorted(set(body.dates))
    for d in unique_dates:
        db.add(ScheduledWorkout(workout_id=w.id, client_id=w.assigned_to_client_id, scheduled_date=d))
    db.commit()
    return {"workout_id": str(w.id), "dates": [d.isoformat() for d in unique_dates]}
