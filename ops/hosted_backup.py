"""Export one fresh recovery point to an encrypted file or an operator's own Gmail."""
import argparse
from datetime import datetime, timezone, timedelta
from email.message import EmailMessage
import json
import os
from pathlib import Path
import re
import smtplib
import ssl
import subprocess
import sys

import psycopg

COLUMNS = {
    "users": "id email password role",
    "passkeys": "id owner public_key counter",
    "slots": "id owner provider service start patient",
    "visits": "slot key interpreter",
    "posts": "id owner kind text created",
    "progress": "owner version data updated",
    "profiles": "owner handle bio private created",
    "circles": "id owner name created",
    "circle_members": "circle member accepted",
    "circle_messages": "id circle author body created",
    "social_items": "id owner kind body mime media peer parent created",
    "social_reads": "reader sender through_id",
    "social_edges": "key owner peer action item created",
}
MAX_EMAIL = 16 * 1024 * 1024


def validate(payload):
    before_inbox = set(COLUMNS) - {"social_reads"}
    before_groups = before_inbox - {"circles","circle_members","circle_messages"}
    before_social = before_groups - {"profiles", "social_items", "social_edges"}
    if not isinstance(payload, dict) or set(payload) not in [set(COLUMNS), before_inbox, before_groups, before_social, before_social - {"progress"}]:
        raise ValueError("unexpected snapshot")
    for name, keys in COLUMNS.items():
        rows = payload.get(name, [])
        fields = set(keys.split())
        allowed = [fields, fields | {"google_subject"}] if name == "users" else [fields]
        if not isinstance(rows, list) or any(
            not isinstance(row, dict) or row.keys() not in allowed for row in rows
        ):
            raise ValueError("unexpected rows")


def latest():
    # Dedicated libpq service, independent of the app's DATABASE_URL.
    with psycopg.connect(service="myear_backup", sslmode="verify-full",
                         connect_timeout=10, prepare_threshold=None) as db:
        db.execute("SET TRANSACTION READ ONLY")
        db.execute("SET LOCAL statement_timeout = '20s'")
        row = db.execute(
            "SELECT taken_at, payload FROM myear_recovery.snapshots "
            "ORDER BY taken_at DESC LIMIT 1"
        ).fetchone()
    if not row:
        raise ValueError("no snapshot")
    return row


def encrypt(taken_at, payload, recipient):
    if not re.fullmatch(r"[a-fA-F0-9]{40}", recipient):
        raise ValueError("use the full fingerprint")
    age = datetime.now(timezone.utc) - taken_at
    if not timedelta(0) <= age < timedelta(hours=26):
        raise ValueError("snapshot outside freshness window")
    validate(payload)
    data = json.dumps({"format": "myear-v1", "taken_at": taken_at.isoformat(),
                       "payload": payload}, ensure_ascii=False).encode()
    result = subprocess.run([
        "gpg", "--no-options", "--batch", "--no-tty", "--no-auto-key-locate",
        "--trust-model", "always", "--recipient", recipient, "--encrypt"
    ], input=data, capture_output=True, check=True, timeout=90)
    if not result.stdout:
        raise ValueError("empty archive")
    return result.stdout


def verify(data):
    archive = json.loads(data)
    if archive["format"] != "myear-v1" or not datetime.fromisoformat(archive["taken_at"]).tzinfo:
        raise ValueError("invalid archive")
    validate(archive["payload"])
    return archive["payload"]


def deliver(ciphertext, mailbox, password_file):
    if not re.fullmatch(r"[A-Za-z0-9.]+@gmail\.com", mailbox):
        raise ValueError("single Gmail address required")
    if not 0 < len(ciphertext) <= MAX_EMAIL:
        raise ValueError("invalid attachment size")
    if password_file.stat().st_mode & 0o077:
        raise PermissionError("protect the password file")
    password = password_file.read_text().strip()
    if not password:
        raise ValueError("missing app password")
    msg = EmailMessage()
    msg["To"] = msg["From"] = mailbox
    msg["Subject"] = "MY-EAR recovery archive"
    msg.set_content("MY-EAR recovery archive")
    msg.add_attachment(ciphertext, maintype="application", subtype="octet-stream",
                       filename="myear.json.gpg")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(),
                          timeout=30) as smtp:
        smtp.login(mailbox, password)
        smtp.send_message(msg, from_addr=mailbox, to_addrs=[mailbox])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--file", type=Path, help="new encrypted output file")
    mode.add_argument("--send", action="store_true", help="send encrypted archive to self")
    mode.add_argument("--verify", action="store_true", help="check decrypted JSON from stdin")
    args = parser.parse_args()
    if args.verify:
        verify(sys.stdin.buffer.read())
        print("Archive structure verified.")
        return
    fingerprint = os.environ["MYEAR_RECIPIENT"]
    ciphertext = encrypt(*latest(), fingerprint)
    if args.send:
        deliver(ciphertext, os.environ["MYEAR_GMAIL"], Path(os.environ["MYEAR_APP_PASSWORD_FILE"]))
        print("Encrypted archive accepted by SMTP.")
    else:
        with open(args.file, "xb", opener=lambda p, flags: os.open(p, flags, 0o600)) as f:
            f.write(ciphertext)
        print("Encrypted archive written.")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Database and mail errors can contain sensitive values.
        sys.exit("Recovery operation failed: " + type(error).__name__)
