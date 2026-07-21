"""Location Engine — Go Live vs Ghost Mode, PostGIS nearby-friends queries."""
from fastapi import APIRouter, Depends
from geoalchemy2 import Geography
from pydantic import BaseModel, Field
from sqlalchemy import cast, func, or_
from sqlalchemy.orm import Session

from ..core.security import get_current_user
from ..database import get_db
from ..models import Friendship, Location, User

router = APIRouter(prefix="/locations", tags=["locations"])


class PingRequest(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


def _get_location(db: Session, user: User) -> Location:
    loc = db.query(Location).filter(Location.user_id == user.id).first()
    if not loc:
        loc = Location(user_id=user.id, is_live=False)
        db.add(loc)
        db.flush()
    return loc


@router.get("/me")
def my_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    loc = _get_location(db, user)
    db.commit()
    return {"is_live": loc.is_live}


@router.post("/go-live")
def go_live(body: PingRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    loc = _get_location(db, user)
    loc.is_live = True
    loc.coordinates = func.ST_SetSRID(func.ST_MakePoint(body.lng, body.lat), 4326)
    db.commit()
    return {"ok": True, "is_live": True}


@router.post("/ping")
def ping(body: PingRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Interval coordinate updates while live."""
    loc = _get_location(db, user)
    if not loc.is_live:
        return {"ok": False, "is_live": False}
    loc.coordinates = func.ST_SetSRID(func.ST_MakePoint(body.lng, body.lat), 4326)
    db.commit()
    return {"ok": True, "is_live": True}


@router.post("/ghost")
def ghost_mode(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    loc = _get_location(db, user)
    loc.is_live = False
    loc.coordinates = None  # privacy: drop last known position when ghosting
    db.commit()
    return {"ok": True, "is_live": False}


@router.get("/nearby-friends")
def nearby_friends(
    radius_m: int = 500,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Live friends within radius, via ST_DWithin on geography casts (meters)."""
    me = _get_location(db, user)
    if not me.is_live or me.coordinates is None:
        return {"friends": [], "note": "Go live to see nearby friends"}

    friend_ids = db.query(Friendship.friend_id).filter(Friendship.user_id == user.id)
    reverse_ids = db.query(Friendship.user_id).filter(Friendship.friend_id == user.id)

    # Reference my point via subquery so no WKBElement is bound as a parameter.
    my_point = (
        db.query(Location.coordinates)
        .filter(Location.user_id == user.id)
        .scalar_subquery()
    )
    theirs_geo = cast(Location.coordinates, Geography)
    mine_geo = cast(my_point, Geography)

    rows = (
        db.query(
            User.id, User.name, User.username,
            func.ST_Distance(theirs_geo, mine_geo).label("distance_m"),
        )
        .join(Location, Location.user_id == User.id)
        .filter(
            or_(User.id.in_(friend_ids), User.id.in_(reverse_ids)),
            Location.is_live.is_(True),
            Location.coordinates.isnot(None),
            func.ST_DWithin(theirs_geo, mine_geo, radius_m),
        )
        .all()
    )
    return {
        "friends": [
            {"id": str(r.id), "name": r.name, "username": r.username,
             "distance_m": round(r.distance_m)}
            for r in rows
        ]
    }
