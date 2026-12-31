from urllib.parse import urlsplit
from webauthn import (
    generate_registration_options,
    generate_authentication_options,
    options_to_json,
    verify_registration_response,
    verify_authentication_response,
)
from webauthn.helpers import bytes_to_base64url, base64url_to_bytes
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)
from webauthn.helpers.exceptions import WebAuthnException
import re
import jwt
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

if __package__:
    from .telemetry import trace_api
else:
    from telemetry import trace_api

from argon2 import PasswordHasher
from argon2.low_level import Type
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, FastAPI, Header, Query, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, EmailStr, Field, TypeAdapter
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
hosted = bool(env.get("VERCEL"))
pg_state = hosted or env.get("PG_STATE") == "1"
demo = not pg_state and env.get("DEMO") == "1"
if hosted:
    env.setdefault(
        "PUBLIC_URL", "https://" + env["VERCEL_PROJECT_PRODUCTION_URL"] + "/"
    )
if demo:
    from fakeredis import FakeRedis

    cache = FakeRedis(decode_responses=True)
    engine = create_engine(
        env.get("DEMO_DB", "sqlite:///demo.db"),
        connect_args={"check_same_thread": False},
    )
elif pg_state:
    if __package__:
        from .pgcache import PostgresCache
    else:
        from pgcache import PostgresCache
    engine = create_engine(
        env["DATABASE_URL"],
        pool_pre_ping=True,
        pool_size=3,
        max_overflow=12,
        pool_timeout=5,
        hide_parameters=True,
        execution_options={"schema_translate_map": {None: "myear"}},
        connect_args={"prepare_threshold": None, "connect_timeout": 5},
    )
    cache = PostgresCache(engine)
else:
    cache = redis.from_url(
        env["REDIS_URL"],
        decode_responses=True,
        socket_timeout=4,
        socket_connect_timeout=4,
    )
    engine = create_engine(
        env["DATABASE_URL"], pool_pre_ping=True, pool_timeout=5,
        hide_parameters=True, connect_args={"connect_timeout": 5},
    )
Base = declarative_base()
passwords = PasswordHasher(type=Type.ID)
dummy = passwords.hash(secrets.token_hex())


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    email = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)
    role = Column(String, default="member")
    google_subject = Column(String(64), nullable=True, unique=True)


class RecoveryCode(Base):
    __tablename__ = "recovery_codes"
    owner = Column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    digest = Column(String(64), nullable=False)
    expires = Column(Integer, nullable=False)


class Passkey(Base):
    __tablename__ = "passkeys"
    id = Column(String, primary_key=True)
    owner = Column(ForeignKey("users.id"), nullable=False)
    public_key = Column(String, nullable=False)
    counter = Column(Integer, nullable=False)


class Slot(Base):
    __tablename__ = "slots"
    id = Column(Integer, primary_key=True)
    owner = Column(ForeignKey("users.id"))
    provider = Column(String)
    service = Column(String)
    start = Column(Integer)
    patient = Column(ForeignKey("users.id"), nullable=True)


class Visit(Base):
    """One per booking. A new booking always gets a new signaling namespace."""

    __tablename__ = "visits"
    slot = Column(ForeignKey("slots.id"), primary_key=True)
    key = Column(String, default=lambda: secrets.token_urlsafe(24), nullable=False)
    interpreter = Column(ForeignKey("users.id"), nullable=True)


