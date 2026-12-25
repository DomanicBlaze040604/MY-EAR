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
    return {"Authorization": "Bearer " + res.json()["token"]}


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
