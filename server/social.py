"""Opt-in community profiles. Authorization stays on the API, including media reads."""
import base64
import binascii
import json
import re
from io import BytesIO
from typing import Literal

from fastapi import BackgroundTasks, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, and_, or_, select, delete, func, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, deferred


class Form(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ProfileForm(Form):
    handle: str = Field(pattern=r"^[a-z][a-z0-9_]{2,23}$")
    bio: str = Field(default="", max_length=160)
    private: bool = True


class CaptionEdit(Form):
    target: int = Field(gt=0, le=2147483647)
    body: str = Field(min_length=1, max_length=1000)


class MessageSearch(Form):
    peer: int = Field(gt=0, le=2147483647)
    before: int = Field(2147483647, gt=0, le=2147483647)
    q: str = Field(min_length=1, max_length=60)


class Publication(Form):
    kind: Literal["post", "story", "clip", "message", "reply"]
    body: str = Field(min_length=1, max_length=1000)
    peer: int | None = Field(default=None, gt=0, le=2147483647)
    parent: int | None = Field(default=None, gt=0, le=2147483647)
    media: str = Field(default="", max_length=2100000)
    photos: list[str] = Field(default_factory=list, max_length=5)


class Action(Form):
    action: Literal["follow","unfollow","remove_follower","accept","decline","block","unblock",
                    "like","unlike","save","unsave","report","dismiss","remove"]
    target: int = Field(gt=0, le=2147483647)


def media_input(value, kind):
    from PIL import Image, ImageOps
    if not value:
        if kind == "clip":
            raise HTTPException(422, "Choose a video for a clip.")
        return None, None
    if kind not in ("post", "clip", "story"):
        raise HTTPException(422, "This action only accepts text.")
    prefix, _, data = value.partition(",")
    try:
        raw = base64.b64decode(data, validate=True)
        if len(raw) < 16 or len(raw) > 1500000:
            raise ValueError()
        if prefix == "data:video/mp4;base64" and raw[4:8] == b"ftyp":
            return "video/mp4", data
        if prefix == "data:video/webm;base64" and raw[:4] == bytes.fromhex("1a45dfa3") and b"webm" in raw[:128]:
            return "video/webm", data
        if kind == "clip" or prefix not in ("data:image/jpeg;base64","data:image/png;base64","data:image/webp;base64"):
            raise ValueError()
        with Image.open(BytesIO(raw), formats=["JPEG","PNG","WEBP"]) as picture:
            if picture.width * picture.height > 10000000:
                raise ValueError()
            picture.thumbnail((1280,1280))
            img = ImageOps.exif_transpose(picture).convert("RGB")
            img.info.clear()
            output = BytesIO()
            img.save(output, format="WEBP", quality=80)
            return "image/webp", base64.b64encode(output.getvalue()).decode()
    except (ValueError, OSError, binascii.Error, Image.DecompressionBombError):
        raise HTTPException(422, "Use a valid photo or MP4/WebM video up to 1.5 MB.") from None


def install_social(app, Base, current, session, limit, now):
    class Profile(Base):
        __tablename__ = "profiles"
        owner = Column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
        handle = Column(String, unique=True, nullable=False)
        bio = Column(String, nullable=False)
        private = Column(Boolean, nullable=False)
        created = Column(Integer, nullable=False)

    class Item(Base):
        __tablename__ = "social_items"
        id = Column(Integer, primary_key=True)
        owner = Column(ForeignKey("profiles.owner", ondelete="CASCADE"), nullable=False, index=True)
        kind = Column(String, nullable=False, index=True)
        body = Column(String, nullable=False)
        mime = Column(String)
        media = deferred(Column(String))
        peer = Column(ForeignKey("profiles.owner", ondelete="CASCADE"), index=True)
        parent = Column(ForeignKey("social_items.id", ondelete="CASCADE"), index=True)
        created = Column(Integer, nullable=False)

    class ReadMark(Base):
        __tablename__ = "social_reads"
        reader = Column(ForeignKey("profiles.owner", ondelete="CASCADE"), primary_key=True)
        sender = Column(ForeignKey("profiles.owner", ondelete="CASCADE"), primary_key=True)
        through_id = Column(Integer, nullable=False)

    class Edge(Base):
        __tablename__ = "social_edges"
        key = Column(String, primary_key=True)
        owner = Column(ForeignKey("profiles.owner", ondelete="CASCADE"), nullable=False, index=True)
        peer = Column(ForeignKey("profiles.owner", ondelete="CASCADE"), nullable=False, index=True)
        action = Column(String, nullable=False)
        item = Column(ForeignKey("social_items.id", ondelete="CASCADE"), index=True)
        created = Column(Integer, nullable=False)

    def commit(db):
        try:
            db.commit()
        except IntegrityError:
            raise HTTPException(409, "This handle or action is already in use.") from None

    def unavailable():
        raise HTTPException(404, "No longer available.")

    def key(action, owner, target):
        return f"{action}:{owner}:{target}"

    def connected(db, me, target, action="follow"):
        return db.get(Edge, key(action,me,target)) is not None

    def denied(db, me, peer):
        return connected(db,me,peer,"block") or connected(db,peer,me,"block")

    def visible(db, me, post):
        if not post or post.kind not in ("post","story","clip"):
            unavailable()
        if post.kind=="story" and post.created <= now()-86400:
            unavailable()
        if post.owner != me:
            profile = db.get(Profile,post.owner)
            if not profile or denied(db,me,post.owner) or (
                profile.private and not connected(db,me,post.owner)
            ):
                unavailable()
        return post

    def account(p):
        return dict(id=p.owner, handle=p.handle, bio=p.bio, private=p.private)

    def need_profile(db, user):
        me = db.get(Profile,user.id)
        if not me:
            raise HTTPException(403, "Create your social profile first.")
        return me.owner

    def unread(me):
        return (select(Item.owner,func.count(Item.id))
                .outerjoin(ReadMark,and_(ReadMark.reader==me, ReadMark.sender==Item.owner))
                .where(Item.peer==me, Item.kind=="message",
                       Item.id>func.coalesce(ReadMark.through_id,0),
                       Item.owner.not_in(exclusions(me))).group_by(Item.owner))

    @app.post("/api/social/read/{message}")
    def mark_read(message:int, request:Request, user=Depends(current), db:Session=Depends(session)):
        from sqlalchemy.dialects.postgresql import insert as pg_insert
        from sqlalchemy.dialects.sqlite import insert as sqlite_insert
        me=need_profile(db,user)
        limit(request,"inbox-read",90)
        if not 0<message<=2147483647:
            unavailable()
        item=db.get(Item,message)
        if not item or item.kind!="message" or item.peer!=me or denied(db,me,item.owner):
            unavailable()
        # Never move the mark backwards when another tab reads an older page.
        insert=pg_insert if db.bind.dialect.name=="postgresql" else sqlite_insert
        stmt=insert(ReadMark).values(reader=me,sender=item.owner,through_id=message)
        db.execute(stmt.on_conflict_do_update(index_elements=["reader","sender"],
            set_={"through_id":message},where=ReadMark.through_id<message))
        commit(db)
        return {"ok":True}

    @app.get("/api/social/me")
    def social_me(user=Depends(current), db: Session=Depends(session)):
        p = db.get(Profile,user.id)
        if not p:
            return {"profile":None}
        stats = {}
        for field,col in (("followers",Edge.peer),("following",Edge.owner)):
            stats[field]=db.scalar(select(func.count()).select_from(Edge).where(
                col==user.id, Edge.action=="follow"))
        return dict(profile=account(p),admin=user.role=="admin",unread=sum(n for _,n in db.execute(unread(user.id))),**stats)

    @app.post("/api/social/profile")
    def profile(body: ProfileForm, request: Request, user=Depends(current), db: Session=Depends(session)):
        limit(request,"profile",10)
        if body.handle in {"admin","moderator","support","myear","official"}:
            raise HTTPException(422, "Choose another handle.")
        p = db.get(Profile,user.id)
        if not p:
            p=Profile(owner=user.id,created=now())
            db.add(p)
        p.handle,p.bio,p.private=body.handle,body.bio,body.private
        commit(db)
        return account(p)

    def exclusions(me):
        return select(Edge.peer).where(Edge.owner==me,Edge.action=="block").union(
            select(Edge.owner).where(Edge.peer==me,Edge.action=="block"))

    if __package__:
        from .social_plus import install_extras
    else:
        from social_plus import install_extras
    notify = install_extras(app, Base, current, session, limit, now, Profile, Edge,
                            need_profile, denied, exclusions, commit)

    @app.get("/api/social/people")
    def people(view: Literal["search","followers","following","requests","blocked","mutual"]="search",
               q: str=Query("",max_length=24), after: int=Query(0,ge=0,le=2147483647),
               user=Depends(current), db: Session=Depends(session)):
        me=need_profile(db,user)
        stmt=select(Profile).where(Profile.owner!=me,Profile.owner>after)
        if view=="blocked":
            stmt=stmt.where(Profile.owner.in_(select(Edge.peer).where(Edge.owner==me,Edge.action=="block")))
        else:
            stmt=stmt.where(Profile.owner.not_in(exclusions(me)))
            if view in ("followers","requests"):
                stmt=stmt.where(Profile.owner.in_(select(Edge.owner).where(
                    Edge.peer==me,Edge.action==("follow" if view=="followers" else "request"))))
            if view=="mutual":
                stmt=stmt.where(Profile.owner.in_(select(Edge.owner).where(Edge.peer==me,Edge.action=="follow")))
            if view in ("following","mutual"):
                stmt=stmt.where(Profile.owner.in_(select(Edge.peer).where(Edge.owner==me,Edge.action=="follow")))
        if q:
            stmt=stmt.where(Profile.handle.contains(q.lower().lstrip("@"),autoescape=True))
        profiles=list(db.scalars(stmt.order_by(Profile.owner).limit(20)))
        ids=[p.owner for p in profiles]
        edges=list(db.scalars(select(Edge).where(Edge.action.in_(["follow","request"]),
            or_(and_(Edge.owner==me,Edge.peer.in_(ids)),and_(Edge.peer==me,Edge.owner.in_(ids))))))
        outgoing={e.peer:e.action for e in edges if e.owner==me}
        incoming={e.owner for e in edges if e.peer==me and e.action=="follow"}
        return [dict(**account(p),relationship=outgoing.get(p.owner),
                     mutual=outgoing.get(p.owner)=="follow" and p.owner in incoming) for p in profiles]

    @app.post("/api/social/publish")
    def publish(body: Publication, bg: BackgroundTasks, request: Request, user=Depends(current), db: Session=Depends(session)):
        me=need_profile(db,user)
        limit(request,"social",30)
        if (body.kind=="message") != bool(body.peer) or (body.kind=="reply") != bool(body.parent):
            raise HTTPException(422,"Check the recipient or thread.")
        if body.kind=="message":
            if denied(db,me,body.peer) or not (connected(db,me,body.peer) and connected(db,body.peer,me)):
                raise HTTPException(403, "Messages require mutual follows.")
        if body.kind=="reply":
            parent=visible(db,me,db.get(Item,body.parent))
            if parent.kind=="story":
                raise HTTPException(422, "Stories do not support replies.")
        if body.photos or body.media:
            limit(request,"social_upload",6)
        if body.photos:
            if (body.media or body.kind != "post" or len(body.photos)<2
                    or sum(map(len,body.photos)) > 2000200
                    or not all(photo.startswith("data:image/") for photo in body.photos)):
                raise HTTPException(422, "Choose 2–5 photos up to 1.5 MB combined.")
            photos = [media_input(photo, "post")[1] for photo in body.photos]
            mime, data = "album/"+str(len(photos)), json.dumps(photos)
        else:
            mime,data=media_input(body.media,body.kind)
        if data:
            if db.bind.dialect.name=="postgresql":
                db.execute(text("select pg_advisory_xact_lock(1378319)"))
            size=func.coalesce(func.sum(func.length(Item.media)),0)
            total,own=db.execute(select(size,func.sum(func.length(Item.media)).filter(Item.owner==me))).one()
            if total+len(data)>10000000 or (own or 0)+len(data)>4000000:
                raise HTTPException(413, "Media storage is full. Remove a media post or share text.")
        entry=Item(owner=me,kind=body.kind,body=body.body,media=data,mime=mime,
                   parent=body.parent,peer=body.peer,created=now())
        db.add(entry)
        commit(db)
        recipient = body.peer if body.kind=="message" else parent.owner if body.kind=="reply" else None
        if recipient and recipient!=me:
            bg.add_task(notify,[recipient])
        return {"id":entry.id}

    @app.post("/api/social/edit")
    def edit_caption(body: CaptionEdit, request: Request, user=Depends(current), db: Session=Depends(session)):
        me=need_profile(db,user)
        limit(request,"edits",15)
        item=db.get(Item,body.target,with_for_update=True)
        if not item or item.owner != me or item.kind not in ("post","clip"):
            unavailable()
        if db.scalar(select(Edge.key).where(Edge.item==item.id,Edge.action=="report")):
            raise HTTPException(409,"This item is under review.")
        item.body=body.body
        commit(db)
        return {"ok":True}

    @app.get("/api/social/inbox")
    def inbox(before: int=Query(2147483647,gt=0,le=2147483647),
              user=Depends(current),db: Session=Depends(session)):
        from sqlalchemy import case
        me=need_profile(db,user)
        other=case((Item.owner==me,Item.peer),else_=Item.owner)
        latest=select(func.max(Item.id)).where(Item.kind=="message",
            or_(Item.peer==me,Item.owner==me)).group_by(other)
        rows=db.execute(select(Item,Profile.handle).join(Profile,Profile.owner==other)
            .where(Item.id.in_(latest),Item.id<before,Profile.owner.not_in(exclusions(me)))
            .order_by(Item.id.desc()).limit(20))
        counts=dict(db.execute(unread(me)).all())
        total=sum(counts.values())
        return [dict(id=i.id,totalUnread=total,peer=i.peer if i.owner==me else i.owner,handle=h,
                     unread=counts.get(i.peer if i.owner==me else i.owner,0),
                     sent=i.owner==me,created=i.created,preview=i.body[:90]) for i,h in rows]

    @app.get("/api/social/feed")
    def feed(view: Literal["discover","recommended","following","stories","clips","profile","saved","comments","chat","reports","post"]="discover",
             target: int=Query(0,ge=0,le=2147483647), before: int=Query(2147483647,gt=0,le=2147483647),
             q: str=Query("",max_length=60),user=Depends(current),db: Session=Depends(session)):
        me=need_profile(db,user)
        stmt=select(Item,Profile.handle).join(Profile,Profile.owner==Item.owner).where(Item.id<before)
        follows=select(Edge.peer).where(Edge.owner==me,Edge.action=="follow")
        hidden=exclusions(me)
        if view=="reports":
            if user.role!="admin":
                raise HTTPException(403)
            stmt=stmt.where(Item.id.in_(select(Edge.item).where(Edge.action=="report")),
                            or_(Item.kind!="story",Item.created>now()-86400))
        else:
            stmt=stmt.where(Item.owner.not_in(hidden))
            if view=="chat":
                if not target or denied(db,me,target):
                    unavailable()
                stmt=stmt.where(Item.kind=="message", or_(
                    and_(Item.owner==me,Item.peer==target),and_(Item.owner==target,Item.peer==me)))
            elif view=="comments":
                visible(db,me,db.get(Item,target))
                stmt=stmt.where(Item.kind=="reply",Item.parent==target)
            else:
                stmt=stmt.where(or_(Item.owner==me,Profile.private.is_(False),Item.owner.in_(follows)))
                if view=="stories":
                    stmt=stmt.where(Item.kind=="story",Item.created>now()-86400)
                else:
                    stmt=stmt.where(Item.kind.in_(["post","clip"]))
                if view=="post":
                    stmt=stmt.where(Item.id==target)
                if view=="clips":
                    stmt=stmt.where(Item.kind=="clip")
                if view=="profile":
                    stmt=stmt.where(Item.owner==target)
                if view=="recommended":
                    stmt=stmt.where(Item.owner!=me)
                if view=="following":
                    stmt=stmt.where(Item.owner.in_(follows))
                if view=="saved":
                    stmt=stmt.where(Item.id.in_(select(Edge.item).where(Edge.owner==me,Edge.action=="save")))
        if q.strip():
            stmt=stmt.where(Item.body.icontains(q.strip(),autoescape=True))
        rows=db.execute(stmt.order_by(Item.id.desc()).limit(12)).all()
        ids=[i.id for i,_ in rows]
        likes={} if not ids else dict(db.execute(select(Edge.item,func.count()).where(
            Edge.action=="like",Edge.item.in_(ids),Edge.owner.not_in(hidden)).group_by(Edge.item)).all())
        counts={} if not ids or view in ("chat","comments","stories") else dict(db.execute(select(Item.parent,func.count()).where(
            Item.parent.in_(ids),Item.owner.not_in(hidden)).group_by(Item.parent)).all())
        flags=set() if not ids or view=="stories" else set(db.execute(select(Edge.item,Edge.action).where(Edge.owner==me,Edge.item.in_(ids))).all())
        reasons={}
        if view=="recommended":
            # Rank only this visible chronological page. The cursor remains its minimum ID.
            authors={i.owner for i,_ in rows}
            signals=db.execute(select(Edge.peer,Edge.action,func.count()).where(
                Edge.owner==me,Edge.peer.in_(authors),Edge.action.in_(["like","follow","save"]),
                or_(Edge.item.is_(None),Edge.item.in_(select(Item.id).where(Item.kind.in_(["post","clip"]))))
            ).group_by(Edge.peer,Edge.action))
            weights={"follow":5,"save":3,"like":1}
            scores={}
            for author,action,count in signals:
                scores[author]=scores.get(author,0)+weights[action]*min(count,4)
                if action=="follow":
                    reasons[author]="You follow this creator"
                else:
                    reasons.setdefault(author,"You liked or saved their posts")
            rows.sort(key=lambda row:scores.get(row[0].owner,0),reverse=True)
        return [dict(id=i.id,kind=i.kind,body=i.body,handle=handle,owner=i.owner,
                     reason=reasons.get(i.owner,"Recent post") if view=="recommended" else None,
                     photoCount=int(i.mime.split("/")[1]) if i.mime and i.mime.startswith("album/") else 0,
                     created=i.created,media=i.mime,likes=likes.get(i.id,0),comments=counts.get(i.id,0),
                     liked=(i.id,"like") in flags,saved=(i.id,"save") in flags,
                     canDelete=i.owner==me or user.role=="admin")
                for i,handle in rows]

    @app.post("/api/social/messages/search")
    def search_messages(body:MessageSearch, request:Request, user=Depends(current), db:Session=Depends(session)):
        # Keep private search terms out of request URLs and access logs.
        limit(request,"message-search",40)
        return feed("chat",body.peer,body.before,body.q,user,db)

    @app.get("/api/social/activity")
    def activity(user=Depends(current), db: Session=Depends(session)):
        me=need_profile(db,user)
        hidden=exclusions(me)
        events=[dict(action="heart" if kind=="message" and a=="like" else a,
                     author=h,owner=i,time=t,item=k) for a,h,i,t,k,kind in db.execute(
            select(Edge.action,Profile.handle,Edge.owner,Edge.created,Edge.item,Item.kind)
            .outerjoin(Item,Item.id==Edge.item).join(Profile,Profile.owner==Edge.owner).where(Edge.peer==me,
             Edge.owner!=me,Edge.owner.not_in(hidden),Edge.action.in_(["like","follow","request"]))
            .order_by(Edge.created.desc()).limit(30))]
        for item,h in db.execute(select(Item,Profile.handle).join(Profile,Profile.owner==Item.owner)
            .where(Item.owner!=me,Item.owner.not_in(hidden),or_(
                and_(Item.kind=="message",Item.peer==me),
                and_(Item.kind=="reply",Item.parent.in_(select(Item.id).where(Item.owner==me)))))
            .order_by(Item.id.desc()).limit(30)):
            events.append(dict(action=item.kind,author=h,owner=item.owner,time=item.created,item=item.parent))
        return sorted(events,key=lambda e:e["time"],reverse=True)[:30]

    @app.get("/api/social/media/{item_id}")
    def media(item_id: int, request: Request, index: int=Query(0,ge=0,le=4), user=Depends(current), db: Session=Depends(session)):
        me=need_profile(db,user)
        limit(request,"media_reads",120)
        item=db.get(Item,item_id)
        if user.role!="admin" or not db.scalar(select(Edge.key).where(
                Edge.action=="report",Edge.item==item_id)):
            visible(db,me,item)
        if not item or (item.kind=="story" and item.created<=now()-86400) or not item.mime or not item.media:
            unavailable()
        mime=item.mime
        if mime.startswith("album/"):
            images=json.loads(item.media)
            if index>=len(images):
                unavailable()
            raw=base64.b64decode(images[index])
            mime="image/webp"
        elif index:
            unavailable()
        else:
            raw=base64.b64decode(item.media)
        headers={"Content-Security-Policy":"default-src 'none'; sandbox",
                 "Cross-Origin-Resource-Policy":"same-origin","Accept-Ranges":"bytes"}
        requested=request.headers.get("range")
        if requested and item.mime.startswith("video/"):
            match=re.fullmatch(r"bytes=(\d{1,10})-(\d{0,10})",requested)
            if match:
                start=int(match[1])
                end=min(int(match[2]) if match[2] else len(raw)-1,len(raw)-1)
                if start>end:
                    return Response(status_code=416,headers={"Content-Range":f"bytes */{len(raw)}"})
                headers["Content-Range"]=f"bytes {start}-{end}/{len(raw)}"
                return Response(raw[start:end+1],status_code=206,media_type=mime,headers=headers)
        return Response(raw,media_type=mime,headers=headers)

    @app.post("/api/social/action")
    def action(body: Action, bg: BackgroundTasks, request: Request, user=Depends(current), db: Session=Depends(session)):
        limit(request,"reactions",75)
        me=need_profile(db,user)
        a,t=body.action,body.target
        def put(a,owner,peer,item=None):
            k=key(a,owner,item or peer)
            if not db.get(Edge,k):
                if a in ("like","request","follow") and owner==me and peer!=me:
                    bg.add_task(notify,[peer])
                db.add(Edge(key=k,owner=owner,peer=peer,action=a,item=item,created=now()))
        def drop(a,owner,target):
            db.execute(delete(Edge).where(Edge.key==key(a,owner,target)))
        if a in ("follow","unfollow","remove_follower","accept","decline","block","unblock"):
            other=db.get(Profile,t)
            if t==me or not other:
                unavailable()
            if a=="block":
                db.execute(delete(Edge).where(Edge.action.in_(["like","save","follow","request"]),
                    or_(and_(Edge.owner==me,Edge.peer==t),and_(Edge.owner==t,Edge.peer==me))))
                put("block",me,t)
            elif a=="unblock":
                drop("block",me,t)
            elif denied(db,me,t):
                unavailable()
            elif a=="follow":
                if not connected(db,me,t):
                    drop("request",me,t)
                    put("request" if other.private else "follow",me,t)
            elif a=="remove_follower":
                drop("follow",t,me)
                drop("request",t,me)
            elif a=="unfollow":
                drop("request",me,t)
                drop("follow",me,t)
            elif connected(db,t,me,"request"):
                drop("request",t,me)
                if a=="accept":
                    put("follow",t,me)
            else:
                unavailable()
        else:
            entry=db.get(Item,t)
            if not entry:
                unavailable()
            if a=="remove":
                if user.role!="admin" and me!=entry.owner:
                    raise HTTPException(403)
                children=select(Item.id).where(Item.parent==t)
                db.execute(delete(Edge).where(or_(Edge.item==t, Edge.item.in_(children))))
                db.execute(delete(Item).where(Item.parent==t))
                db.delete(entry)
            elif a=="dismiss":
                if user.role!="admin":
                    raise HTTPException(403)
                db.execute(delete(Edge).where(Edge.item==t,Edge.action=="report"))
            else:
                if entry.kind=="message":
                    if a not in ("report","like","unlike") or entry.peer!=me or denied(db,me,entry.owner):
                        unavailable()
                    if a=="like" and not (connected(db,me,entry.owner) and connected(db,entry.owner,me)):
                        unavailable()
                elif entry.kind=="reply":
                    if a!="report" or denied(db,me,entry.owner):
                        unavailable()
                    visible(db,me,db.get(Item,entry.parent))
                else:
                    visible(db,me,entry)
                if a in ("unlike","unsave"):
                    drop(a[2:],me,t)
                elif entry.kind=="story" and a!="report":
                    raise HTTPException(422)
                else:
                    put(a,me,entry.owner,t)
        commit(db)
        return {"ok":True}