class BookingRequest(Base):
    __tablename__ = "booking_requests"
    id = Column(String, primary_key=True)
    slot = Column(Integer, nullable=False)
    action = Column(String, nullable=False)
    created = Column(Integer, nullable=False, index=True)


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
    if hosted:
        yield
        return
    cache.ping()
    Base.metadata.create_all(engine)
    # Upgrade older self-hosted and demo databases. Hosted schema is managed by SQL.
    from sqlalchemy import inspect, text
    schema = "myear" if pg_state else None
    with engine.begin() as conn:
        if "google_subject" not in {c["name"] for c in inspect(conn).get_columns("users", schema=schema)}:
            if engine.dialect.name == "sqlite":
                conn.execute(text("ALTER TABLE users ADD COLUMN google_subject VARCHAR(64)"))
                conn.execute(text("CREATE UNIQUE INDEX users_google_sub ON users(google_subject)"))
            else:
                table = "myear.users" if pg_state else "users"
                conn.execute(text("ALTER TABLE " + table + " ADD COLUMN IF NOT EXISTS google_subject VARCHAR(64) UNIQUE"))
    # Existing bookings predate the separate signaling namespace.
    with Session(engine) as db:
        missing = db.scalars(
            select(Slot.id)
            .outerjoin(Visit, Slot.id == Visit.slot)
            .where(Slot.patient.is_not(None), Slot.start > now(), Visit.slot.is_(None))
        )
        for sid in missing:
            db.add(Visit(slot=sid))
        db.commit()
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
            if demo and not db.scalar(
                select(User.id).filter_by(email="interpreter@example.org")
            ):
                db.add(
                    User(
                        email="interpreter@example.org",
                        password=passwords.hash(pw),
                        role="staff",
                    )
                )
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


app = FastAPI(
    title="MY-EAR", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None
)
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from fastapi.exceptions import RequestValidationError


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({"detail": "Please check your entries"}, 422)


unavailable_until = 0.0


@app.exception_handler(SQLAlchemyError)
@app.exception_handler(redis.RedisError)
async def storage_error(request, exc):
    global unavailable_until
    unavailable_until = time.monotonic() + 3
    # Log a category only. Database messages may include user data or connection details.
    original = getattr(exc, "orig", exc)
    category = next(
        (
            c
            for c in (
                "tenant or user not found",
                "authentication failed",
                "timeout",
                "could not translate",
                "permission denied",
                "does not exist",
                "ssl error",
                "connection refused",
                "network is unreachable",
                "not allowed",
                "duplicate key",
            )
            if c in str(original).lower()
        ),
        "other",
    )
    print(
        json.dumps(
            {
                "event": "storage_error",
                "type": type(original).__name__,
                "code": getattr(original, "sqlstate", None),
                "category": category,
            }
        )
    )
    return JSONResponse({"detail": "Storage unavailable. Retry shortly."}, 503)


async def guarded_request(request, call_next):
    start = time.monotonic()
    if request.method == "POST":
        origin = request.headers.get("origin")
        expected = env.get("PUBLIC_URL", str(request.base_url)).rstrip("/")
        if request.headers.get("sec-fetch-site") == "cross-site" or (
            origin and origin != expected
        ):
            return JSONResponse({"detail": "Invalid origin"}, 403)
        size = request.headers.get("content-length", "0")
        maximum = 524288 if request.url.path == "/api/progress" else 98304
        if request.url.path == "/api/social/publish":
            maximum = 2200000
        if not size.isdecimal() or len(size) > 7 or int(size) > maximum:
            return JSONResponse({"detail": "Request too large"}, 413)
    if (
        start < unavailable_until
        and request.url.path.startswith("/api/")
        and request.url.path != "/api/config"
    ):
        return JSONResponse({"detail": "Storage unavailable. Retry shortly."}, 503)
    return await call_next(request)


@app.middleware("http")
async def privacy(request, call_next):
    # Apply privacy headers and safe telemetry even to rejected requests.
    response = await trace_api(request, lambda req: guarded_request(req, call_next))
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
    ip = (
        request.headers.get("x-vercel-forwarded-for", request.client.host)
        if hosted
        else request.client.host
    )
    bucket = f"rate:{group}:{hashlib.sha256(ip.encode()).hexdigest()}:{now() // 60}"
    if pg_state:
        count = cache.increment(bucket)
    else:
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
    response: Response,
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
    return issue_session(user, response)


def issue_session(user, response):
    token = secrets.token_urlsafe(32)
    cache.setex(token_key(token), 86400, session_identity(user))
    response.set_cookie(
        "myear",
        token,
        httponly=True,
        secure=not demo or env.get("PUBLIC_URL", "").startswith("https:"),
        samesite="lax",
        max_age=86400,
    )
    return {"signedIn": True}


