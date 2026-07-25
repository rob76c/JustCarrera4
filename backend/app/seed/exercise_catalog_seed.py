"""Seed the exercise_catalog table from the bundled ExerciseDB-style JSON.

This is the starter library shown in the trainer's drag-and-drop exercise
chooser. New exercises can be appended to exercise_catalog.json (or inserted
directly) without touching existing rows — seeding only adds missing ids.
"""
import json
from pathlib import Path

from sqlalchemy.orm import Session

from ..models import ExerciseCatalog

DATA_FILE = Path(__file__).with_name("exercise_catalog.json")


def seed_exercise_catalog(db: Session):
    existing = {row.id: row for row in db.query(ExerciseCatalog).all()}
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))

    for ex in data:
        if ex["exerciseId"] in existing:
            # Rows seeded before the media was available get it backfilled.
            row = existing[ex["exerciseId"]]
            if not row.image_urls and ex.get("imageUrls"):
                row.image_urls = ex["imageUrls"]
            if not row.gif_urls and ex.get("gifUrls"):
                row.gif_urls = ex["gifUrls"]
            continue
        db.add(ExerciseCatalog(
            id=ex["exerciseId"],
            name=ex["name"],
            body_parts=ex.get("bodyParts", []),
            target_muscles=ex.get("targetMuscles", []),
            secondary_muscles=ex.get("secondaryMuscles", []),
            equipments=ex.get("equipments", []),
            difficulty=ex.get("difficulty"),
            exercise_types=ex.get("exerciseTypes", []),
            image_urls=ex.get("imageUrls", {}),
            gif_urls=ex.get("gifUrls", {}),
            overview=ex.get("overview"),
            instructions=ex.get("instructions", []),
            related_exercise_ids=ex.get("relatedExerciseIds", []),
        ))
    db.commit()
