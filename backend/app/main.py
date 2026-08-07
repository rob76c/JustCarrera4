from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, SessionLocal, apply_schema_upgrades, engine, init_postgis
from .routers import activity, ai, auth, equipment, exercises, locations, logs, onboarding, programs, users, vision, workouts, youtube
from .seed.equipment_seed import seed_equipment
from .seed.exercise_catalog_seed import seed_exercise_catalog


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_postgis()
    Base.metadata.create_all(bind=engine)
    apply_schema_upgrades()
    db = SessionLocal()
    try:
        seed_equipment(db)
        seed_exercise_catalog(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="JustCarrera API",
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/api/docs" if settings.DEBUG else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_PREFIX = "/api"
for r in (auth, users, onboarding, equipment, exercises, workouts, programs, activity, ai, vision, youtube, locations, logs):
    app.include_router(r.router, prefix=API_PREFIX)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.APP_NAME}