def session_identity(user):
    # Rotating the Argon2 password hash invalidates every prior session.
    version = hashlib.sha256(user.password.encode()).hexdigest()
    return f"{user.id}:{version}"


def signed_user(request, db):
    token = request.cookies.get("myear")
    if not token:
        return None
    value = cache.get(token_key(token))
    if not value:
        return None
    uid, sep, _ = value.partition(":")
    if not sep or not uid.isdecimal():
        return None
    user = db.get(User, int(uid))
    return user if user and secrets.compare_digest(value, session_identity(user)) else None


def current(request: Request, db: Session = Depends(session)):
    user = signed_user(request, db)
    if not user:
        raise HTTPException(401, "Sign in again")
    return user


class Reauthenticate(Input):
    password: str = Field(min_length=10, max_length=128)


class Recover(Credentials):
    code: str = Field(pattern=r"^[A-Za-z0-9_-]{32}$")


@app.post("/api/recovery/issue")
def issue_recovery(body: Reauthenticate, request: Request, user=Depends(current),
                   db: Session = Depends(session)):
    limit(request, "recovery_issue", 5)
    if demo and staff(user):
        raise HTTPException(403, "Use your own account.")
    try:
        passwords.verify(user.password, body.password)
    except VerifyMismatchError:
        raise HTTPException(403, "Check your current password.") from None
    locked = db.scalar(select(User.id).where(User.id == user.id, User.password == user.password)
                       .with_for_update())
    if locked is None:
        raise HTTPException(409, "Account changed. Sign in again.")
    code = secrets.token_urlsafe(24)
    expires = now() + 365 * 86400
    db.merge(RecoveryCode(owner=user.id, digest=hashlib.sha256(code.encode()).hexdigest(),
                          expires=expires))
    db.commit()
    return {"code": code, "expires": expires}


@app.post("/api/recovery/reset")
def reset_password(body: Recover, request: Request, response: Response,
                   db: Session = Depends(session)):
    limit(request, "recovery_reset", 6)
    digest = hashlib.sha256(body.code.encode()).hexdigest()
    user = db.scalar(select(User).where(User.email == body.email.lower()).with_for_update())
    error = HTTPException(400, "Invalid or expired recovery code.")
    if not user or (demo and staff(user)):
        raise error
    consumed = db.query(RecoveryCode).filter(
        RecoveryCode.owner == user.id, RecoveryCode.digest == digest,
        RecoveryCode.expires > now()
    ).delete(synchronize_session=False)
    if consumed != 1:
        raise error
    user.password = passwords.hash(body.password)
    db.query(Passkey).filter_by(owner=user.id).delete()
    db.commit()
    response.delete_cookie("myear")
    return {"reset": True}


@app.post("/api/logout")
def logout(request: Request, response: Response):
    response.delete_cookie("myear")
    cache.delete(token_key(request.cookies.get("myear", "")))
    return {}



def google_client():
    value = env.get("GOOGLE_CLIENT_ID", "").strip()
    if re.fullmatch(r"[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com", value):
        return value
    return None


# Google publishes rotating verification keys. Never use a key URL from the token.
google_keys = jwt.PyJWKClient(
    "https://www.googleapis.com/oauth2/v3/certs", timeout=5, lifespan=300
)


class GoogleRequest(Input):
    mode: Literal["login", "link"]


class GoogleCredential(Input):
    credential: str = Field(min_length=40, max_length=8192)


