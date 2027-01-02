import os
import secrets
import time

import pytest
from fastapi.testclient import TestClient

if not os.getenv("INTEGRATION"):
    os.environ.update(DEMO="1", DEMO_DB="sqlite:///test.db")
import main


@pytest.fixture(scope="module")
def api(tmp_path_factory):
    if main.demo:
        main.engine = main.create_engine(
            "sqlite:///" + str(tmp_path_factory.mktemp("data") / "test.db"),
            connect_args={"check_same_thread": False},
        )
    with TestClient(main.app) as client:
        yield client


def login(api, admin=False):
    email = (
        ("clinic@example.org" if main.demo else os.environ["ADMIN_EMAIL"])
        if admin
        else secrets.token_hex(5) + "@example.org"
    )
    password = (
        os.environ["ADMIN_PASSWORD"] if admin and not main.demo else "TryMYEAR2026!"
    )
    res = api.post(
        "/api/auth/" + ("login" if admin else "register"),
        json=dict(email=email, password=password),
    )
    assert res.is_success, res.text
    assert "token" not in res.json()
    assert "HttpOnly" in res.headers["set-cookie"]
    assert main.demo or "Secure" in res.headers["set-cookie"]
    api.cookies.clear()
    return {"Cookie": "myear=" + res.cookies["myear"]}


def test_room(api):
    data = api.post("/api/rooms").json()
    room = dict(room=data["room"])
    assert api.post("/api/qr", json=room).content.find(b"<svg") >= 0
    assert api.post(
        "/api/say", json=dict(**room, speaker="A", text=" नमस्ते ")
    ).is_success
    assert api.post("/api/read", json=room).json()[0]["text"] == "नमस्ते"
    assert api.post("/api/end", json=room).status_code == 403
    assert api.post(
        "/api/end", json=room, headers={"X-Owner": data["owner"]}
    ).is_success
    assert api.post("/api/read", json=room).status_code == 410
    assert not main.cache.exists("lines:" + room["room"])
    other = api.post("/api/rooms").json()["room"]
    main.cache.expire("room:" + other, 0)
    assert (
        api.post("/api/say", json=dict(room=other, speaker="A", text="hi")).status_code
        == 410
    )


def test_book(api):
    owner, a, b = login(api, True), login(api), login(api)
    slot = dict(
        provider="Test", service="Audiology + ISL", start=int(time.time()) + 600
    )
    assert api.post("/api/slots", headers=a, json=slot).status_code == 403
    sid = api.post("/api/slots", headers=owner, json=slot).json()["id"]
    path = f"/api/slots/{sid}"
    assert api.post(path + "/book", headers=a).is_success
    assert api.post(path + "/book", headers=b).status_code == 409
    assert api.post(path + "/cancel", headers=b).status_code == 409
    assert not any(s["id"] == sid for s in api.get("/api/slots", headers=b).json())
    assert any(
        s["id"] == sid and s["contact"]
        for s in api.get("/api/slots", headers=owner).json()
    )
    assert api.post(path + "/cancel", headers=a).is_success
    assert api.get("/api/metrics", headers=a).status_code == 403
    assert api.get("/api/metrics", headers=owner).is_success
    api.post("/api/logout", headers=a)
    assert api.get("/api/me", headers=a).status_code == 401


def test_board(api):
    staff = login(api, True)
    member = login(api)
    body = {"kind": "Job", "text": "Caption editor"}
    assert api.post("/api/posts", json=body, headers=member).status_code == 403
    pid = api.post("/api/posts", json=body, headers=staff).json()["id"]
    assert api.get("/api/posts", headers=member).json()[0]["text"] == body["text"]
    path = f"/api/posts/{pid}/remove"
    assert api.post(path, headers=member).status_code == 403
    assert api.post(path, headers=staff).is_success


