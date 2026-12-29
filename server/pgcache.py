"""Shared short-lived state for the Supabase deployment without a Redis add-on."""

import json

from sqlalchemy import text


class PostgresCache:
    def __init__(self, engine):
        self.engine = engine

    def ping(self):
        with self.engine.connect() as conn:
            conn.execute(text("select 1 from myear.cache limit 1"))

    def get(self, key):
        return self.mget([key])[0]

    def mget(self, keys):
        with self.engine.connect() as conn:
            values = dict(
                conn.execute(
                    text(
                        "select key,value from myear.cache where key = any(:keys) and expires > now()"
                    ),
                    {"keys": keys},
                ).all()
            )
        return [values.get(k) for k in keys]

    def exists(self, key):
        return self.get(key) is not None

    def getdel(self, key):
        with self.engine.begin() as conn:
            return conn.scalar(
                text(
                    "delete from myear.cache where key=:key and expires>now() returning value"
                ),
                {"key": key},
            )

    def delete(self, *keys):
        with self.engine.begin() as conn:
            conn.execute(
                text("delete from myear.cache where key=any(:keys)"),
                {"keys": list(keys)},
            )

    def setex(self, key, ttl, value):
        return self.set(key, value, ex=ttl)

    def set(self, key, value, ex, nx=False):
        with self.engine.begin() as conn:
            return (
                conn.execute(
                    text("""
                insert into myear.cache values (:key,:value,now()+:ttl * interval '1 second')
                on conflict(key) do update set value=excluded.value, expires=excluded.expires
                where not :nx or myear.cache.expires <= now()
            """),
                    dict(key=key, value=str(value), ttl=ex, nx=nx),
                ).rowcount
                == 1
            )

    def expire(self, key, ttl):
        with self.engine.begin() as conn:
            conn.execute(
                text(
                    "update myear.cache set expires=now()+:ttl * interval '1 second' where key=:key"
                ),
                dict(key=key, ttl=ttl),
            )

    def increment(self, key):
        with self.engine.begin() as conn:
            return int(
                conn.scalar(
                    text("""
                insert into myear.cache values (:key,'1',now()+interval '65 seconds')
                on conflict(key) do update set value=(myear.cache.value::int+1)::text
                returning value
            """),
                    dict(key=key),
                )
            )

    def lrange(self, key, start, end):
        return json.loads(self.get(key) or "[]")[start : end + 1 if end != -1 else None]

    def append(self, key, item, cap, room=None):
        # Serialize concurrent writers even when a queue doesn't exist yet.
        with self.engine.begin() as conn:
            expiry = conn.scalar(
                text(
                    "select expires from myear.cache where key=:room and expires>now() for update"
                    if room
                    else "select now()+interval '20 seconds'"
                ),
                dict(room=room),
            )
            if not expiry:
                return False
            conn.execute(
                text("select pg_advisory_xact_lock(hashtextextended(:key,0))"),
                dict(key=key),
            )
            existing = conn.scalar(
                text(
                    "select value from myear.cache where key=:key and expires>now() for update"
                ),
                dict(key=key),
            )
            items = json.loads(existing or "[]")
            items.append(item)
            conn.execute(
                text("""
                insert into myear.cache values (:key,:value,:expiry)
                on conflict(key) do update set value=excluded.value, expires=excluded.expires
            """),
                dict(key=key, value=json.dumps(items[-cap:]), expiry=expiry),
            )
            return True

    def poll(self, seat, peer, queue, leave):
        with self.engine.begin() as conn:
            cmd = (
                "delete from myear.cache"
                if leave
                else "update myear.cache set expires=now()+interval '15 seconds'"
            )
            if not conn.execute(
                text(cmd + " where key=:seat and value=:peer and expires>now()"),
                dict(seat=seat, peer=peer),
            ).rowcount:
                return None
            messages = conn.scalar(
                text(
                    "delete from myear.cache where key=:queue and expires>now() returning value"
                ),
                dict(queue=queue),
            )
            return json.loads(messages or "[]")
