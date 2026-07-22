import re

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..config import settings
from ..core.security import create_access_token, get_current_user, hash_password, verify_password
from ..database import get_db
from ..models import Location, User, utcnow

router = APIRouter(prefix="/auth", tags=["auth"])


class SignupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    username: str = Field(min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_.]+$")
    phone: str | None = None
    password: str = Field(min_length=8, max_length=128)
    role: str = Field(pattern="^(trainer|client)$")


class LoginRequest(BaseModel):
    identifier: str  # email, username, or phone
    password: str


class GoogleAuthRequest(BaseModel):
    id_token: str
    role: str | None = Field(default=None, pattern="^(trainer|client)$")


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    username: str
    role: str
    onboarding_complete: bool


def _user_out(user: User) -> UserOut:
    return UserOut(
        id=str(user.id), name=user.name, email=user.email,
        username=user.username, role=user.role,
        onboarding_complete=user.onboarding_complete,
    )


def _set_auth_cookie(response: Response, token: str):
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.COOKIE_SECURE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )


@router.post("/signup", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def signup(body: SignupRequest, response: Response, db: Session = Depends(get_db)):
    conflict = db.query(User).filter(
        or_(
            User.email == body.email.lower(),
            User.username == body.username.lower(),
            *( [User.phone == body.phone] if body.phone else [] ),
        )
    ).first()
    if conflict:
        raise HTTPException(status_code=409, detail="Email, username, or phone already in use")

    user = User(
        name=body.name.strip(),
        email=body.email.lower(),
        username=body.username.lower(),
        phone=body.phone,
        password_hash=hash_password(body.password),
        role=body.role,
    )
    user.last_login_at = utcnow()
    db.add(user)
    db.flush()
    db.add(Location(user_id=user.id, is_live=False))  # Ghost Mode by default
    db.commit()
    db.refresh(user)

    _set_auth_cookie(response, create_access_token(user.id, user.role))
    return _user_out(user)


@router.post("/login", response_model=UserOut)
def login(body: LoginRequest, response: Response, db: Session = Depends(get_db)):
    ident = body.identifier.strip().lower()
    is_phone = re.fullmatch(r"[+\d][\d\s\-()]{5,}", body.identifier.strip()) is not None
    user = db.query(User).filter(
        or_(User.email == ident, User.username == ident,
            *( [User.phone == body.identifier.strip()] if is_phone else [] )),
    ).first()
    if not user or not user.password_hash or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    user.last_login_at = utcnow()
    db.commit()
    _set_auth_cookie(response, create_access_token(user.id, user.role))
    return _user_out(user)


@router.post("/google", response_model=UserOut)
async def google_auth(body: GoogleAuthRequest, response: Response, db: Session = Depends(get_db)):
    """Verify a Google ID token server-side and sign the user in (or up)."""
    async with httpx.AsyncClient() as client:
        r = await client.get(
            "https://oauth2.googleapis.com/tokeninfo", params={"id_token": body.id_token}
        )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid Google token")
    info = r.json()
    if settings.GOOGLE_CLIENT_ID and info.get("aud") != settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=401, detail="Google token audience mismatch")

    user = db.query(User).filter(User.google_sub == info["sub"]).first()
    if not user:
        user = db.query(User).filter(User.email == info["email"].lower()).first()
        if user:
            user.google_sub = info["sub"]
        else:
            if not body.role:
                raise HTTPException(status_code=422, detail="role required for new Google accounts")
            base_username = re.sub(r"[^a-z0-9_.]", "", info["email"].split("@")[0].lower()) or "user"
            username = base_username
            n = 1
            while db.query(User).filter(User.username == username).first():
                n += 1
                username = f"{base_username}{n}"
            user = User(
                name=info.get("name", info["email"]),
                email=info["email"].lower(),
                username=username,
                google_sub=info["sub"],
                role=body.role,
            )
            db.add(user)
            db.flush()
            db.add(Location(user_id=user.id, is_live=False))
        db.commit()
        db.refresh(user)

    user.last_login_at = utcnow()
    db.commit()
    _set_auth_cookie(response, create_access_token(user.id, user.role))
    return _user_out(user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return _user_out(user)


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(settings.COOKIE_NAME, path="/")
    return {"ok": True}