def test_visit_access_and_signaling(api):
    provider, patient, other = login(api, True), login(api), login(api)
    sid = api.post(
        "/api/slots",
        headers=provider,
        json={
            "provider": "Nila",
            "service": "Audiology + ISL",
            "start": main.now() + 300,
        },
    ).json()["id"]
    url = f"/api/slots/{sid}"
    visit = f"/api/visits/{sid}/"

    def join(who, interpreter=False):
        return api.post(visit + "join", headers=who, json={"interpreter": interpreter})

    assert join(provider).status_code == 403
    assert api.post(url + "/book", headers=patient).is_success
    assert join(other).status_code == 403
    assert join(patient, True).status_code == 409
    assert api.post(visit + "interpreter", headers=patient, json={}).status_code == 403
    email = api.get("/api/me", headers=other).json()["email"]
    assert (
        api.post(
            visit + "interpreter", headers=provider, json={"email": email}
        ).status_code
        == 422
    )
    with main.Session(main.engine) as db:
        db.execute(
            main.update(main.User).where(main.User.email == email).values(role="staff")
        )
        db.commit()
    assert api.post(
        visit + "interpreter", headers=provider, json={"email": email}
    ).is_success
    a = join(provider, True).json()["peer"]
    b = join(patient, True).json()["peer"]
    assert join(other, True).json()["role"] == "Interpreter"
    assert join(patient, True).status_code == 409
    payload = {"peer": a, "target": b, "event": "offer", "data": "test"}
    assert api.post(visit + "signal", headers=patient, json=payload).status_code == 409
    assert api.post(visit + "signal", headers=provider, json=payload).is_success

    def poll():
        return api.post(visit + "poll", headers=patient, json={"peer": b})

    state = poll().json()
    assert len(state["peers"]) == 3
    assert state["signals"] == [{"peer": a, "event": "offer", "data": "test"}]
    assert not poll().json()["signals"]
    assert api.post(url + "/cancel", headers=patient).is_success
    assert poll().status_code == 403
    api.post(url + "/book", headers=patient).raise_for_status()
    assert poll().status_code == 409
    assert join(other).status_code == 403


def test_private_call(api):
    call = api.post("/api/calls").json()
    host, guest = ({"X-Call": call[k]} for k in ("host", "guest"))
    path = "/api/visits/0/join"
    body = {"interpreter": False}
    assert api.post(path, json=body).status_code == 410
    assert api.post(path, json=body, headers=host).json()["role"] == "Host"
    assert api.post(path, json=body, headers=guest).json()["role"] == "Guest"
    assert api.post(path, json=body, headers=guest).status_code == 409
    assert api.post("/api/visits/1/join", json=body, headers=guest).status_code == 401
    assert api.post("/api/calls/end", headers=guest).status_code == 403
    assert api.post("/api/calls/end", headers=host).is_success
    assert api.post(path, json=body, headers=guest).status_code == 410


def test_replay_and_privacy(api):
    owner, member = login(api, True), login(api)
    assert (
        api.post(
            "/api/logout", headers={**member, "Origin": "https://other.example"}
        ).status_code
        == 403
    )
    sid = api.post(
        "/api/slots",
        headers=owner,
        json={"provider": "Test", "service": "Audiology", "start": main.now() + 600},
    ).json()["id"]
    path = f"/api/slots/{sid}"
    retry = {**member, "Idempotency-Key": secrets.token_hex(16)}
    assert api.post(path + "/book", headers=retry).is_success
    assert api.post(path + "/book", headers=retry).is_success
    assert api.post(path + "/cancel", headers=retry).status_code == 409
    assert api.post(path + "/cancel", headers=member).is_success
    assert api.post(path + "/book", headers=retry).is_success
    assert not next(
        s for s in api.get("/api/slots", headers=member).json() if s["id"] == sid
    )["mine"]
    assert (
        "invalid-secret"
        not in api.post("/api/auth/login", json={"password": "invalid-secret"}).text
    )


