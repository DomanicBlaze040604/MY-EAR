"""Private progress documents. All operations derive ownership from the session."""
import json
import secrets
from typing import Literal

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Column, ForeignKey, Integer, String, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


Skill = Literal["beat", "echo", "order", "sound"]


class Task(Strict):
    type: Skill
    prompt: str = Field(min_length=1, max_length=160)
    choice: Literal[0, 1]


class Result(Strict):
    day: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    type: Skill
    rating: Literal["met", "skip", "review"]
    detail: str = Field(max_length=256)


class Game(Strict):
    id: str = Field(pattern=r"^[0-9a-f-]{36}$")
    mode: Literal["mix", "beat", "echo", "order", "sound"]
    lang: Literal["en", "hi"]
    started: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    tasks: list[Task] = Field(min_length=1, max_length=10)
    results: list[Result] = Field(max_length=10)


class Finished(Game):
    finished: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    complete: bool


class Speech(Strict):
    goal: Literal[3, 5, 10, 15, 20]
    lang: Literal["en", "hi"]
    history: list[Finished] = Field(max_length=200)
    active: Game | None


class Learning(Strict):
    speech: Speech | None = None
    lessons: list[int] = Field(default_factory=list, max_length=20)
    signs: list[str] = Field(default_factory=list, max_length=20)


class Change(Strict):
    owner: str = Field(max_length=80)
    version: str = Field(max_length=64)
    data: Learning


def install_progress(app, Base, current, session, limit, now, account_key):
    class Progress(Base):
        __tablename__ = "progress"
        owner = Column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
        version = Column(String, nullable=False)
        data = Column(String, nullable=False)
        updated = Column(Integer, nullable=False)

    @app.get("/api/progress")
    def fetch_progress(user=Depends(current), db: Session = Depends(session)):
        row = db.get(Progress, user.id)
        return {"owner": account_key(user), "version": row.version if row else "",
                "data": json.loads(row.data) if row else Learning().model_dump(),
                "updated": row.updated if row else None}

    @app.post("/api/progress")
    def save_progress(body: Change, request: Request, user=Depends(current),
                      db: Session = Depends(session)):
        limit(request, "learning", 90)
        if account_key(user) != body.owner:
            raise HTTPException(403, "Account changed. Reopen MY-EAR.")
        data = body.data
        if data.speech:
            games = list(data.speech.history)
            if data.speech.active:
                games.append(data.speech.active)
            if len({g.id for g in games}) != len(games) or any(
                len(g.results) > len(g.tasks) or any(t.type != r.type for t, r in zip(g.tasks, g.results))
                for g in games
            ):
                raise HTTPException(422, "Invalid game history.")
        stamp = now()
        change = dict(version=secrets.token_urlsafe(24), data=data.model_dump_json(), updated=stamp)
        conflict = HTTPException(409, "Progress changed on another device. Reload to see the saved version.")
        try:
            if body.version:
                result = db.execute(update(Progress).where(
                    Progress.owner == user.id, Progress.version == body.version
                ).values(**change))
                if result.rowcount != 1:
                    raise conflict
            else:
                db.add(Progress(owner=user.id, **change))
            db.commit()
        except IntegrityError:
            raise conflict from None
        return {"version": change["version"], "updated": stamp}
