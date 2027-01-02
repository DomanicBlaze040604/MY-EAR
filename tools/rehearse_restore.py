"""Exercise all snapshot sections using an isolated CI PostgreSQL service."""
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ops"))
from restore_drill import restore

fixture = {
    "social_reads": [{"reader":8,"sender":7,"through_id":4}],
    "circles": [{"id":1,"owner":8,"name":"Practice","created":10}],
    "circle_members": [{"circle":1,"member":8,"accepted":True}],
    "circle_messages": [{"id":2,"circle":1,"author":8,"body":"Hello","created":12}],
    "profiles": [{"owner":7,"handle":"sender","bio":"","private":True,"created":9},
                 {"owner":8,"handle":"exercise","bio":"","private":True,"created":10}],
    "social_items": [{"id":4,"owner":7,"kind":"message","body":"Practice example","mime":None,"media":None,
                      "parent":None,"peer":8,"created":10},
                     {"id":5,"owner":8,"kind":"post","body":"practice","mime":None,"media":None,
                      "parent":None,"peer":None,"created":10}],
    "social_edges": [{"key":"save:8:5","owner":8,"peer":8,"action":"save","item":5,"created":11}],
    "progress": [{"owner":8, "version":"fixture", "data":"{}", "updated":10}],
    "users": [{"id": 7, "email":"sender@example.invalid", "password":"disabled", "role":"member"},
              {"id": 8, "email": "exercise@example.invalid", "password": "disabled",
               "role": "staff"}],
    "passkeys": [{"id": "demo", "owner": 8, "public_key": "test", "counter": 1}],
    "slots": [{"id": 4, "owner": 8, "provider": "exercise", "service": "check",
               "start": 10, "patient": None}],
    "visits": [{"slot": 4, "key": "exercise", "interpreter": 8}],
    "posts": [{"id": 3, "kind": "discussion", "text": "exercise", "created": 1, "owner": 8}],
}
archive = json.dumps({"format": "myear-v1", "taken_at": datetime.now(timezone.utc).isoformat(),
                      "payload": fixture})
with psycopg.connect(host="127.0.0.1", user="postgres", dbname="myear_restore_fixture") as db:
    restore(db, archive)
    assert db.execute("""
        SELECT p.handle,i.body,e.action,nextval('myear.social_items_id_seq')
        FROM myear.profiles p JOIN myear.social_items i ON p.owner=i.owner
        JOIN myear.social_edges e ON e.item=i.id
    """).fetchone() == ("exercise","practice","save",6)
    assert db.execute("SELECT owner,version FROM myear.progress").fetchall() == [(8,"fixture")]
    assert db.execute("""
        SELECT u.id, k.id, s.id, v.slot, p.id FROM myear.users u
        JOIN myear.passkeys k ON u.id=k.owner
        JOIN myear.slots s ON u.id=s.owner
        JOIN myear.visits v ON v.slot=s.id
        JOIN myear.posts p ON p.owner=u.id
    """).fetchall() == [(8, "demo", 4, 4, 3)]
    assert db.execute("""
        SELECT nextval('myear.users_id_seq'), nextval('myear.slots_id_seq'),
               nextval('myear.posts_id_seq'), (SELECT count(*) FROM myear.cache)
    """).fetchone() == (9, 5, 4, 0)

    assert db.execute("SELECT body FROM myear.circle_messages WHERE circle=1").fetchone()==("Hello",)
    assert db.execute("SELECT reader,sender,through_id FROM myear.social_reads").fetchall()==[(8,7,4)]
    with db.transaction():
        db.execute("set local role myear_runtime")
        assert db.execute("""
            insert into myear.social_reads(reader,sender,through_id) values (8,7,6)
            on conflict(reader,sender) do update set through_id=6
            where myear.social_reads.through_id<6 returning through_id
        """).fetchone()==(6,)
        db.execute("reset role")
print("Fictional database restored with links, groups, read markers, sequences and empty cache verified.")
