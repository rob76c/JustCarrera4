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
    ]
    with engine.connect() as conn:
        for stmt in statements:
            conn.execute(text(stmt))
        conn.commit()
