"""Rehearse a logical restore in a fresh, isolated PostgreSQL database."""
from pathlib import Path
import sys

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb

from hosted_backup import COLUMNS, verify


def restore(db, archive):
    payload = verify(archive)
    if not db.info.dbname.startswith("myear_restore_"):
        raise ValueError("use a dedicated restore database")
    # CREATE SCHEMA fails on any previously provisioned MY-EAR database.
    # Use a new, isolated cluster where these roles do not already exist.
    with db.transaction():
        db.execute("CREATE ROLE anon NOLOGIN")
        db.execute("CREATE ROLE authenticated NOLOGIN")
        db.execute(Path(__file__).with_name("supabase.sql").read_text())
        db.execute(Path(__file__).with_name("booking.sql").read_text())
        db.execute(Path(__file__).with_name("progress.sql").read_text())
        db.execute(Path(__file__).with_name("social.sql").read_text())
        db.execute(Path(__file__).with_name("social_plus.sql").read_text())
        db.execute(Path(__file__).with_name("account_recovery.sql").read_text())
        db.execute(Path(__file__).with_name("social_reads.sql").read_text())
        for name in COLUMNS:
            if name not in payload:
                continue
            table = sql.Identifier("myear", name)
            rows = db.execute(sql.SQL(
                "INSERT INTO {} SELECT * FROM jsonb_populate_recordset(NULL::{}, %s)"
            ).format(table, table), [Jsonb(payload[name])])
            if rows.rowcount != len(payload[name]):
                raise ValueError("unexpected row count")
            if name in ("users", "slots", "posts", "social_items", "circles", "circle_messages"):
                db.execute(sql.SQL(
                    "SELECT setval(pg_get_serial_sequence(%s, 'id'), "
                    "coalesce(max(id), 1), count(*) > 0) FROM {}"
                ).format(table), ["myear." + name])


if __name__ == "__main__":
    try:
        with psycopg.connect(host="127.0.0.1", connect_timeout=5) as connection:
            restore(connection, sys.stdin.buffer.read())
        print("Isolated restore completed. Keep this database offline.")
    except Exception as error:
        sys.exit("Restore failed: " + type(error).__name__)
