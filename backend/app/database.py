from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base

from .config import settings

engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_postgis():
    """Ensure the PostGIS extension exists before creating geometry tables."""
    with engine.connect() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS postgis"))
        conn.commit()


def apply_schema_upgrades():
    """create_all only creates missing tables — patch new columns onto
    tables that may already exist from an earlier scaffold."""
    statements = [
        "ALTER TABLE exercises ADD COLUMN IF NOT EXISTS catalog_exercise_id VARCHAR",
        "ALTER TABLE exercises ADD COLUMN IF NOT EXISTS mode VARCHAR NOT NULL DEFAULT 'reps'",
        "ALTER TABLE exercises ADD COLUMN IF NOT EXISTS target_time_seconds INTEGER",
        "ALTER TABLE exercises ADD COLUMN IF NOT EXISTS rest_seconds INTEGER",
        "ALTER TABLE sets ADD COLUMN IF NOT EXISTS target_time_seconds INTEGER",
        "ALTER TABLE sets ADD COLUMN IF NOT EXISTS rest_seconds INTEGER",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ",
        "ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS country VARCHAR",
        "ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS state_province VARCHAR",
        "ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS timezone VARCHAR",
        "ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS calendar_lookahead_days INTEGER DEFAULT 7",
        "ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS units VARCHAR DEFAULT 'imperial'",
        "ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS meal_workflow VARCHAR DEFAULT 'manual'",
        "ALTER TABLE client_profiles ADD COLUMN IF NOT EXISTS trial_status VARCHAR DEFAULT 'active'",
        "ALTER TABLE workouts ADD COLUMN IF NOT EXISTS phase_id UUID",
        "ALTER TABLE exercise_catalog ADD COLUMN IF NOT EXISTS is_custom BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE exercise_catalog ADD COLUMN IF NOT EXISTS created_by_trainer_id UUID",
        "ALTER TABLE exercise_catalog ADD COLUMN IF NOT EXISTS media_status VARCHAR NOT NULL DEFAULT 'none'",
        "ALTER TABLE exercise_catalog ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()",
        "ALTER TABLE workouts ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ",
    ]
    with engine.connect() as conn:
        for stmt in statements:
            conn.execute(text(stmt))
        # Move any sets logged under the old scheme into exercise_set_logs.
        # Runs once — skipped as soon as that table holds anything.
        conn.execute(text("""
            INSERT INTO exercise_set_logs (
                id, client_id, workout_id, workout_title,
                exercise_key, exercise_name, set_number,
                logged_reps, logged_weight, logged_at
            )
            SELECT gen_random_uuid(), w.assigned_to_client_id, w.id, w.title,
                   COALESCE(e.catalog_exercise_id, lower(btrim(e.name))), e.name, s.set_number,
                   s.logged_reps, s.logged_weight, NOW()
            FROM sets s
            JOIN exercises e ON e.id = s.exercise_id
            JOIN workouts w ON w.id = e.workout_id
            WHERE (s.logged_reps IS NOT NULL OR s.logged_weight IS NOT NULL)
              AND w.assigned_to_client_id IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM exercise_set_logs)
            ON CONFLICT DO NOTHING
        """))
        conn.commit()
