"""Private group threads, one-way WebRTC broadcasts and opt-in browser alerts."""
import base64
import json
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

import httpx
import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import BackgroundTasks, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, UniqueConstraint, delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from typing import Literal


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class NewGroup(Input):
    name: str = Field(min_length=1, max_length=64)
    handles: list[str] = Field(min_length=1, max_length=15)


class GroupChange(Input):
    action: Literal["join", "leave", "remove", "send", "delete"]
    member: int = Field(0, ge=0, le=2147483647)
    body: str = Field("", max_length=1000)


class StreamTitle(Input):
    title: str = Field(min_length=1, max_length=80)


class StreamRequest(Input):
    action: Literal["watch","poll","offer","answer","leave","end"]
    seat: int = Field(0, ge=0, le=2147483647)
    sdp: str = Field("", max_length=32768)


class PushInput(Input):
    endpoint: str = Field(max_length=1500)
    enabled: bool


def push_origin(endpoint):
    # A subscription URL is user input. Never follow redirects or allow arbitrary hosts.
    if not re.fullmatch(r"https://(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)/(?:[A-Za-z0-9_:.~%+=/-]+)", endpoint):
        raise HTTPException(422,"Unsupported push service.")
    return "https://" + urlsplit(endpoint).hostname


def public_key(private):
    public = private.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return base64.urlsafe_b64encode(public).decode().rstrip("=")


def deliver(endpoint, pem):
    # RFC 8030 zero-length notification. The worker supplies generic local copy.
    try:
        claims = dict(aud=push_origin(endpoint), exp=int(time.time())+600,
                      sub="https://my-ear-access.vercel.app/")
        key = serialization.load_pem_private_key(pem.encode(), password=None)
        token = jwt.encode(claims, key, algorithm="ES256")
        auth = f"vapid t={token}, k={public_key(key)}"
        response = httpx.post(endpoint, content=b"", headers={"Authorization":auth,"TTL":"180"},
                              timeout=4, follow_redirects=False)
        return response.status_code
    except Exception:
        return None


