from datetime import datetime, timezone, timedelta
import json
import subprocess
from unittest.mock import MagicMock

import pytest
import hosted_backup as backup


def fictional():
    data = {key: [] for key in backup.COLUMNS}
    data["users"].append(dict(id=1, email="fictional@example.invalid",
                              password="test-only", role="member"))
    return data


def test_encrypted_roundtrip(tmp_path, monkeypatch):
    home = tmp_path / "keys"
    home.mkdir(mode=0o700)
    monkeypatch.setenv("GNUPGHOME", str(home))

    def gpg(*args, data=b""):
        return subprocess.run(["gpg", "--batch", *args], input=data,
                              capture_output=True, check=True).stdout

    # Unprotected, throwaway test key. Never touches an operator keyring.
    gpg("--passphrase", "", "--quick-generate-key", "Exercise <test@example.invalid>",
        "rsa2048", "encr", "1d")
    key = next(line.split(":")[9] for line in gpg("--with-colons", "--list-keys")
               .decode().splitlines() if line.startswith("fpr:"))
    snapshot = fictional()
    encrypted = backup.encrypt(datetime.now(timezone.utc), snapshot, key)
    assert b"fictional@example.invalid" not in encrypted
    password = tmp_path / "secret"
    password.write_text("fake")
    password.chmod(0o600)
    smtp = MagicMock()
    monkeypatch.setattr(backup.smtplib, "SMTP_SSL", smtp)
    mailbox = "exercise@gmail.com"
    backup.deliver(encrypted, mailbox, password)
    server = smtp.return_value.__enter__.return_value
    server.login.assert_called_once_with(mailbox, "fake")
    call = server.send_message.call_args
    assert call.kwargs == {"from_addr": mailbox, "to_addrs": [mailbox]}
    msg, = call.args
    attachment, = msg.iter_attachments()
    assert "fictional" not in msg.as_string()
    decoded = gpg("--decrypt", data=attachment.get_payload(decode=True))
    backup.verify(decoded)
    assert json.loads(decoded)["payload"] == snapshot


def test_reject_unsafe_delivery(tmp_path, monkeypatch):
    smtp = MagicMock()
    monkeypatch.setattr(backup.smtplib, "SMTP_SSL", smtp)
    with pytest.raises(ValueError):
        backup.deliver(b"test", "me@gmail.com,second@example.org", tmp_path)
    with pytest.raises(ValueError):
        backup.deliver(b"x" * (backup.MAX_EMAIL + 1), "me@gmail.com", tmp_path)
    tmp_path.chmod(0o755)
    with pytest.raises(PermissionError):
        backup.deliver(b"test", "me@gmail.com", tmp_path)
    smtp.assert_not_called()


def test_reject_incomplete_or_stale():
    now = datetime.now(timezone.utc)
    with pytest.raises(ValueError):
        backup.encrypt(now - timedelta(hours=27), fictional(), "1" * 40)
    with pytest.raises(ValueError):
        backup.encrypt(now, fictional(), "short")
    with pytest.raises(ValueError):
        backup.validate({**fictional(), "cache": []})
    with pytest.raises(ValueError):
        backup.validate({**fictional(), "posts": [{}]})
    with pytest.raises(ValueError):
        backup.validate({})


def test_google_link_snapshot_compatibility():
    snapshot = fictional()
    backup.validate(snapshot)
    snapshot["users"][0]["google_subject"] = "a" * 64
    backup.validate(snapshot)
    snapshot["users"][0]["unrecognized"] = 0
    with pytest.raises(ValueError):
        backup.validate(snapshot)
