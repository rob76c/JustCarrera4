"""Training programs — per-client folder of phases ('Week 1-4', …) plus
workout scheduling onto the client's calendar."""
import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..core.security import require_trainer
from ..database import get_db
from ..models import ProgramPhase, ScheduledWorkout, TrainingProgram, User, Workout

router = APIRouter(prefix="/programs", tags=["programs"])


class PhaseIn(BaseModel):
    weeks: int = Field(default=4, ge=1, le=52)
    name: str | None = None  # auto-named "Week N-M" when omitted


class ScheduleIn(BaseModel):
    dates: list[date] = Field(default_factory=list)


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


@router.put("/workouts/{workout_id}/schedule")
def set_workout_schedule(
    workout_id: str,
    body: ScheduleIn,
    user: User = Depends(require_trainer),
    db: Session = Depends(get_db),
):
    """Replace the set of days this workout is scheduled on."""
    w = db.query(Workout).filter(Workout.id == uuid.UUID(workout_id)).first()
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