def google_identity(credential, nonce):
    client = google_client()
    if not client:
        raise HTTPException(503, "Google sign-in is not configured.")
    try:
        header = jwt.get_unverified_header(credential)
        if header.get("alg") != "RS256" or not isinstance(header.get("kid"), str):
            raise ValueError()
        key = google_keys.get_signing_key_from_jwt(credential)
        claims = jwt.decode(
            credential, key.key, algorithms=["RS256"], audience=client,
            issuer=["https://accounts.google.com", "accounts.google.com"],
            options={"require": ["exp", "iat", "iss", "aud", "sub", "nonce", "email"],
                     "strict_aud": True},
        )
        if (claims.get("azp", client) != client or claims["nonce"] != nonce
                or claims.get("email_verified") is not True
                or not isinstance(claims["sub"], str) or not 1 <= len(claims["sub"]) <= 255
                or not isinstance(claims["email"], str)
                or not isinstance(claims["iat"], int) or not isinstance(claims["exp"], int)):
            raise ValueError()
        email = TypeAdapter(EmailStr).validate_python(claims["email"]).lower()
        subject = hashlib.sha256(("google:" + claims["sub"]).encode()).hexdigest()
        return email, subject
    except jwt.exceptions.PyJWKClientConnectionError:
        raise HTTPException(503, "Google verification is unavailable. Try again.") from None
    except (jwt.PyJWTError, TypeError, ValueError, OverflowError):
        raise HTTPException(401, "Google sign-in could not be verified. Try again.") from None


@app.post("/api/google/start")
def start_google(body: GoogleRequest, request: Request, response: Response,
                 db: Session = Depends(session)):
    limit(request, "google_start", 15)
    client = google_client()
    if not client:
        raise HTTPException(503, "Google sign-in is not configured.")
    session_cookie = request.cookies.get("myear", "")
    binding = None
    if body.mode == "link":
        owner = current(request, db)
        if owner.google_subject or (demo and owner.role != "member"):
            raise HTTPException(409, "This account cannot link another login.")
        binding = token_key(session_cookie)
    elif signed_user(request, db):
        raise HTTPException(409, "Sign out before changing accounts.")
    ticket = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    cache.setex("google:" + token_key(ticket), 300, json.dumps([nonce, binding]))
    response.set_cookie("myear_google", ticket, max_age=300, path="/api/google",
                        httponly=True, secure=not demo or request.url.scheme == "https",
                        samesite="strict")
    return {"clientId": client, "nonce": nonce}


@app.post("/api/google/verify")
def verify_google(body: GoogleCredential, request: Request, response: Response,
                  db: Session = Depends(session)):
    from sqlalchemy.exc import IntegrityError
    limit(request, "google_verify", 12)
    ticket = request.cookies.get("myear_google")
    raw = cache.getdel("google:" + token_key(ticket)) if ticket else None
    if not raw:
        raise HTTPException(401, "Sign-in expired. Start again.")
    nonce, binding = json.loads(raw)
    email, subject = google_identity(body.credential, nonce)
    response.delete_cookie("myear_google", path="/api/google")
    existing = request.cookies.get("myear", "")
    if binding:
        if binding != token_key(existing):
            raise HTTPException(403, "Account session changed.")
        owner = current(request, db)
        if owner.email != email:
            raise HTTPException(403, "Choose the Google account with the same email.")
        try:
            changed = db.execute(update(User).where(
                User.id == owner.id, User.google_subject.is_(None)
            ).values(google_subject=subject)).rowcount
            if changed != 1:
                raise HTTPException(409, "Account already linked.")
            db.commit()
        except IntegrityError:
            raise HTTPException(409, "Account already linked.") from None
        cache.delete(binding)
        return issue_session(owner, response)
    if signed_user(request, db):
        raise HTTPException(409, "Sign out before changing accounts.")
    user = db.scalar(select(User).filter_by(google_subject=subject))
    if user:
        if user.email != email:
            raise HTTPException(403, "Account email changed. Contact support.")
    else:
        # Never infer ownership of an existing password account from the email claim.
        if db.scalar(select(User.id).filter_by(email=email)):
            raise HTTPException(409, "Sign in with your existing method first, then link Google from Account.")
        user = User(email=email, password=passwords.hash(secrets.token_urlsafe(48)),
                    role="member", google_subject=subject)
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            raise HTTPException(409, "Account changed. Please sign in again.") from None
    return issue_session(user, response)