def test_telemetry_and_rejections(api, capsys, monkeypatch):
    import json
    import re

    marker = "private-fixture"
    assert main.passwords.hash(marker).startswith("$argon2id$")
    response = api.post("/api/logout", headers={"origin": "https://outside.example"})
    assert response.status_code == 403
    assert response.headers["cache-control"] == "no-store"
    assert re.fullmatch("[0-9a-f]{32}", response.headers["x-request-id"])
    assert api.post("/api/posts", content=b"x" * 98305).status_code == 413
    api.get("/api/me?token=" + marker)
    monkeypatch.setattr(main, "unavailable_until", time.monotonic() + 10)
    assert api.get("/api/me").status_code == 503
    assert api.get("/api/config").status_code == 200
    lines = capsys.readouterr().out
    assert marker not in lines
    spans = [json.loads(line) for line in lines.splitlines() if line.startswith("{")]
    assert {s["status"] for s in spans} >= {200, 401, 403, 413, 503}
    assert all(set(s) == {"event", "trace", "span", "status", "route", "ms"} for s in spans)
    assert any(s["trace"] == response.headers["x-request-id"] for s in spans)


def test_schedule_pages_with_equal_dates(api):
    from sqlalchemy import event

    admin = login(api, True)
    instant = main.now() + 36000
    ids = set()
    for i in range(25):
        r = api.post("/api/slots", headers=admin, json={
            "provider": "Clinic " + str(i), "service": "Audiology", "start": instant,
        })
        assert r.is_success
        ids.add(r.json()["id"])
    sql = []

    def count(conn, cursor, statement, params, context, many):
        if "JOIN" in statement and "slots" in statement:
            sql.append(statement)

    event.listen(main.engine, "before_cursor_execute", count)
    try:
        cursor, found, pages = {}, [], 0
        while True:
            result = api.get("/api/slots", headers=admin, params=cursor)
            assert result.is_success and len(result.json()) <= 20
            found.extend(row["id"] for row in result.json())
            pages += 1
            if "x-next-cursor" not in result.headers:
                break
            cursor = {"after": result.headers["x-next-cursor"]}
            assert pages < 20
        assert len(sql) == pages and pages >= 2
        assert ids.issubset(found) and len(found) == len(set(found))
        assert api.get("/api/slots?after=invalid", headers=admin).status_code == 422
    finally:
        event.remove(main.engine, "before_cursor_execute", count)


def test_password_session_roundtrip(api, monkeypatch):
    # Separate rate bucket from the high-volume room/appointment fixtures.
    old_limit = main.limit
    monkeypatch.setattr(main, "limit", lambda req, group, count: old_limit(req, "roundtrip_" + group, count))
    api.cookies.clear()
    values = {"email": secrets.token_hex(10) + "@example.org", "password": secrets.token_urlsafe(25)}
    first = api.post("/api/auth/register", json=values)
    assert first.status_code == 200
    cookie = first.cookies["myear"]
    assert "HttpOnly" in first.headers["set-cookie"]
    assert "SameSite=lax" in first.headers["set-cookie"]
    assert main.demo or "Secure" in first.headers["set-cookie"]
    session = {"Cookie": "myear=" + cookie}
    assert api.get("/api/me", headers=session).json()["email"] == values["email"]
    assert api.post("/api/logout", headers=session).status_code == 200
    assert api.get("/api/me", headers=session).status_code == 401
    api.cookies.clear()
    assert api.post("/api/auth/login", json={**values, "password": "wrong-value-123"}).status_code == 401
    second = api.post("/api/auth/login", json=values)
    assert second.status_code == 200 and second.cookies["myear"] != cookie
    assert api.get("/api/me", headers={"Cookie":"myear=" + second.cookies["myear"]}).json()["admin"] is False
    api.cookies.clear()


