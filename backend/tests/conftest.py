"""Test setup: a fresh temporary database, storage folder and random secrets.

Environment variables are set *before* the app is imported, so tests never
touch the real app.db, storage/ or .env.
"""
import base64
import os
import secrets
import tempfile
from pathlib import Path

_tmp = Path(tempfile.mkdtemp(prefix="ztv-test-"))
for name in ("MASTER_KEY", "AUDIT_HMAC_KEY", "JWT_SECRET"):
    os.environ[name] = base64.b64encode(secrets.token_bytes(32)).decode()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp / 'test.db'}"
os.environ["STORAGE_DIR"] = str(_tmp / "storage")
os.environ["LOGIN_RATE_LIMIT"] = "1000/minute"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

PASSWORD = "correct-horse-battery"  # test-only value


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    with TestClient(app, base_url="http://localhost") as c:
        yield c


@pytest.fixture()
def make_client():
    """Factory for extra independent clients (separate cookie jars = separate users)."""
    clients = []

    def _make():
        c = TestClient(app, base_url="http://localhost")
        c.__enter__()
        clients.append(c)
        return c

    yield _make
    for c in clients:
        c.__exit__(None, None, None)


def drop_audit_triggers(db):
    """Simulates an attacker who has the raw SQLite file and removes the append-only triggers."""
    from sqlalchemy import text

    db.execute(text("DROP TRIGGER IF EXISTS audit_logs_no_update"))
    db.execute(text("DROP TRIGGER IF EXISTS audit_logs_no_delete"))
