from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Base, SessionLocal, engine, init_postgis
from .routers import ai, auth, equipment, locations, logs, onboarding, users, vision, workouts, youtube
from .seed.equipment_seed import seed_equipment


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_postgis()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_equipment(db)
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
for r in (auth, users, onboarding, equipment, workouts, ai, vision, youtube, locations, logs):
    app.include_router(r.router, prefix=API_PREFIX)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.APP_NAME}