def test_google_sessions(api, monkeypatch):
    import jwt
    from cryptography.hazmat.primitives.asymmetric import rsa
    from types import SimpleNamespace

    api.cookies.clear()
    client = "12345-test.apps.googleusercontent.com"
    email = secrets.token_hex(10) + "@example.org"
    sub = secrets.token_hex(12)
    monkeypatch.delenv("GOOGLE_CLIENT_ID", raising=False)
    assert not api.get("/api/config").json()["googleEnabled"]
    assert api.post("/api/google/start", json={"mode":"login"}).status_code == 503
    monkeypatch.setenv("GOOGLE_CLIENT_ID", client)
    assert api.get("/api/config").json()["googleEnabled"]
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(main.google_keys, "get_signing_key_from_jwt",
                        lambda _: SimpleNamespace(key=key.public_key()))
    def begin(session=""):
        api.cookies.clear()
        r = api.post("/api/google/start", json={"mode":"link" if session else "login"},
                     headers={"Cookie":session})
        assert r.is_success, r.text
        assert r.json()["clientId"] == client
        now = int(time.time())
        claims = dict(iss="https://accounts.google.com", sub=sub,
                      email=email, email_verified=True, nonce=r.json()["nonce"],
                      aud=client, iat=now, exp=now+600)
        headers = {"Cookie": "myear_google=" + r.cookies["myear_google"] +
                   ("; " + session if session else "")}
        return claims, headers
    def verify(claims, headers, signing_key=key):
        token = jwt.encode(claims, signing_key, algorithm="RS256", headers={"kid":"fixture"})
        r = api.post("/api/google/verify", json={"credential":token}, headers=headers)
        assert token not in r.text
        return r

    for invalid in [dict(aud="other"), dict(iss="https://invalid.example"),
                    dict(email_verified=False), dict(nonce="wrong"), dict(exp=1)]:
        claims, headers = begin()
        assert verify({**claims, **invalid}, headers).status_code == 401
    claims, headers = begin()
    assert verify(claims, headers, rsa.generate_private_key(public_exponent=65537, key_size=2048)).status_code == 401
    claims, headers = begin()
    result = verify(claims, headers)
    assert result.json() == {"signedIn":True}, result.text
    assert verify(claims, headers).status_code == 401
    session = {"Cookie":"myear=" + result.cookies["myear"]}
    profile = api.get("/api/me", headers=session).json()
    assert profile["googleLinked"] and profile["email"] == email and not profile["admin"]
    assert api.post("/api/logout", headers=session).is_success
    assert verify(*begin()).is_success
    api.cookies.clear()
    # An existing password account must first sign in and explicitly opt in.
    email = secrets.token_hex(10) + "@example.org"
    sub = secrets.token_hex(12)
    user = api.post("/api/auth/register", json={"email":email, "password":secrets.token_urlsafe(25)})
    assert user.is_success
    previous = "myear=" + user.cookies["myear"]
    assert verify(*begin()).status_code == 409
    claims, headers = begin(previous)
    assert verify({**claims, "email":"other@example.org"}, headers).status_code == 403
    result = verify(*begin(previous))
    assert result.is_success
    assert api.get("/api/me", headers={"Cookie":previous}).status_code == 401
    assert api.get("/api/me", headers={"Cookie":"myear=" + result.cookies["myear"]}).json()["googleLinked"]
    api.cookies.clear()


def test_private_learning_history(api, monkeypatch):
    old_limit = main.limit
    monkeypatch.setattr(main,"limit",lambda req,group,n:old_limit(req,"history_"+group,n))
    first, second = login(api), login(api)
    assert api.get("/api/progress").status_code == 401
    account = api.get("/api/progress", headers=first).json()
    data = dict(lessons=[0,1], signs=["SlORjr0kUM4"], speech={
        "history":[], "goal":10, "lang":"hi", "active":None})
    change = dict(owner=account["owner"], version=account["version"], data=data)
    saved = api.post("/api/progress", headers=first, json=change)
    assert saved.is_success, saved.text
    assert api.get("/api/progress", headers=first).json()["data"] == data
    assert api.post("/api/progress", headers=second, json=change).status_code == 403
    assert api.get("/api/progress", headers=second).json()["data"]["speech"] is None
    assert api.post("/api/progress", headers=first, json=change).status_code == 409
    change["version"] = saved.json()["version"]
    data["speech"] = None
    assert api.post("/api/progress", headers=first, json=change).is_success
    assert api.get("/api/progress", headers=first).json()["data"]["speech"] is None
    data["audio"] = "disallowed"
    assert api.post("/api/progress", headers=first, json=change).status_code == 422