def passkey_origin(request):
    url = urlsplit(env.get("PUBLIC_URL", str(request.base_url) if demo else ""))
    if not url.hostname or (url.scheme != "https" and url.hostname != "localhost"):
        raise HTTPException(400, "Passkeys require an HTTPS public origin or localhost")
    return url.hostname, url.scheme + "://" + url.netloc


class KeyResponse(Input):
    ticket: str = Field(max_length=80)
    credential: dict


def key_challenge(mode, options, user_id=None):
    ticket = secrets.token_urlsafe(24)
    cache.setex(
        "key:" + mode + ":" + ticket,
        120,
        json.dumps([user_id, bytes_to_base64url(options.challenge)]),
    )
    return {"ticket": ticket, "options": json.loads(options_to_json(options))}


def use_challenge(mode, body, user_id=None):
    raw = cache.getdel("key:" + mode + ":" + body.ticket)
    if not raw:
        raise HTTPException(401, "Request expired")
    owner, challenge = json.loads(raw)
    if owner != user_id:
        raise HTTPException(403)
    return base64url_to_bytes(challenge)


@app.post("/api/passkeys/enroll")
def enroll(request: Request, user: User = Depends(current)):
    rp, _ = passkey_origin(request)
    if demo and user.role != "member":
        raise HTTPException(403, "Shared demo accounts cannot add passkeys")
    options = generate_registration_options(
        rp_id=rp,
        rp_name="MY-EAR",
        user_id=str(user.id).encode(),
        user_name=user.email,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.REQUIRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
    )
    return key_challenge("enroll", options, user.id)


@app.post("/api/passkeys/save")
def save_key(
    request: Request,
    body: KeyResponse,
    user: User = Depends(current),
    db: Session = Depends(session),
):
    rp, origin = passkey_origin(request)
    challenge = use_challenge("enroll", body, user.id)
    try:
        verified = verify_registration_response(
            credential=body.credential,
            expected_challenge=challenge,
            expected_origin=origin,
            expected_rp_id=rp,
            require_user_verification=True,
        )
    except (WebAuthnException, ValueError, TypeError, KeyError):
        raise HTTPException(400, "Device verification failed")
    kid = bytes_to_base64url(verified.credential_id)
    if db.get(Passkey, kid):
        raise HTTPException(409, "Passkey already added")
    db.add(
        Passkey(
            id=kid,
            owner=user.id,
            public_key=bytes_to_base64url(verified.credential_public_key),
            counter=verified.sign_count,
        )
    )
    db.commit()
    return {}


@app.post("/api/passkeys/start")
def start_key(request: Request):
    limit(request, "passkey", 20)
    rp, _ = passkey_origin(request)
    return key_challenge(
        "login",
        generate_authentication_options(
            rp_id=rp, user_verification=UserVerificationRequirement.REQUIRED
        ),
    )


@app.post("/api/passkeys/verify")
def check_key(
    request: Request,
    response: Response,
    body: KeyResponse,
    db: Session = Depends(session),
):
    rp, origin = passkey_origin(request)
    challenge = use_challenge("login", body)
    kid = body.credential.get("id")
    if not isinstance(kid, str):
        raise HTTPException(400)
    key = db.get(Passkey, kid, with_for_update=True)
    if not key:
        raise HTTPException(401, "Unknown passkey")
    try:
        verified = verify_authentication_response(
            credential=body.credential,
            expected_challenge=challenge,
            expected_origin=origin,
            expected_rp_id=rp,
            credential_public_key=base64url_to_bytes(key.public_key),
            credential_current_sign_count=key.counter,
            require_user_verification=True,
        )
    except (WebAuthnException, ValueError, TypeError, KeyError):
        raise HTTPException(401, "Device verification failed")
    key.counter = verified.new_sign_count
    db.commit()
    return issue_session(db.get(User, key.owner), response)


@app.post("/api/passkeys/remove")
def remove_keys(user: User = Depends(current), db: Session = Depends(session)):
    db.query(Passkey).filter_by(owner=user.id).delete()
    db.commit()
    return {}


