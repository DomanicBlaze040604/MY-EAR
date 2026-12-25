import redis
import qrcode
import hashlib
import json
import os
import secrets
import time
from contextlib import asynccontextmanager
from io import BytesIO
from pathlib import Path
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from qrcode.image.svg import SvgPathImage
from sqlalchemy import (
    Column,
    ForeignKey,
    Integer,
    String,
    create_engine,
    func,
    select,
    update,
)
from sqlalchemy.orm import Session, declarative_base

env = os.environ
demo = env.get("DEMO") == "1"
if demo:
    from fakeredis import FakeRedis

    cache = FakeRedis(decode_responses=True)
    engine = create_engine(
        env.get("DEMO_DB", "sqlite:///demo.db"),
        connect_args={"check_same_thread": False},
    )
else:
    cache = redis.from_url(env["REDIS_URL"], decode_responses=True)
    engine = create_engine(env["DATABASE_URL"], pool_pre_ping=True)
Base = declarative_base()
passwords = PasswordHasher()
dummy = passwords.hash(secrets.token_hex())


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)
    role = Column(String, default="member")


class Slot(Base):
    __tablename__ = "slots"
    id = Column(Integer, primary_key=True)
    owner = Column(ForeignKey("users.id"))
    provider = Column(String)
    service = Column(String)
    start = Column(Integer)
    patient = Column(ForeignKey("users.id"), nullable=True)


class Post(Base):
    __tablename__ = "posts"
    id = Column(Integer, primary_key=True)
    owner = Column(ForeignKey("users.id"))
    kind = Column(String)
    text = Column(String)
    created = Column(Integer)


def now():
    return int(time.time())


@asynccontextmanager
async def lifespan(app):
    cache.ping()
    Base.metadata.create_all(engine)
    email, pw = env.get("ADMIN_EMAIL"), env.get("ADMIN_PASSWORD")
    if demo:
        email, pw = "clinic@example.org", "TryMYEAR2026!"
    if email and pw:
        if len(pw) < 12:
            raise ValueError("Use at least 12 characters")
        with Session(engine) as db:
            admin = db.scalar(select(User).filter_by(email=email.lower()))
            if not admin:
                admin = User(
                    email=email.lower(), password=passwords.hash(pw), role="admin"
                )
                db.add(admin)
                db.flush()
            elif admin.role != "admin":
                raise ValueError("Admin email already registered")
            if demo and not db.scalar(select(Slot.id).where(Slot.start > now())):
                for i, kind in enumerate(
                    ["Audiology", "ISL interpreter", "Audiology + ISL"]
                ):
                    db.add(
                        Slot(
                            owner=admin.id,
                            provider="Demo • Nila Clinic",
                            service=kind,
                            start=(now() // 3600 + 2 + i) * 3600,
                        )
                    )
            if demo and not db.scalar(select(Post.id)):
                db.add(
                    Post(
                        owner=admin.id,
                        kind="Community",
                        text="Demo tip • Ask the speaker to face the light and share the room QR code before starting captions.",
                        created=now(),
                    )
                )
            db.commit()
    yield


app = FastAPI(title="MY-EAR", lifespan=lifespan)


@app.middleware("http")
async def privacy(request, call_next):
    response = await call_next(request)
    response.headers.update(
        {
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
        }
    )
    return response


def session():
    with Session(engine) as db:
        yield db


def limit(request, group, maximum):
    bucket = f"rate:{group}:{request.client.host}:{now() // 60}"
    count, _ = cache.pipeline().incr(bucket).expire(bucket, 65).execute()
    if count > maximum:
        raise HTTPException(429, "Please try again in a minute")


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)


def token_key(token):
    return "auth:" + hashlib.sha256(token.encode()).hexdigest()


@app.post("/api/auth/{action}")
def auth(
    action: Literal["register", "login"],
    body: Credentials,
    request: Request,
    db: Session = Depends(session),
):
    from sqlalchemy.exc import IntegrityError

    limit(request, "auth", 12)
    email = body.email.lower()
    user = db.scalar(select(User).filter_by(email=email))
    if action == "register":
        user = User(email=email, password=passwords.hash(body.password))
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            raise HTTPException(409, "Email already registered")
    else:
        try:
            passwords.verify(user.password if user else dummy, body.password)
        except VerifyMismatchError:
            raise HTTPException(401, "Invalid credentials")
        if not user:
            raise HTTPException(401, "Invalid credentials")
    token = secrets.token_urlsafe(32)
    cache.setex(token_key(token), 86400, user.id)
    return {"token": token}


def current(authorization: str = Header(""), db: Session = Depends(session)):
    uid = cache.get(token_key(authorization.removeprefix("Bearer ")))
    user = db.get(User, int(uid)) if uid else None
    if not user:
        raise HTTPException(401, "Sign in again")
    return user


@app.post("/api/logout")
def logout(authorization: str = Header("")):
    cache.delete(token_key(authorization.removeprefix("Bearer ")))
    return {}


def staff(user):
    return user.role in ("admin", "staff")


@app.get("/api/me")
def profile(user: User = Depends(current)):
    return dict(
        email=user.email,
        admin=user.role == "admin",
        staff=staff(user),
    )


@app.get("/api/config")
def config():
    return {"demo": demo}


@app.get("/api/metrics")
def metrics(user: User = Depends(current), db: Session = Depends(session)):
    if user.role != "admin":
        raise HTTPException(403)
    return dict(
        accounts=db.scalar(select(func.count(User.id))),
        bookings=db.scalar(select(func.count(Slot.patient))),
    )