def test_social_access(api, monkeypatch):
    import base64
    from io import BytesIO
    from PIL import Image

    old_limit = main.limit
    monkeypatch.setattr(main, "limit", lambda req, group, n: old_limit(req, "socialtest_"+group, n))
    a, b, c = login(api), login(api), login(api)
    base = "/api/social/"
    assert api.get(base+"me").status_code == 401
    assert api.get(base+"me", headers=a).json() == {"profile": None}
    assert api.get(base+"feed", headers=b).status_code == 403

    def profile(who, private=True):
        res = api.post(base+"profile", headers=who, json={"handle":"u"+secrets.token_hex(5), "private":private})
        assert res.is_success, res.text
        return res.json()["id"]

    def publish(who, kind, body, **fields):
        return api.post(base+"publish", headers=who, json=dict(kind=kind,body=body,**fields))

    def action(who, name, target):
        return api.post(base+"action", headers=who, json=dict(action=name,target=target))

    def read(who, view, target=0, **filters):
        res = api.get(base+"feed", headers=who, params=dict(view=view,target=target,**filters))
        assert res.is_success, res.text
        return res.json()

    aid, bid = profile(a), profile(b, False)
    profile(c)
    buf = BytesIO()
    Image.new("RGB", (10, 10), "blue").save(buf, format="PNG")
    data = base64.b64encode(buf.getvalue()).decode()
    assert publish(a, "clip", "Bad format", media="data:video/mp4;base64,"+data).status_code == 422
    post = publish(a, "post", "नमस्ते #hello", media="data:image/png;base64,"+data).json()["id"]
    media = base+"media/"+str(post)
    assert api.get(media, headers=b).status_code == 404
    assert read(b, "post", post) == []
    assert action(b, "follow", aid).is_success
    assert api.get(base+"people?view=requests", headers=a).json()[0]["id"] == bid
    assert read(b, "post", post) == []
    assert action(a, "accept", bid).is_success
    assert read(b, "following", q="#hello")[0]["id"] == post
    assert api.get(media, headers=b).headers["content-type"] == "image/webp"
    photo = "data:image/png;base64,"+data
    album = publish(a, "post", "First album", photos=[photo,photo]).json()["id"]
    assert read(b,"post",album)[0]["photoCount"] == 2
    second_photo = base+"media/"+str(album)+"?index=1"
    assert api.get(second_photo,headers=b).headers["content-type"]=="image/webp"
    assert api.get(second_photo,headers=c).status_code==404
    assert api.get(base+"media/"+str(album)+"?index=2",headers=a).status_code==404
    caption=dict(target=album,body="Updated album")
    assert api.post(base+"edit",headers=b,json=caption).status_code==404
    assert api.post(base+"edit",headers=a,json=caption).is_success
    assert read(b,"post",album)[0]["body"]=="Updated album"
    assert action(b, "like", post).is_success
    assert action(b, "save", post).is_success
    assert read(b, "saved")[0]["likes"] == 1
    reply = publish(b, "reply", "Hello", parent=post).json()["id"]
    assert read(a, "comments", post)[0]["id"] == reply
    assert api.get(base+"feed?view=comments&target="+str(post), headers=c).status_code == 404
    assert action(c, "remove", reply).status_code == 403
    assert action(b, "remove", reply).is_success
    assert publish(b, "message", "Private", peer=aid).status_code == 403
    assert action(a, "follow", bid).is_success
    check_social_extras(api,monkeypatch,a,b,c,bid)
    assert read(b,"recommended")[0]["reason"]=="You follow this creator"
    assert post not in [row["id"] for row in read(c,"recommended")]
    message = publish(b, "message", "Private", peer=aid).json()["id"]
    assert read(a, "chat", bid)[0]["id"] == message
    assert api.get(base+"inbox",headers=a).json()[0]["preview"]=="Private"
    assert api.get(base+"inbox",headers=b).json()[0]["sent"]
    assert api.get(base+"inbox",headers=c).json()==[]
    def seen(headers,mid):
        return api.post(base+"read/"+str(mid),headers=headers,json={})
    assert api.get(base+"me",headers=a).json()["unread"]==1
    assert api.get(base+"inbox",headers=a).json()[0]["unread"]==1
    assert api.get(base+"inbox",headers=b).json()[0]["unread"]==0
    def search_chat(who):
        return api.post(base+"messages/search",headers=who,json={"peer":bid,"q":"private"})
    assert search_chat(a).json()[0]["id"]==message
    assert search_chat(c).json()==[]
    assert seen(c,message).status_code==seen(b,message).status_code==404
    assert seen(a,post).status_code==404
    assert [p["id"] for p in api.get(base+"people?view=mutual",headers=a).json()]==[bid]
    assert action(c,"like",message).status_code==action(b,"like",message).status_code==404
    assert action(a,"like",message).is_success
    assert read(b,"chat",aid)[0]["likes"]==1
    assert "heart" in [e["action"] for e in api.get(base+"activity",headers=b).json()]
    assert action(a,"unlike",message).is_success
    assert action(a,"save",message).status_code==404
    later=publish(b,"message","Second",peer=aid).json()["id"]
    assert seen(a,later).is_success and seen(a,message).is_success
    assert api.get(base+"me",headers=a).json()["unread"]==0
    assert api.get(base+"inbox",headers=a).json()[0]["unread"]==0
    assert action(a,"remove_follower",bid).is_success
    assert action(a,"like",message).status_code==404
    assert api.get(second_photo,headers=b).status_code==404
    assert action(b,"follow",aid).is_success
    assert action(a,"accept",bid).is_success
    assert read(c, "chat", bid) == [] and read(c, "post", message) == []
    assert "message" in [e["action"] for e in api.get(base+"activity",headers=a).json()]
    assert action(a, "report", message).is_success
    assert api.get(base+"feed?view=reports",headers=c).status_code == 403
    assert action(c,"dismiss",message).status_code == 403
    story = publish(a, "story", "Today").json()["id"]
    assert read(b, "stories")[0]["id"] == story
    with main.engine.begin() as db:
        table = main.Base.metadata.tables["social_items"]
        db.execute(table.update().where(table.c.id==story).values(created=main.now()-86500))
    assert read(b, "stories") == []
    assert action(a, "block", bid).is_success
    assert seen(a,message).status_code==404
    assert search_chat(a).status_code==404
    assert action(a,"like",message).status_code==404
    assert api.get(second_photo,headers=b).status_code==404
    assert api.get(base+"inbox",headers=a).json()==[]
    assert api.get(base+"inbox",headers=b).json()==[]
    assert api.get(media, headers=b).status_code == 404
    assert read(b, "saved") == []
    assert api.get(base+"feed?view=chat&target="+str(aid), headers=b).status_code == 404
    assert action(b,"follow",aid).status_code == 404
    assert action(a,"unblock",bid).is_success
    assert read(b,"post",post) == []
    assert action(a,"remove",post).is_success


