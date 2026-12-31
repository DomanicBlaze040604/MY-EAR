"""Exercise all five snapshot sections using an isolated CI PostgreSQL service."""
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ops"))
from restore_drill import restore

fixture = {
    "progress": [{"owner":8, "version":"fixture", "data":"{}", "updated":10}],
    "users": [{"id": 8, "email": "exercise@example.invalid", "password": "disabled",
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
print("Fictional database restored with links, sequences and empty cache verified.")