def install_extras(app, Base, current, session, limit, now, Profile, Edge, profile, denied, hidden, commit):
    class Circle(Base):
        __tablename__ = "circles"
        id = Column(Integer, primary_key=True)
        owner = Column(ForeignKey("profiles.owner",ondelete="CASCADE"),nullable=False)
        name = Column(String,nullable=False)
        created = Column(Integer,nullable=False)

    class Member(Base):
        __tablename__ = "circle_members"
        circle = Column(ForeignKey("circles.id",ondelete="CASCADE"),primary_key=True)
        member = Column(ForeignKey("profiles.owner",ondelete="CASCADE"),primary_key=True)
        accepted = Column(Boolean,nullable=False)

    class Message(Base):
        __tablename__ = "circle_messages"
        id = Column(Integer,primary_key=True)
        circle = Column(ForeignKey("circles.id",ondelete="CASCADE"),nullable=False)
        author = Column(ForeignKey("profiles.owner",ondelete="CASCADE"),nullable=False)
        body = Column(String,nullable=False)
        created = Column(Integer,nullable=False)

    class Stream(Base):
        __tablename__ = "broadcasts"
        id = Column(Integer,primary_key=True)
        owner = Column(ForeignKey("profiles.owner",ondelete="CASCADE"),unique=True,nullable=False)
        title = Column(String,nullable=False)
        expires = Column(Integer,nullable=False)

    class Seat(Base):
        __tablename__ = "audience"
        __table_args__=(UniqueConstraint("stream","viewer"),)
        id = Column(Integer,primary_key=True)
        stream = Column(ForeignKey("broadcasts.id",ondelete="CASCADE"),nullable=False)
        viewer = Column(ForeignKey("profiles.owner",ondelete="CASCADE"),nullable=False)
        expires = Column(Integer,nullable=False)
        offer = Column(String)
        answer = Column(String)

    class Key(Base):
        __tablename__="push_keys"
        id=Column(Integer,primary_key=True)
        pem=Column(String,nullable=False)

    class Device(Base):
        __tablename__="push_devices"
        endpoint=Column(String,primary_key=True)
        owner=Column(ForeignKey("profiles.owner",ondelete="CASCADE"),nullable=False)

    def send_updates(owners):
        for db in session():
            devices=list(db.scalars(select(Device.endpoint).where(Device.owner.in_(owners)).limit(48)))
            if not devices:
                return
            signing=db.get(Key,1)
            if not signing:
                return
            pem=signing.pem
            db.close()
            with ThreadPoolExecutor(max_workers=6) as pool:
                results=pool.map(lambda url: deliver(url,pem),devices)
                expired=[url for url,status in zip(devices,results) if status in (404,410)]
            if expired:
                db.execute(delete(Device).where(Device.endpoint.in_(expired)))
                db.commit()

    @app.post("/api/social/push/key")
    def push_key(request:Request,user=Depends(current),db:Session=Depends(session)):
        profile(db,user)
        limit(request,"push-config",20)
        k=db.get(Key,1)
        if not k:
            private=ec.generate_private_key(ec.SECP256R1())
            pem=private.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,
                                      serialization.NoEncryption()).decode()
            db.add(Key(id=1,pem=pem))
            try:
                db.commit()
            except IntegrityError:
                db.rollback()
            k=db.get(Key,1)
        return {"key":public_key(serialization.load_pem_private_key(k.pem.encode(),password=None))}

    @app.post("/api/social/push")
    def push_settings(body:PushInput,request:Request,user=Depends(current),db:Session=Depends(session)):
        me=profile(db,user)
        limit(request,"push-config",20)
        push_origin(body.endpoint)
        device=db.get(Device,body.endpoint)
        if device and device.owner!=me:
            raise HTTPException(409,"Unsubscribe the previous account in this browser first.")
        if body.enabled and not device:
            if db.scalar(select(func.count()).select_from(Device).where(Device.owner==me))>=3:
                raise HTTPException(409,"Remove an existing device first.")
            db.add(Device(owner=me,endpoint=body.endpoint))
        elif not body.enabled and device:
            db.delete(device)
        commit(db)
        return {"enabled":body.enabled}

    @app.get("/api/social/groups")
    def groups(before:int=Query(2147483647,gt=0,le=2147483647),user=Depends(current),db:Session=Depends(session)):
        me=profile(db,user)
        rows=db.execute(select(Circle,Member.accepted,Profile.handle)
            .join(Member,Member.circle==Circle.id).join(Profile,Profile.owner==Circle.owner)
            .where(Member.member==me,Circle.id<before,Circle.owner.not_in(hidden(me)))
            .order_by(Circle.id.desc()).limit(30))
        return [dict(id=g.id,name=g.name,joined=joined,host=handle,own=g.owner==me) for g,joined,handle in rows]

    @app.post("/api/social/groups")
    def create(body:NewGroup,request:Request,bg:BackgroundTasks,user=Depends(current),db:Session=Depends(session)):
        me=profile(db,user)
        limit(request,"group-create",10)
        handles={s.strip().lower().lstrip("@") for s in body.handles}
        invites=set(db.scalars(select(Profile.owner).where(Profile.handle.in_(handles),
            Profile.owner!=me,Profile.owner.not_in(hidden(me)),
            Profile.owner.in_(select(Edge.peer).where(Edge.owner==me,Edge.action=="follow")),
            Profile.owner.in_(select(Edge.owner).where(Edge.peer==me,Edge.action=="follow")))))
        if len(invites)!=len(handles):
            raise HTTPException(403,"Use mutual followers’ handles, excluding yourself.")
        group=Circle(owner=me,name=body.name,created=now())
        db.add(group)
        db.flush()
        for person in invites|{me}:
            db.add(Member(circle=group.id,member=person,accepted=person==me))
        commit(db)
        bg.add_task(send_updates,list(invites))
        return {"id":group.id}

    def membership(db,me,gid,lock=False):
        if not 0<gid<=2147483647:
            raise HTTPException(404)
        group=db.get(Circle,gid,with_for_update=lock)
        member=db.get(Member,(gid,me))
        if not group or not member or denied(db,me,group.owner):
            raise HTTPException(404,"Group unavailable.")
        return group,member

    @app.get("/api/social/groups/{gid}")
    def history(gid:int,before:int=Query(2147483647,gt=0,le=2147483647),user=Depends(current),db:Session=Depends(session)):
        me=profile(db,user)
        group,member=membership(db,me,gid)
        if not member.accepted:
            raise HTTPException(403,"Accept the invitation first.")
        users=db.execute(select(Member,Profile.handle).join(Profile,Member.member==Profile.owner)
            .where(Member.circle==gid,Member.member.not_in(hidden(me))))
        rows=db.execute(select(Message,Profile.handle).join(Profile,Message.author==Profile.owner)
            .where(Message.circle==gid,Message.id<before,Message.author.not_in(hidden(me)))
            .order_by(Message.id.desc()).limit(40))
        return dict(name=group.name,own=group.owner==me,
            members=[dict(id=m.member,handle=h,joined=m.accepted) for m,h in users],
            messages=[dict(id=m.id,body=m.body,author=h,created=m.created) for m,h in rows])

    @app.post("/api/social/groups/{gid}")
    def update_group(gid:int,body:GroupChange,request:Request,bg:BackgroundTasks,user=Depends(current),db:Session=Depends(session)):
        me=profile(db,user)
        limit(request,"group-update",45)
        group,m=membership(db,me,gid,True)
        if body.action=="join":
            m.accepted=True
        elif body.action=="leave" and group.owner!=me:
            db.delete(m)
        elif body.action=="delete" and group.owner==me:
            db.execute(delete(Message).where(Message.circle==gid))
            db.execute(delete(Member).where(Member.circle==gid))
            db.delete(group)
        elif body.action=="remove" and group.owner==me and body.member!=me:
            db.execute(delete(Member).where(Member.circle==gid,Member.member==body.member))
        elif body.action=="send" and m.accepted and body.body:
            db.add(Message(circle=gid,author=me,body=body.body,created=now()))
            peers=list(db.scalars(select(Member.member).where(Member.circle==gid,Member.accepted,
                Member.member!=me,Member.member.not_in(hidden(me)),Member.member.not_in(hidden(group.owner)))))
            if peers:
                bg.add_task(send_updates,peers)
        else:
            raise HTTPException(403,"Action unavailable.")
        commit(db)
        return {"ok":True}

    def followers(owner):
        return select(Edge.owner).where(Edge.action=="follow", Edge.peer==owner,
                                        Edge.owner.not_in(hidden(owner)))

    def ice():
        return json.loads(os.getenv("CALL_ICE_SERVERS","[]"))

    @app.get("/api/social/live")
    def active(user=Depends(current), db:Session=Depends(session)):
        me=profile(db,user)
        rows=db.execute(select(Stream,Profile.handle).join(Profile,Profile.owner==Stream.owner)
            .where(Stream.expires>now(), Stream.owner.not_in(hidden(me)),
                   Stream.owner.in_(select(Edge.peer).where(Edge.owner==me, Edge.action=="follow")))
            .order_by(Stream.id.desc()).limit(50))
        return [dict(id=s.id,title=s.title,host=h) for s,h in rows]

    @app.post("/api/social/live")
    def start(body:StreamTitle,request:Request,user=Depends(current),db:Session=Depends(session)):
        me=profile(db,user)
        limit(request,"broadcast-start",6)
        db.execute(delete(Stream).where(Stream.owner==me,Stream.expires<=now()))
        if db.scalar(select(Stream.id).where(Stream.owner==me)):
            raise HTTPException(409,"End your other broadcast or wait 45 seconds after closing it.")
        stream=Stream(owner=me,title=body.title,expires=now()+45)
        db.add(stream)
        commit(db)
        return dict(id=stream.id,iceServers=ice())

    @app.post("/api/social/live/{sid}")
    def signal(sid:int,body:StreamRequest,request:Request,user=Depends(current),db:Session=Depends(session)):
        me=profile(db,user)
        limit(request,f"broadcast-{me}",90)
        if not 0<sid<=2147483647:
            raise HTTPException(404)
        stream=db.get(Stream,sid,with_for_update=True)
        ts=now()
        if not stream or stream.expires<=ts:
            raise HTTPException(404,"Broadcast ended.")
        host=stream.owner==me
        if body.action!="poll" and host!=(body.action in ("end","offer")):
            raise HTTPException(403,"Action unavailable.")
        allowed=followers(stream.owner)
        if not host and not db.scalar(allowed.where(Edge.owner==me)):
            raise HTTPException(404,"Broadcast unavailable.")
        db.execute(delete(Seat).where(Seat.stream==sid,
            (Seat.expires<=ts) | Seat.viewer.not_in(allowed)).execution_options(synchronize_session=False))
        if body.action in ("offer","answer") and not body.sdp.startswith("v=0\r\n"):
            raise HTTPException(422,"Invalid media description.")
        result={}
        if body.action=="end":
            db.execute(delete(Seat).where(Seat.stream==sid))
            db.delete(stream)
        elif host and body.action=="poll":
            stream.expires=ts+45
            seats=db.execute(select(Seat,Profile.handle).join(Profile,Seat.viewer==Profile.owner)
                .where(Seat.stream==sid).order_by(Seat.id))
            result["audience"]=[dict(id=s.id,handle=h,offered=bool(s.offer),answer=s.answer) for s,h in seats]
        elif body.action=="watch":
            if db.scalar(select(Seat.id).where(Seat.stream==sid,Seat.viewer==me)):
                raise HTTPException(409,"Already watching. Close the other tab and wait 45 seconds.")
            if db.scalar(select(func.count()).select_from(Seat).where(Seat.stream==sid))>=4:
                raise HTTPException(409,"All four viewer places are taken.")
            seat=Seat(stream=sid,viewer=me,expires=ts+45)
            db.add(seat)
            db.flush()
            result=dict(seat=seat.id,iceServers=ice())
        else:
            seat=db.get(Seat,body.seat)
            if not seat or seat.stream!=sid or (not host and seat.viewer!=me):
                raise HTTPException(404,"Viewer disconnected.")
            if body.action=="leave":
                db.delete(seat)
            elif body.action=="poll":
                seat.expires=ts+45
                result["offer"]=seat.offer
            elif body.action=="offer" and not seat.offer:
                seat.offer=body.sdp+"\r\n"
            elif body.action=="answer" and seat.offer and not seat.answer:
                seat.answer=body.sdp+"\r\n"
            else:
                raise HTTPException(409,"Media description already set or out of order.")
        commit(db)
        return result

    return send_updates