class Opening(Input):
    provider: str = Field(min_length=2, max_length=80)
    service: Literal["Audiology", "ISL interpreter", "Audiology + ISL"]
    start: int


@app.post("/api/slots")
def publish(
    body: Opening, user: User = Depends(current), db: Session = Depends(session)
):
    if not staff(user):
        raise HTTPException(403)
    if not now() < body.start < now() + 31536000:
        raise HTTPException(422, "Choose a future time within one year")
    slot = Slot(owner=user.id, **body.model_dump())
    db.add(slot)
    db.commit()
    return {"id": slot.id}


@app.get("/api/slots")
def schedule(user: User = Depends(current), db: Session = Depends(session)):
    rows = db.execute(
        select(Slot, User.email)
        .outerjoin(User, Slot.patient == User.id)
        .where(
            Slot.start > now(),
            (Slot.patient.is_(None))
            | (Slot.patient == user.id)
            | (Slot.owner == user.id),
        )
        .order_by(Slot.start)
    )
    return [
        dict(
            id=s.id,
            start=s.start,
            provider=s.provider,
            service=s.service,
            mine=s.patient == user.id,
            owner=s.owner == user.id,
            contact=email if s.owner == user.id else None,
        )
        for s, email in rows
    ]


@app.post("/api/slots/{sid}/{action}")
def reserve(
    sid: int,
    action: Literal["book", "cancel"],
    user: User = Depends(current),
    db: Session = Depends(session),
):
    booking = action == "book"
    result = db.execute(
        update(Slot)
        .where(
            Slot.id == sid,
            Slot.start > now(),
            Slot.owner != user.id,
            Slot.patient == (None if booking else user.id),
        )
        .values(patient=user.id if booking else None)
    )
    if not result.rowcount:
        raise HTTPException(409, "Unavailable. Refresh schedule.")
    db.commit()
    return {}


# The random room key is a bearer capability. Keep it out of request URLs.
class Room(Input):
    room: str = Field(pattern=r"^[A-Za-z0-9_-]{32}$")


class Caption(Room):
    speaker: str = Field(min_length=1, max_length=32)
    text: str = Field(min_length=1, max_length=500)


@app.post("/api/rooms")
def create_room(request: Request):
    limit(request, "rooms", 15)
    room = secrets.token_urlsafe(24)
    owner = secrets.token_urlsafe(24)
    cache.setex("room:" + room, 3600, owner)
    return dict(room=room, owner=owner)


def active(body):
    owner = cache.get("room:" + body.room)
    if not owner:
        raise HTTPException(410, "Room ended or expired")
    return owner


@app.post("/api/read")
def read(body: Room):
    active(body)
    return [json.loads(line) for line in cache.lrange("lines:" + body.room, 0, -1)]


@app.post("/api/say")
def say(body: Caption, request: Request):
    limit(request, "say", 120)
    name = "room:" + body.room
    lines = "lines:" + body.room
    try:
        with cache.pipeline() as pipe:
            pipe.watch(name)
            ttl = pipe.pttl(name)
            if ttl <= 0:
                raise HTTPException(410, "Room ended or expired")
            line = json.dumps(dict(speaker=body.speaker, text=body.text, time=now()))
            pipe.multi()
            pipe.rpush(lines, line).ltrim(lines, -200, -1).pexpire(lines, ttl).execute()
    except redis.WatchError:
        raise HTTPException(410, "Room ended")
    return {}


@app.post("/api/end")
def end(body: Room, x_owner: str = Header("")):
    if not secrets.compare_digest(active(body), x_owner):
        raise HTTPException(403)
    cache.delete("room:" + body.room, "lines:" + body.room)
    return {}


@app.post("/api/qr")
def qr(body: Room, request: Request):
    limit(request, "qr", 30)
    active(body)
    output = BytesIO()
    qrcode.make(
        env.get("PUBLIC_URL", str(request.base_url)) + "#room=" + body.room,
        image_factory=SvgPathImage,
    ).save(output)
    return Response(output.getvalue(), media_type="image/svg+xml")


class Message(Input):
    kind: Literal["Community", "Job"]
    text: str = Field(min_length=1, max_length=500)


@app.post("/api/posts")
def post(
    body: Message,
    request: Request,
    user: User = Depends(current),
    db: Session = Depends(session),
):
    limit(request, "posts", 8)
    if body.kind == "Job" and not staff(user):
        raise HTTPException(403)
    entry = Post(owner=user.id, created=now(), **body.model_dump())
    db.add(entry)
    db.commit()
    return {"id": entry.id}


@app.get("/api/posts")
def posts(user: User = Depends(current), db: Session = Depends(session)):
    return [
        {
            "id": p.id,
            "text": p.text,
            "kind": p.kind,
            "created": p.created,
            "canDelete": p.owner == user.id or user.role == "admin",
        }
        for p in db.scalars(select(Post).order_by(Post.id.desc()).limit(100))
    ]


@app.post("/api/posts/{pid}/remove")
def remove(pid: int, user: User = Depends(current), db: Session = Depends(session)):
    post = db.get(Post, pid)
    if not post or (user.role != "admin" and post.owner != user.id):
        raise HTTPException(403)
    db.delete(post)
    db.commit()
    return {}


app.mount("/", StaticFiles(directory=Path(__file__).parent / "static", html=True))
