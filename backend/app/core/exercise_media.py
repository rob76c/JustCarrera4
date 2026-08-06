"""Media generation for trainer-created exercises.

Exercises created by trainers land in the catalog with media_status='pending'.
Once EXERCISE_MEDIA_BATCH_SIZE of them are waiting, they are processed in
batches of that size: Gemini generates artwork in the style of the bundled
reference media, the result is uploaded to S3, and the public URL is written
back to image_urls.

Only the still image is generated for now; gif_urls is left empty.
"""
import logging
from io import BytesIO
from pathlib import Path

from sqlalchemy.orm import Session

from ..config import settings
from ..models import ExerciseCatalog

log = logging.getLogger(__name__)

REFERENCE_DIR = Path(__file__).resolve().parent.parent / "media_reference"
REFERENCE_IMAGE = REFERENCE_DIR / "style-reference.jpg"
REFERENCE_GIF = REFERENCE_DIR / "style-reference.gif"

# The prompt the trainer's exercise name is dropped into.
PROMPT = "Find me an image of `{name}` that is like this style attached"

EXTENSIONS = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


class MediaGenerationError(RuntimeError):
    pass


def is_configured() -> bool:
    return bool(settings.GEMINI_API_KEY and settings.S3_BUCKET)


def _reference_parts():
    """The style reference to attach. Gemini takes still images only, so the
    reference GIF is attached as its first frame."""
    from google.genai import types
    from PIL import Image

    parts = [types.Part.from_bytes(data=REFERENCE_IMAGE.read_bytes(), mime_type="image/jpeg")]
    with Image.open(REFERENCE_GIF) as gif:
        gif.seek(0)
        buf = BytesIO()
        gif.convert("RGB").save(buf, format="PNG")
    parts.append(types.Part.from_bytes(data=buf.getvalue(), mime_type="image/png"))
    return parts


def _generate_image(client, prompt: str, reference) -> tuple[bytes, str]:
    """Returns the generated image bytes and their mime type."""
    resp = client.models.generate_content(
        model=settings.GEMINI_IMAGE_MODEL,
        contents=[prompt, *reference],
    )
    for candidate in resp.candidates or []:
        for part in candidate.content.parts or []:
            data = getattr(part, "inline_data", None)
            if data and data.data:
                return data.data, (data.mime_type or "image/png")
    raise MediaGenerationError("Gemini returned no image data")


def _upload(key: str, data: bytes, content_type: str) -> str:
    import boto3

    s3 = boto3.client(
        "s3",
        region_name=settings.AWS_REGION,
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID or None,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY or None,
    )
    full_key = f"{settings.S3_KEY_PREFIX.strip('/')}/{key}" if settings.S3_KEY_PREFIX else key
    s3.put_object(Bucket=settings.S3_BUCKET, Key=full_key, Body=data, ContentType=content_type)
    if settings.S3_PUBLIC_BASE_URL:
        return f"{settings.S3_PUBLIC_BASE_URL.rstrip('/')}/{full_key}"
    return f"https://{settings.S3_BUCKET}.s3.{settings.AWS_REGION}.amazonaws.com/{full_key}"


def _sizes(url: str) -> dict:
    """One rendition exists; the catalog format keeps all four size keys."""
    return {size: url for size in ("360p", "480p", "720p", "1080p")}


def generate_for_exercise(client, exercise: ExerciseCatalog) -> None:
    """Generate the still image. GIFs are left for a later pass."""
    raw, mime = _generate_image(client, PROMPT.format(name=exercise.name), _reference_parts())
    url = _upload(f"{exercise.id}.{EXTENSIONS.get(mime, 'png')}", raw, mime)

    exercise.image_urls = _sizes(url)
    exercise.media_status = "ready"


def pending_count(db: Session) -> int:
    return db.query(ExerciseCatalog).filter(ExerciseCatalog.media_status == "pending").count()


def generate_pending_media(db: Session, force: bool = False) -> dict:
    """Process pending exercises in batches. Without `force` this waits until a
    full batch has accumulated, which is what exercise creation triggers."""
    if not is_configured():
        log.warning("exercise media generation skipped: GEMINI_API_KEY / S3_BUCKET not configured")
        return {"processed": 0, "failed": 0, "skipped": "not_configured"}

    from google import genai

    batch_size = max(1, settings.EXERCISE_MEDIA_BATCH_SIZE)
    client = genai.Client(api_key=settings.GEMINI_API_KEY)
    processed = failed = 0

    while True:
        batch = (
            db.query(ExerciseCatalog)
            .filter(ExerciseCatalog.media_status == "pending")
            .order_by(ExerciseCatalog.created_at)
            .limit(batch_size)
            .all()
        )
        if not batch or (len(batch) < batch_size and not force):
            break

        for exercise in batch:
            exercise.media_status = "generating"
        db.commit()

        for exercise in batch:
            try:
                generate_for_exercise(client, exercise)
                processed += 1
            except Exception as exc:  # keep going; one bad exercise shouldn't stall the batch
                log.exception("media generation failed for %s: %s", exercise.id, exc)
                exercise.media_status = "failed"
                failed += 1
        db.commit()

        if force and len(batch) < batch_size:
            break

    return {"processed": processed, "failed": failed}


def run_pending_media_job(force: bool = False) -> None:
    """Entry point for background execution — owns its own DB session."""
    from ..database import SessionLocal

    db = SessionLocal()
    try:
        generate_pending_media(db, force=force)
    finally:
        db.close()
