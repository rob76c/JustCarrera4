from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..core.security import get_current_user
from ..database import get_db
from ..models import Equipment, User

router = APIRouter(prefix="/equipment", tags=["equipment"])


@router.get("")
def list_equipment(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    items = db.query(Equipment).order_by(Equipment.category, Equipment.name).all()
    return [
        {
            "id": str(e.id),
            "name": e.name,
            "category": e.category,
            "is_alternative": e.is_alternative,
            "parent_equipment_id": str(e.parent_equipment_id) if e.parent_equipment_id else None,
        }
        for e in items
    ]


@router.get("/{equipment_id}/alternatives")
def get_alternatives(equipment_id: str, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    """Crowded-gym fallback: alternatives mapped to this machine's tracking cluster."""
    alts = (
        db.query(Equipment)
        .filter(Equipment.parent_equipment_id == equipment_id, Equipment.is_alternative.is_(True))
        .all()
    )
    return [{"id": str(a.id), "name": a.name, "category": a.category} for a in alts]
