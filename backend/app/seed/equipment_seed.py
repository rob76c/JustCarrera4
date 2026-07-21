"""Seed the equipment table from the JustCarrera master equipment list.

ALTERNATIVES maps a parent machine -> free-weight/bodyweight fallbacks used by
the Crowded Gym Fallback logic (is_alternative=True, parent_equipment_id set).
"""
from sqlalchemy.orm import Session

from ..models import Equipment

EQUIPMENT = {
    "Weights": [
        "Dumbbells (Fixed or Adjustable)",
        "Kettlebells",
        "Medicine Ball",
    ],
    "Bars & Plates": [
        "Barbell (Standard 45lb/20kg Olympic Bar)",
        "EZ-Curl Bar (Fixed or Plate-Loaded)",
        "Trap Bar / Hex Bar",
        "Weight Plates (Iron or Bumper Plates)",
    ],
    "Benches and Racks": [
        "Flat Bench",
        "Preacher Curl Bench",
        "Assisted Pull-Up / Dip Machine",
        "Squat Rack",
        "Incline Bench",
        "Decline Bench",
        "Vertical Bench (Vertical Knee Raise)",
        "Reverse Hyper Bench",
        "Back Extension Bench",
        "Glute Ham Raise Bench",
        "Dip Bar",
    ],
    "Cable Machines": [
        "Crossover Cable",
        "Lat Pulldown Cable",
        "Hi-Lo Pulley Cable",
        "Row Cable",
        "Rope Cable",
        "Seated Row Machine",
    ],
    "Resistance Bands": [
        "Handle Bands",
        "Mini Loop Bands",
        "Loop Bands",
    ],
    "Exercise Balls and More": [
        "Bosu Balance Trainer",
        "Stability (Swiss) Ball",
        "Foam Roller",
        "Parallette Bars",
        "Ab Wheel",
        "Tire",
        "Box",
        "Sled",
        "Cone",
        "Platforms",
        "Yoga / Exercise Mat",
    ],
    "Plated Machines": [
        "Leg Press",
        "Hack Squat Machine",
        "Smith Machine",
        "Hammerstrength Leverage Machines (All Forms)",
        "Leverage Row / T-Bar",
        "Belt Squat Machine",
        "Glute Drive / Hip Thrust Machine",
        "Seated Calf Raise Machine",
    ],
    "Weight Machines": [
        "Ab Crunch Machine",
        "Preacher Curl Machine",
        "Bicep Curl Machine",
        "Bench Press Machine",
        "Leg Press Machine",
        "Fly Machine",
        "Leg Extension Machine",
        "Pendulum Squat Machine",
        "Tricep Dip Machine",
        "Abductor Machine",
        "Adductor Machine",
        "Assisted Weight Machine",
        "Squat Machine",
        "Glute Kickback Machine",
        "Freemotion Machine",
        "Row Machine",
        "Tricep Extension Machine",
        "Shoulder Press Machine",
        "Leg Curl Machine",
        "Shoulder Shrug Machine",
        "Back Extension Machine",
    ],
    "Rope and Suspension": [
        "TRX",
        "Battle Ropes",
        "Rings",
        "Rope",
    ],
}

# parent machine -> alternatives when the machine is occupied
ALTERNATIVES = {
    "Bench Press Machine": ["Barbell (Standard 45lb/20kg Olympic Bar)", "Dumbbells (Fixed or Adjustable)"],
    "Leg Press Machine": ["Leg Press", "Hack Squat Machine"],
    "Lat Pulldown Cable": ["Assisted Pull-Up / Dip Machine", "Loop Bands"],
    "Seated Row Machine": ["Row Cable", "Leverage Row / T-Bar"],
    "Shoulder Press Machine": ["Dumbbells (Fixed or Adjustable)", "Barbell (Standard 45lb/20kg Olympic Bar)"],
    "Bicep Curl Machine": ["EZ-Curl Bar (Fixed or Plate-Loaded)", "Dumbbells (Fixed or Adjustable)"],
    "Tricep Extension Machine": ["Rope Cable", "Dumbbells (Fixed or Adjustable)"],
    "Leg Extension Machine": ["Loop Bands"],
    "Leg Curl Machine": ["Stability (Swiss) Ball", "Loop Bands"],
    "Fly Machine": ["Crossover Cable", "Dumbbells (Fixed or Adjustable)"],
    "Squat Machine": ["Squat Rack", "Smith Machine"],
    "Hack Squat Machine": ["Barbell (Standard 45lb/20kg Olympic Bar)", "Smith Machine"],
    "Smith Machine": ["Squat Rack", "Dumbbells (Fixed or Adjustable)"],
}


def seed_equipment(db: Session):
    existing = {e.name: e for e in db.query(Equipment).all()}

    for category, names in EQUIPMENT.items():
        for name in names:
            if name not in existing:
                item = Equipment(name=name, category=category)
                db.add(item)
                existing[name] = item
    db.flush()

    # Wire up crowded-gym alternatives. An equipment row that serves as an
    # alternative gets a mirrored "alt" row so the same gear can be both a
    # primary selection and a fallback in another cluster.
    for parent_name, alt_names in ALTERNATIVES.items():
        parent = existing.get(parent_name)
        if not parent:
            continue
        for alt_name in alt_names:
            source = existing.get(alt_name)
            if not source:
                continue
            alias_name = f"{alt_name} [alt for {parent_name}]"
            if alias_name not in existing:
                alias = Equipment(
                    name=alias_name,
                    category=source.category,
                    is_alternative=True,
                    parent_equipment_id=parent.id,
                )
                db.add(alias)
                existing[alias_name] = alias

    db.commit()
    return len(existing)
