import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean, Column, Date, DateTime, Enum, Float, ForeignKey, Integer,
    String, Text, UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from geoalchemy2 import Geometry

from ..database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False, index=True)
    username = Column(String, unique=True, nullable=False, index=True)
    phone = Column(String, unique=True, nullable=True, index=True)
    password_hash = Column(String, nullable=True)  # null for OAuth-only accounts
    google_sub = Column(String, unique=True, nullable=True)
    role = Column(Enum("trainer", "client", name="user_role"), nullable=False)
    onboarding_complete = Column(Boolean, default=False, nullable=False)
    last_login_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    profile = relationship("ClientProfile", back_populates="user", uselist=False)
    location = relationship("Location", back_populates="user", uselist=False)


class ClientProfile(Base):
    """Answers collected during the 9-screen client onboarding flow."""
    __tablename__ = "client_profiles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), unique=True, nullable=False)

    goals = Column(JSONB, default=list)                 # screen 1 (multi-select)
    fitness_habits = Column(String, nullable=True)      # screen 2
    fitness_experience = Column(String, nullable=True)  # screen 3
    workout_location_type = Column(String, nullable=True)  # screen 4
    gym_place = Column(JSONB, nullable=True)            # screen 5 (Google Places result)
    equipment_ids = Column(JSONB, default=list)         # screen 6 (list of equipment UUIDs)
    schedule_mode = Column(String, nullable=True)       # screen 7: 'days_per_week' | 'specific_days'
    days_per_week = Column(Integer, nullable=True)
    specific_days = Column(JSONB, default=list)         # ['mon','wed','fri']
    date_of_birth = Column(String, nullable=True)       # screen 8
    gender = Column(String, nullable=True)
    height_cm = Column(Float, nullable=True)
    weight_kg = Column(Float, nullable=True)
    attribution = Column(String, nullable=True)         # screen 9

    # Account/preference fields surfaced in the trainer's client summary.
    country = Column(String, nullable=True)
    state_province = Column(String, nullable=True)
    timezone = Column(String, nullable=True)
    calendar_lookahead_days = Column(Integer, default=7)
    units = Column(String, default="imperial")          # 'imperial' | 'metric'
    meal_workflow = Column(String, default="manual")
    trial_status = Column(String, default="active")

    user = relationship("User", back_populates="profile")


class Equipment(Base):
    __tablename__ = "equipment"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False, unique=True)
    category = Column(String, nullable=True)
    is_alternative = Column(Boolean, default=False, nullable=False)
    parent_equipment_id = Column(UUID(as_uuid=True), ForeignKey("equipment.id"), nullable=True)

    alternatives = relationship("Equipment", remote_side=[id])