def staff(user):
    return user.role in ("admin", "staff")


@app.get("/api/me")
def profile(user: User = Depends(current)):
    return dict(
        email=user.email,
        googleLinked=bool(user.google_subject),
        admin=user.role == "admin",
        staff=staff(user),
    )


@app.get("/api/ready")
def readiness(db: Session = Depends(session)):
    # Check both state stores and required schema grants without returning any row.
    try:
        cache.ping()
        db.execute(select(User.id, User.google_subject, RecoveryCode.digest)
                   .join(RecoveryCode, RecoveryCode.owner == User.id).limit(0))
    except Exception:
        raise HTTPException(503, "Service unavailable") from None
    return {"ready": True}


@app.get("/api/config")
def config(request: Request, db: Session = Depends(session)):
    return {
        "demo": demo,
        "googleEnabled": bool(google_client()),
        "signedIn": signed_user(request, db) is not None,
        "demoHelp": "Demo only. Use a fictional account or try the clinic dashboard with clinic@example.org or interpreter@example.org and TryMYEAR2026!"
        if demo
        else None,
    }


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
    service: Literal[
        "Audiology", "ISL interpreter", "Audiology + ISL", "Hearing aid fitting review"
    ]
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
def schedule(
    response: Response,
    after: str | None = Query(None, pattern=r"^[0-9]{1,10}:[0-9]{1,10}$"),
    user: User = Depends(current),
    db: Session = Depends(session),
):
    stmt = (
        select(Slot, User.email, Visit)
        .outerjoin(User, Slot.patient == User.id)
        .outerjoin(Visit, Visit.slot == Slot.id)
        .where(
            (Slot.start > now())
            | ((Visit.slot.is_not(None)) & (Slot.start > now() - 3600)),
            (Slot.patient.is_(None))
            | (Slot.patient == user.id)
            | (Slot.owner == user.id)
            | (Visit.interpreter == user.id),
        )
        .order_by(Slot.start, Slot.id)
    )
    if after is not None:
        instant, sid = map(int, after.split(":"))
        if max(instant, sid) > 2147483647:
            raise HTTPException(422, "Invalid cursor")
        stmt = stmt.where(
            (Slot.start > instant) | ((Slot.start == instant) & (Slot.id > sid))
        )
    rows = db.execute(stmt.limit(21)).all()
    if len(rows) > 20:
        rows = rows[:20]
        last = rows[-1][0]
        response.headers["X-Next-Cursor"] = f"{last.start}:{last.id}"
    return [
        dict(
            id=s.id,
            start=s.start,
            provider=s.provider,
            service=s.service,
            mine=s.patient == user.id,
            owner=s.owner == user.id,
            contact=email if s.owner == user.id else None,
            interpreting=bool(v and v.interpreter == user.id),
            interpreterAssigned=bool(v and v.interpreter),
            canJoin=bool(v and (demo or s.start - 900 <= now() < s.start + 3600)),
            upcoming=s.start > now(),
        )
        for s, email, v in rows
    ]


@app.post("/api/slots/{sid}/{action}")
def reserve(
    sid: int,
    action: Literal["book", "cancel"],
    idempotency_key: str | None = Header(None, pattern=r"^[a-zA-Z0-9_-]{16,80}$"),
    user: User = Depends(current),
    db: Session = Depends(session),
):
    if idempotency_key:
        from sqlalchemy.exc import IntegrityError

        key = hashlib.sha256(f"{user.id}:{idempotency_key}".encode()).hexdigest()
        # Claim and reservation commit together. A replay cannot recreate a cancelled visit.
        db.add(BookingRequest(id=key, slot=sid, action=action, created=now()))
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            old = db.get(BookingRequest, key)
            if old and (old.slot, old.action) == (sid, action):
                return {}
            raise HTTPException(409, "Request key already used")
        if not pg_state and secrets.randbelow(50) == 0:
            db.query(BookingRequest).filter(
                BookingRequest.created < now() - 86400
            ).delete()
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
    if booking:
        db.add(Visit(slot=sid))
    else:
        visit = db.get(Visit, sid)
        if visit:
            db.delete(visit)
    db.commit()
    return {}