def test_account_recovery(api, monkeypatch):
    old = main.limit
    monkeypatch.setattr(main, "limit", lambda req, group, n: old(req, "restore_"+group, n))
    email = secrets.token_hex(10) + "@example.org"
    password = secrets.token_urlsafe(24)
    credentials = dict(email=email, password=password)
    def authenticate(action, values):
        result = api.post("/api/auth/"+action, json=values)
        api.cookies.clear()
        return result
    first = authenticate("register", credentials)
    second = authenticate("login", credentials)
    headers = {"Cookie": "myear="+first.cookies["myear"]}
    other = {"Cookie": "myear="+second.cookies["myear"]}
    progress = api.get("/api/progress",headers=headers).json()
    progress.pop("updated")
    progress["data"]["lessons"] = [1,2]
    assert api.post("/api/progress", json=progress,headers=headers).is_success
    issue = "/api/recovery/issue"
    reset = "/api/recovery/reset"
    assert api.post(issue,json=dict(password=password)).status_code == 401
    assert api.post(issue,headers=headers,json=dict(password=password+"x")).status_code == 403
    def generate():
        res = api.post(issue,headers=headers,json=dict(password=password))
        assert res.headers["cache-control"] == "no-store"
        return res.json()["code"]
    previous = generate()
    code = generate()
    data = dict(email=email, password=secrets.token_urlsafe(22), code=code)
    assert api.post(reset,json={**data,"code":previous}).status_code == 400
    assert api.post(reset,json={**data,"email":"other@example.org"}).status_code == 400
    with monkeypatch.context() as patch:
        expired = main.now()+366*86400
        patch.setattr(main,"now",lambda:expired)
        assert api.post(reset,json=data).status_code == 400
    assert api.post(reset,json=data).is_success
    assert api.post(reset,json=data).status_code == 400
    for old_login in (headers,other):
        assert not api.get("/api/config",headers=old_login).json()["signedIn"]
        assert api.get("/api/progress",headers=old_login).status_code == 401
    assert authenticate("login", credentials).status_code == 401
    data.pop("code")
    fresh = authenticate("login",data)
    assert fresh.is_success
    new_login = {"Cookie":"myear="+fresh.cookies["myear"]}
    assert api.get("/api/progress",headers=new_login).json()["data"]["lessons"] == [1,2]



