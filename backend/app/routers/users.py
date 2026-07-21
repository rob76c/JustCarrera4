from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..core.security import get_current_user, require_trainer
from ..database import get_db
from ..models import Friendship, User

router = APIRouter(prefix="/users", tags=["users"])


class FriendRequest(BaseModel):
    username: str


@router.get("/clients")
def list_clients(_: User = Depends(require_trainer), db: Session = Depends(get_db)):
    """Clients available for workout assignment."""
    clients = db.query(User).filter(User.role == "client").order_by(User.name).all()
    return [{"id": str(c.id), "name": c.name, "username": c.username} for c in clients]


@router.get("/friends")
def list_friends(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    links = db.query(Friendship).filter(
        or_(Friendship.user_id == user.id, Friendship.friend_id == user.id)
    ).all()
    ids = {l.friend_id if l.user_id == user.id else l.user_id for l in links}
    friends = db.query(User).filter(User.id.in_(ids)).all() if ids else []
    return [{"id": str(f.id), "name": f.name, "username": f.username} for f in friends]


@router.post("/friends", status_code=201)
def add_friend(body: FriendRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    friend = db.query(User).filter(User.username == body.username.lower()).first()
    if not friend:
        raise HTTPException(status_code=404, detail="User not found")
    if friend.id == user.id:
        raise HTTPException(status_code=422, detail="Cannot friend yourself")
    exists = db.query(Friendship).filter(
        or_(
            (Friendship.user_id == user.id) & (Friendship.friend_id == friend.id),
            (Friendship.user_id == friend.id) & (Friendship.friend_id == user.id),
        )
    ).first()
    if exists:
        raise HTTPException(status_code=409, detail="Already friends")
    db.add(Friendship(user_id=user.id, friend_id=friend.id))
    db.commit()
    return {"ok": True, "friend": {"id": str(friend.id), "name": friend.name, "username": friend.username}}
