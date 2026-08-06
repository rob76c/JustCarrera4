"""Fill in the media URLs for catalog entries imported from exercises-dataset.

The dataset's thumbnails and GIFs are served as static files by the frontend
(frontend/public/exercise-media), so the catalog stores app-relative paths.
Entries are matched on media id, which is the part of exerciseId after "edb_".

Only one resolution exists (180x180), so every size key points at the same
file — the format keeps all four keys for consistency with the other entries.

Usage:
    python attach_exercise_media.py <path-to-exercises-dataset-root>
"""
import json
import sys
from pathlib import Path

CATALOG = Path(__file__).with_name("exercise_catalog.json")
URL_PREFIX = "/exercise-media"
SIZES = ("360p", "480p", "720p", "1080p")


def main(root: str) -> None:
    dataset_root = Path(root)
    dataset = json.loads((dataset_root / "data" / "exercises.json").read_text(encoding="utf-8"))
    # media id -> (image path, gif path), keeping only files that exist on disk
    media = {}
    for rec in dataset:
        image = dataset_root / rec["image"]
        gif = dataset_root / rec["gif_url"]
        media[rec["media_id"]] = (
            rec["image"] if image.is_file() else None,
            rec["gif_url"] if gif.is_file() else None,
        )

    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    filled = missing = 0
    for entry in catalog:
        if entry.get("imageUrls") or entry.get("gifUrls"):
            continue  # already has media (the original starter entries)
        image, gif = media.get(entry["exerciseId"].removeprefix("edb_"), (None, None))
        if not image and not gif:
            missing += 1
            continue
        if image:
            entry["imageUrls"] = {s: f"{URL_PREFIX}/{image}" for s in SIZES}
        if gif:
            entry["gifUrls"] = {s: f"{URL_PREFIX}/{gif}" for s in SIZES}
        filled += 1

    CATALOG.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"filled media for {filled} exercises, {missing} still without media")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