def test_readiness(api,monkeypatch):
    res=api.get("/api/ready")
    assert res.status_code==200 and res.json()=={"ready":True}
    assert res.headers["cache-control"]=="no-store"
    def offline():
        raise RuntimeError("private state")
    monkeypatch.setattr(main.cache,"ping",offline)
    res=api.get("/api/ready")
    assert res.status_code==503 and "private state" not in res.text


def check_social_extras(api,monkeypatch,a,b,c,bid):
    import social_plus
    base="/api/social/"
    def post(who,path,**data):
        return api.post(base+path,json=data,headers=who)
    def get(who,path):
        return api.get(base+path,headers=who)
    handle=get(b,"me").json()["profile"]["handle"]
    assert post(c,"groups",handles=[handle],name="Room").status_code==403
    assert post(b,"push",endpoint="https://fcm.googleapis.com.example.org/foo",enabled=True).status_code==422
    assert post(b,"push",endpoint="https://localhost/unsafe",enabled=True).status_code==422
    key=post(b,"push/key").json()["key"]
    assert len(key)==87 and key==post(a,"push/key").json()["key"]
    calls=[]
    def send(url,**kwargs):
        assert kwargs["content"]==b"" and kwargs["follow_redirects"] is False
        assert kwargs["headers"]["Authorization"].endswith("k="+key)
        calls.append(url)
        return type("Gone",(),{"status_code":410})()
    monkeypatch.setattr(social_plus.httpx,"post",send)
    url="https://fcm.googleapis.com/fcm/send/test-"+secrets.token_hex(8)
    assert post(b,"push",endpoint=url,enabled=True).is_success
    assert post(a,"push",endpoint=url,enabled=False).status_code==409
    g="groups/"+str(post(a,"groups",name="Private",handles=["@"+handle]).json()["id"])
    assert calls==[url]
    assert not get(b,"groups").json()[0]["joined"]
    assert get(b,g).status_code==403 and get(c,g).status_code==404
    assert post(c,g,action="join").status_code==404
    assert post(b,g,action="send",body="No").status_code==403
    assert post(b,g,action="join").is_success
    assert post(a,g,action="send",body="Welcome").is_success
    assert calls==[url]
    assert get(b,g).json()["messages"][0]["body"]=="Welcome"
    assert post(b,g,action="delete").status_code==403
    assert post(a,g,action="remove",member=bid).is_success
    assert get(b,g).status_code==404
    assert post(a,g,action="delete").is_success and get(a,g).status_code==404
    sid=post(a,"live",title="Practice").json()["id"]
    path=f"live/{sid}"
    assert get(b,"live").json()[0]["id"]==sid
    assert not get(c,"live").json()
    assert post(c,path,action="watch").status_code==404
    seat=post(b,path,action="watch").json()["seat"]
    assert post(b,path,action="end").status_code==403
    assert post(a,path,action="poll").json()["audience"][0]["handle"]==handle
    assert post(b,path,action="offer",seat=seat,sdp="v=0\r\ntest").status_code==403
    assert post(a,path,action="offer",seat=seat,sdp="v=0\r\noffer").is_success
    assert post(b,path,action="poll",seat=seat).json()["offer"]=="v=0\r\noffer\r\n"
    assert post(b,path,action="answer",seat=seat,sdp="v=0\r\nanswer").is_success
    assert post(a,path,action="poll").json()["audience"][0]["answer"]=="v=0\r\nanswer\r\n"
    assert post(b,path,action="leave",seat=seat).is_success
    assert post(a,path,action="poll").json()["audience"]==[]
    assert post(a,path,action="end").is_success
    assert post(b,path,action="watch").status_code==404
