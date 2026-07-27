from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # --- Core ---
    APP_NAME: str = "JustCarrera"
    ENV: str = "development"
    DEBUG: bool = True

    # --- Database ---
    DATABASE_URL: str = "postgresql://justcarrera:justcarrera@db:5432/justcarrera"

    # --- Redis (rate limiting / cache) ---
    REDIS_URL: str = "redis://redis:6379/0"

    # --- Auth / JWT ---
    JWT_SECRET: str = "change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    COOKIE_NAME: str = "jc_access_token"
    COOKIE_SECURE: bool = False  # True in production (HTTPS)

    # --- Google OAuth ---
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""

    # --- Third-party APIs (server-side only, never exposed to frontend) ---
    ANTHROPIC_API_KEY: str = ""
    GOOGLE_MAPS_API_KEY: str = ""
    YOUTUBE_API_KEY: str = ""

    # --- Gemini (media for trainer-created exercises) ---
    GEMINI_API_KEY: str = ""
    GEMINI_IMAGE_MODEL: str = "gemini-2.5-flash-image"
    # Media generation kicks off once this many exercises are waiting, and
    # runs that many at a time.
    EXERCISE_MEDIA_BATCH_SIZE: int = 10
    EXERCISE_GIF_FRAMES: int = 3

    # --- AWS S3 (generated media lives here so it survives redeploys) ---
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_REGION: str = "us-east-1"
    S3_BUCKET: str = ""
    S3_KEY_PREFIX: str = "exercise-media"
    S3_PUBLIC_BASE_URL: str = ""  # optional CDN/custom domain in front of the bucket

    # --- Rate limits (token bucket) ---
    AI_GENERATION_DAILY_LIMIT: int = 5
    VISION_SCAN_DAILY_LIMIT: int = 5

    # --- CORS ---
    FRONTEND_ORIGIN: str = "http://localhost:5173"

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