class Assignment(Input):
    email: EmailStr | None = None


@app.post("/api/visits/{sid}/interpreter")
def assign(
    sid: int,
    body: Assignment,
    user: User = Depends(current),
    db: Session = Depends(session),
):
    slot = db.get(Slot, sid, with_for_update=True)
    visit = db.get(Visit, sid)
    if (
        not slot
        or not visit
        or slot.owner != user.id
        or slot.start <= now()
        or "ISL" not in slot.service
    ):
        raise HTTPException(
            403, "Only the booking provider can assign an interpreter before the visit"
        )
    helper = (
        db.scalar(select(User).filter_by(email=body.email.lower()))
        if body.email
        else None
    )
    if body.email and (
        not helper or not staff(helper) or helper.id in (slot.owner, slot.patient)
    ):
        raise HTTPException(422, "Choose a separate, verified staff account")
    visit.interpreter = helper.id if helper else None
    # Changing participants requires everyone to review and rejoin.
    visit.key = secrets.token_urlsafe(24)
    db.commit()
    return {}


class Signal(Input):
    peer: str = Field(pattern=r"^[a-z0-9-]{36}$")
    target: str = Field(pattern=r"^[a-z0-9-]{36}$")
    event: Literal["offer", "answer", "candidate"]
    data: str = Field(max_length=32768)


@app.post("/api/calls")
def create_call(request: Request):
    limit(request, "calls", 8)
    host, guest, channel = (secrets.token_urlsafe(24) for _ in range(3))
    cache.setex("call:" + guest, 3600, json.dumps([channel, "Guest", None]))
    cache.setex("call:" + host, 3600, json.dumps([channel, "Host", guest]))
    return {"host": host, "guest": guest}


@app.post("/api/calls/end")
def end_call(x_call: str = Header(max_length=32)):
    raw = cache.get("call:" + x_call)
    if not raw or json.loads(raw)[1] != "Host":
        raise HTTPException(403)
    cache.delete("call:" + x_call, "call:" + json.loads(raw)[2])
    return {}


def visit_access(
    sid: int,
    request: Request,
    db: Session = Depends(session),
    x_call: str = Header("", max_length=32),
):
    # Personal calls use two independent capability links. A link never authorizes a clinic visit.
    if sid == 0:
        raw = cache.get("call:" + x_call)
        if not raw:
            raise HTTPException(410, "Call ended or expired")
        channel, role, _ = json.loads(raw)
        return "callseat:" + channel + ":", role, False
    user = current(request, db)
    visit = db.get(Visit, sid)
    slot = db.get(Slot, sid)
    if (
        not visit
        or not slot
        or user.id not in (slot.owner, slot.patient, visit.interpreter)
    ):
        raise HTTPException(403, "Booking required")
    if not demo and not slot.start - 900 <= now() < slot.start + 3600:
        raise HTTPException(403, "Outside appointment window")
    role = (
        "Provider"
        if slot.owner == user.id
        else "Patient"
        if slot.patient == user.id
        else "Interpreter"
    )
    return "visit:" + visit.key + ":", role, bool(visit.interpreter)


def roster(prefix):
    roles = (
        ["Host", "Guest"]
        if prefix.startswith("callseat:")
        else ["Provider", "Patient", "Interpreter"]
    )
    return {
        peer: role
        for role, peer in zip(roles, cache.mget([prefix + r for r in roles]))
        if peer
    }


