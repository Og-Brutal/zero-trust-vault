import pytest
from sqlalchemy import select, text, update
from sqlalchemy.exc import IntegrityError as DBIntegrityError
from sqlalchemy.exc import OperationalError

from app.database import SessionLocal
from app.models import AuditLog, Document, User
from app.services import storage

from .conftest import PASSWORD, drop_audit_triggers


def signup(c, name):
    assert c.post("/auth/register", json={"username": name, "password": PASSWORD}).status_code == 201
    return c


def make_admin(name):
    with SessionLocal() as db:
        db.execute(update(User).where(User.username == name).values(role="admin"))
        db.commit()


def upload(c, data=b"report contents", name="r.txt"):
    return c.post("/documents", files={"file": (name, data, "text/plain")}).json()["id"]


# ---------------------------------------------------------------- integrity verification

def test_verify_ok_then_detects_modification(client):
    signup(client, "ayesha")
    doc_id = upload(client)
    r = client.get(f"/documents/{doc_id}/verify").json()
    assert r["ok"] is True and r["reason"] is None

    with SessionLocal() as db:
        path = storage.blob_path(db.get(Document, doc_id).storage_name)
    raw = bytearray(path.read_bytes())
    raw[-1] ^= 0x80  # flip a bit in the GCM tag
    path.write_bytes(bytes(raw))

    r = client.get(f"/documents/{doc_id}/verify").json()
    assert r["ok"] is False and "tag" in r["reason"]


def test_verify_detects_deleted_blob(client):
    signup(client, "ayesha")
    doc_id = upload(client)
    with SessionLocal() as db:
        storage.blob_path(db.get(Document, doc_id).storage_name).unlink()
    assert client.get(f"/documents/{doc_id}/verify").json()["ok"] is False


def test_verify_detects_hash_swapped_in_database(client):
    """Changing the recorded SHA-256 in the DB is also caught (GCM passes, hash comparison fails)."""
    signup(client, "ayesha")
    doc_id = upload(client)
    with SessionLocal() as db:
        db.execute(update(Document).where(Document.id == doc_id).values(sha256="0" * 64))
        db.commit()
    r = client.get(f"/documents/{doc_id}/verify").json()
    assert r["ok"] is False and "SHA-256" in r["reason"]


def test_verify_requires_access(client, make_client):
    signup(client, "ayesha")
    doc_id = upload(client)
    other = signup(make_client(), "bilal")
    assert other.get(f"/documents/{doc_id}/verify").status_code == 404


# ---------------------------------------------------------------- append-only audit table

def test_database_refuses_to_edit_or_delete_audit_rows(client):
    signup(client, "ayesha")
    with SessionLocal() as db:
        with pytest.raises((OperationalError, DBIntegrityError), match="append-only"):
            db.execute(text("UPDATE audit_logs SET result = 'ok' WHERE id = 1"))
        db.rollback()
        with pytest.raises((OperationalError, DBIntegrityError), match="append-only"):
            db.execute(text("DELETE FROM audit_logs"))
        db.rollback()
        assert db.scalar(select(AuditLog).where(AuditLog.id == 1)) is not None


# ---------------------------------------------------------------- admin audit API

def test_admin_reads_and_filters_audit_log(client, make_client):
    signup(client, "admin1")
    make_admin("admin1")
    bilal = signup(make_client(), "bilal")
    make_client().post("/auth/login", json={"username": "bilal", "password": "wrong-password-xx"})
    upload(bilal)

    rows = client.get("/admin/audit").json()
    assert rows[0]["id"] > rows[-1]["id"]  # newest first
    fails = client.get("/admin/audit", params={"action": "login_fail"}).json()
    assert [r["username"] for r in fails] == ["bilal"]
    assert all(r["username"] == "bilal" for r in client.get("/admin/audit", params={"username": "bilal"}).json())
    assert client.get("/admin/audit", params={"result": "nonsense"}).status_code == 422


def test_chain_verify_endpoint_reports_tampering(client):
    signup(client, "admin1")
    make_admin("admin1")
    assert client.get("/admin/audit/verify").json()["ok"] is True
    with SessionLocal() as db:
        drop_audit_triggers(db)
        db.execute(text("UPDATE audit_logs SET username = 'someone-else' WHERE id = 1"))
        db.commit()
    report = client.get("/admin/audit/verify").json()
    assert report == {"ok": False, "checked": 1, "broken_at": 1, "reason": "row contents changed"}


def test_suspicious_activity_flags_guessing_and_probing(client, make_client):
    signup(client, "admin1")
    make_admin("admin1")
    owner = signup(make_client(), "ayesha")
    doc_id = upload(owner)
    mallory = signup(make_client(), "mallory")
    for _ in range(3):
        mallory.get(f"/documents/{doc_id}/download")  # probing someone else's document
    guesser = make_client()
    for _ in range(4):
        guesser.post("/auth/login", json={"username": "ayesha", "password": "guess-guess-guess"})

    flagged = {s["username"]: s for s in client.get("/admin/audit/suspicious").json()}
    assert flagged["mallory"]["denied"] == 3 and "3 denied requests" in flagged["mallory"]["reasons"]
    assert flagged["ayesha"]["failed_logins"] == 4
    assert "admin1" not in flagged


def test_audit_routes_are_admin_only(client):
    signup(client, "ayesha")
    for path in ["/admin/audit", "/admin/audit/verify", "/admin/audit/suspicious"]:
        assert client.get(path).status_code == 403
