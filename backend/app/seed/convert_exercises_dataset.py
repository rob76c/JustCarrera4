"""One-off converter: exercises-dataset -> our exercise_catalog.json format.

Source: https://github.com/hasaneyldrm/exercises-dataset (data is MIT licensed;
see EXERCISE_DATA_NOTICE.md). The dataset's images/GIFs are NOT imported — that
media belongs to Gym visual and is redistributed there under a separate
permission, so media fields are left empty for imported rows.

Usage:
    python convert_exercises_dataset.py <path-to-exercises.json>

Rewrites exercise_catalog.json in place: existing entries are kept untouched
(their ids are referenced by saved workouts) and dataset exercises are appended,
skipping any whose id or name already exists.
"""
import json
import sys
from pathlib import Path

CATALOG = Path(__file__).with_name("exercise_catalog.json")

VOWELS = "aeiou"


def _overview(rec: dict) -> str:
    name, equipment, target = rec["name"], rec["equipment"], rec["target"]
    article = "an" if equipment[:1].lower() in VOWELS else "a"
    text = f"The {name} is {article} {equipment} exercise that targets the {target}"
    secondary = [m for m in rec.get("secondary_muscles", []) if m != target]
    if secondary:
        text += f", with secondary emphasis on the {', '.join(secondary)}"
    return text + f". It is categorised under {rec['body_part']}."


def _convert(rec: dict) -> dict:
    target = rec["target"]
    # muscle_group is a synergist group; fold it in with the secondary muscles.
    secondary, seen = [], {target}
    for m in [*rec.get("secondary_muscles", []), rec.get("muscle_group")]:
        if m and m not in seen:
            seen.add(m)
            secondary.append(m)
    steps = rec.get("instruction_steps", {}).get("en", [])
    return {
        "exerciseId": f"edb_{rec['media_id']}",
        "name": rec["name"],
        # Media intentionally empty — see module docstring.
        "imageUrls": {},
        "bodyParts": [rec["body_part"]],
        "targetMuscles": [target],
        "secondaryMuscles": secondary,
        "equipments": [rec["equipment"]],
        "difficulty": None,  # not present in the source data
        "exerciseTypes": ["cardio"] if rec["body_part"] == "cardio" else ["strength"],
        "gifUrls": {},
        "overview": _overview(rec),
        "instructions": [f"Step:{i} {s}" for i, s in enumerate(steps, start=1)],
        "relatedExerciseIds": [],  # no relationships in the source data
    }


def main(source: str) -> None:
    existing = json.loads(CATALOG.read_text(encoding="utf-8"))
    known_ids = {e["exerciseId"] for e in existing}
    known_names = {e["name"].strip().lower() for e in existing}

    dataset = json.loads(Path(source).read_text(encoding="utf-8"))
    added = 0
    for rec in dataset:
        converted = _convert(rec)
        if converted["exerciseId"] in known_ids or converted["name"].strip().lower() in known_names:
            continue
        known_ids.add(converted["exerciseId"])
        known_names.add(converted["name"].strip().lower())
        existing.append(converted)
        added += 1

    CATALOG.write_text(json.dumps(existing, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"added {added} exercises, catalog now holds {len(existing)}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