@app.post("/api/visits/{sid}/join")
def join_visit(sid: int, body: dict, access=Depends(visit_access)):
    prefix, role, has_interpreter = access
    if body.get("interpreter") is not has_interpreter:
        raise HTTPException(409, "Participants changed. Refresh the schedule.")
    import uuid

    peer = str(uuid.uuid4())
    if not cache.set(prefix + role, peer, ex=15, nx=True):
        raise HTTPException(
            409, "Already connected. Close the other tab or wait 15 seconds."
        )
    return {
        "peer": peer,
        "role": role,
        "iceServers": json.loads(
            env.get("WEBRTC_ICE_SERVERS" if sid else "CALL_ICE_SERVERS", "[]")
        ),
    }


@app.post("/api/visits/{sid}/signal")
def signal(
    sid: int,
    body: Signal,
    access=Depends(visit_access),
):
    prefix, role, _ = access
    peers = roster(prefix)
    if (
        peers.get(body.peer) != role
        or body.target not in peers
        or body.target == body.peer
    ):
        raise HTTPException(409, "Participant disconnected")
    queue = prefix + body.target
    item = json.dumps({"peer": body.peer, "event": body.event, "data": body.data})
    if pg_state:
        cache.append(queue, item, 100)
        return {}
    cache.pipeline().rpush(queue, item).ltrim(queue, -100, -1).expire(
        queue, 20
    ).execute()
    return {}


class Presence(Input):
    peer: str = Field(pattern=r"^[a-z0-9-]{36}$")
    leave: bool = False


@app.post("/api/visits/{sid}/poll")
def poll_visit(
    sid: int,
    body: Presence,
    access=Depends(visit_access),
):
    prefix, role, _ = access
    seat = prefix + role
    queue = prefix + body.peer
    if pg_state:
        messages = cache.poll(seat, body.peer, queue, body.leave)
        if messages is None:
            raise HTTPException(409, "Connection expired")
        return (
            {}
            if body.leave
            else {"peers": roster(prefix), "signals": [json.loads(m) for m in messages]}
        )
    with cache.pipeline() as pipe:
        try:
            pipe.watch(seat)
            if pipe.get(seat) != body.peer:
                raise HTTPException(
                    409, "Visit changed or timed out. Rejoin from the schedule."
                )
            pipe.multi()
            if body.leave:
                pipe.delete(seat, queue).execute()
                return {}
            _, messages, _ = (
                pipe.expire(seat, 15).lrange(queue, 0, -1).delete(queue).execute()
            )
        except redis.WatchError:
            raise HTTPException(409, "Connection expired")
    return {"peers": roster(prefix), "signals": [json.loads(m) for m in messages]}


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
    line = json.dumps(dict(speaker=body.speaker, text=body.text, time=now()))
    if pg_state:
        if not cache.append(lines, line, 200, name):
            raise HTTPException(410, "Room ended or expired")
        return {}
    try:
        with cache.pipeline() as pipe:
            pipe.watch(name)
            ttl = pipe.pttl(name)
            if ttl <= 0:
                raise HTTPException(410, "Room ended or expired")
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
def posts(
    before: int = Query(2147483647, gt=0, le=2147483647),
    user: User = Depends(current),
    db: Session = Depends(session),
):
    return [
        {
            "id": p.id,
            "text": p.text,
            "kind": p.kind,
            "created": p.created,
            "canDelete": p.owner == user.id or user.role == "admin",
        }
        for p in db.scalars(
            select(Post).where(Post.id < before).order_by(Post.id.desc()).limit(20)
        )
    ]


@app.post("/api/posts/{pid}/remove")
def remove(pid: int, user: User = Depends(current), db: Session = Depends(session)):
    post = db.get(Post, pid)
    if not post or (user.role != "admin" and post.owner != user.id):
        raise HTTPException(403)
    db.delete(post)
    db.commit()
    return {}


def account_key(user):
    return hashlib.sha256(f"learning:{user.id}:{user.email}".encode()).hexdigest()


if __package__:
    from .progress import install_progress
    from .social import install_social
else:
    from progress import install_progress
    from social import install_social

install_progress(app, Base, current, session, limit, now, account_key)
install_social(app, Base, current, session, limit, now)

if not hosted:
    app.mount("/", StaticFiles(directory=Path(__file__).parent / "static", html=True))