class ExerciseCatalog(Base):
    """Master exercise library powering the trainer's drag-and-drop chooser."""
    __tablename__ = "exercise_catalog"

    id = Column(String, primary_key=True)  # ExerciseDB id, e.g. "edb_2Gp7xOe"
    name = Column(String, nullable=False, index=True)
    body_parts = Column(JSONB, default=list)
    target_muscles = Column(JSONB, default=list)
    secondary_muscles = Column(JSONB, default=list)
    equipments = Column(JSONB, default=list)
    difficulty = Column(String, nullable=True)
    exercise_types = Column(JSONB, default=list)
    image_urls = Column(JSONB, default=dict)
    gif_urls = Column(JSONB, default=dict)
    overview = Column(Text, nullable=True)
    instructions = Column(JSONB, default=list)
    related_exercise_ids = Column(JSONB, default=list)

    # Trainer-created exercises: media is generated in batches after creation.
    is_custom = Column(Boolean, default=False, nullable=False)
    created_by_trainer_id = Column(UUID(as_uuid=True), nullable=True)
    # 'none' (seeded rows) | 'pending' | 'generating' | 'ready' | 'failed'
    media_status = Column(String, default="none", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class TrainingProgram(Base):
    """One per client — the folder holding their training phases."""
    __tablename__ = "training_programs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    client_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), unique=True, nullable=False)
    name = Column(String, nullable=False)  # defaults to "<client name> Program"
    created_at = Column(DateTime(timezone=True), default=utcnow)

    phases = relationship(
        "ProgramPhase", back_populates="program",
        order_by="ProgramPhase.sequence_order", cascade="all, delete-orphan",
    )


class ProgramPhase(Base):
    """A 'file' inside the program folder, e.g. 'Week 1-4'."""
    __tablename__ = "program_phases"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    program_id = Column(UUID(as_uuid=True), ForeignKey("training_programs.id"), nullable=False)
    sequence_order = Column(Integer, nullable=False)
    name = Column(String, nullable=False)
    weeks = Column(Integer, nullable=False, default=4)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    program = relationship("TrainingProgram", back_populates="phases")


class ScheduledWorkout(Base):
    """A workout put on the client's calendar for a specific day."""
    __tablename__ = "scheduled_workouts"
    __table_args__ = (UniqueConstraint("workout_id", "scheduled_date"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    workout_id = Column(UUID(as_uuid=True), ForeignKey("workouts.id", ondelete="CASCADE"), nullable=False, index=True)
    client_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    scheduled_date = Column(Date, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Workout(Base):
    __tablename__ = "workouts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title = Column(String, nullable=False)
    created_by_trainer_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    assigned_to_client_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    # Plain UUID (no FK) so the startup migration stays a simple ADD COLUMN.
    phase_id = Column(UUID(as_uuid=True), nullable=True)
    # Soft delete: hides the workout from the trainer, while clients keep their
    # history (logged sets reference it and stay readable).
    deleted_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    exercises = relationship(
        "Exercise", back_populates="workout",
        order_by="Exercise.sequence_order", cascade="all, delete-orphan",
    )
    scheduled = relationship(
        "ScheduledWorkout", order_by="ScheduledWorkout.scheduled_date",
        cascade="all, delete-orphan",
    )


class Exercise(Base):
    __tablename__ = "exercises"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    workout_id = Column(UUID(as_uuid=True), ForeignKey("workouts.id"), nullable=False)
    sequence_order = Column(Integer, nullable=False)
    name = Column(String, nullable=False)
    equipment_id = Column(UUID(as_uuid=True), ForeignKey("equipment.id"), nullable=True)
    # Plain string (no FK) so the lightweight startup migration stays a simple
    # ADD COLUMN; rows survive catalog edits.
    catalog_exercise_id = Column(String, nullable=True)
    mode = Column(String, default="reps", nullable=False)  # 'reps' | 'time'
    target_time_seconds = Column(Integer, nullable=True)   # per-set duration when mode == 'time'
    rest_seconds = Column(Integer, nullable=True)          # rest between sets

    workout = relationship("Workout", back_populates="exercises")
    sets = relationship(
        "Set", back_populates="exercise",
        order_by="Set.set_number", cascade="all, delete-orphan",
    )


class Set(Base):
    __tablename__ = "sets"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    exercise_id = Column(UUID(as_uuid=True), ForeignKey("exercises.id"), nullable=False)
    set_number = Column(Integer, nullable=False)
    target_reps = Column(Integer, nullable=True)
    target_weight = Column(Float, nullable=True)
    target_time_seconds = Column(Integer, nullable=True)  # per-set duration when exercise mode == 'time'
    rest_seconds = Column(Integer, nullable=True)
    logged_reps = Column(Integer, nullable=True)
    logged_weight = Column(Float, nullable=True)

    exercise = relationship("Exercise", back_populates="sets")


class ExerciseSetLog(Base):
    """What a client actually lifted, recorded per exercise rather than against
    the trainer's prescription rows.

    Keyed by exercise identity (catalog id, else the lowercased name) so the
    log survives a trainer rebuilding the workout's exercises, and snapshots
    the names so it stays readable if the workout is deleted.
    """
    __tablename__ = "exercise_set_logs"
    __table_args__ = (UniqueConstraint("client_id", "workout_id", "exercise_key", "set_number"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    client_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    workout_id = Column(UUID(as_uuid=True), ForeignKey("workouts.id", ondelete="SET NULL"), nullable=True, index=True)
    workout_title = Column(String, nullable=True)   # snapshot
    exercise_key = Column(String, nullable=False, index=True)
    exercise_name = Column(String, nullable=False)  # snapshot
    set_number = Column(Integer, nullable=False)
    logged_reps = Column(Integer, nullable=True)
    logged_weight = Column(Float, nullable=True)
    logged_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Location(Base):
    __tablename__ = "locations"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    coordinates = Column(Geometry(geometry_type="POINT", srid=4326), nullable=True)
    is_live = Column(Boolean, default=False, nullable=False)  # Ghost Mode by default
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="location")


class WorkoutLog(Base):
    """One completed workout on one day — powers the Log tab (calendar,
    history, totals, streak)."""
    __tablename__ = "workout_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    workout_id = Column(UUID(as_uuid=True), ForeignKey("workouts.id", ondelete="SET NULL"), nullable=True)
    title = Column(String, nullable=False)  # snapshot; survives workout deletion
    completed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Friendship(Base):
    """Simple mutual friendship for the Go Live nearby-friends query."""
    __tablename__ = "friendships"
    __table_args__ = (UniqueConstraint("user_id", "friend_id"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    friend_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)
