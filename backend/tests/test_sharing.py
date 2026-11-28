from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update

from app.database import SessionLocal
from app.models import AuditLog, Document, Permission, User
from app.services import storage

from .conftest import PASSWORD

SECRET = b"shared quarterly numbers"


def signup(c, name):
    assert c.post("/auth/register", json={"username": name, "password": PASSWORD}).status_code == 201
    return c


def upload(c, data=SECRET, name="q3.txt"):
    r = c.post("/documents", files={"file": (name, data, "text/plain")})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def share(c, doc_id, username, role, days=None):
    body = {"username": username, "role": role}
    if days:
        body["expires_in_days"] = days
    return c.post(f"/documents/{doc_id}/share", json=body)


def actions(n):
    with SessionLocal() as db:
        return [r.action for r in db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(n))]


def setup_three(client, make_client):
    ayesha = signup(client, "ayesha")
    bilal = signup(make_client(), "bilal")
    sara = signup(make_client(), "sara")
    return ayesha, bilal, sara, upload(ayesha)


# ---------------------------------------------------------------- viewer / editor rights

def test_viewer_can_read_but_not_edit_share_or_delete(client, make_client):
    ayesha, bilal, _, doc = setup_three(client, make_client)
    assert share(ayesha, doc, "bilal", "viewer").status_code == 201

    listed = bilal.get("/documents").json()
    assert [(d["id"], d["my_role"], d["owner_username"]) for d in listed] == [(doc, "viewer", "ayesha")]
    assert bilal.get(f"/documents/{doc}/download").content == SECRET

    assert bilal.put(f"/documents/{doc}", files={"file": ("q3.txt", b"hacked", "text/plain")}).status_code == 403
    assert share(bilal, doc, "sara", "viewer").status_code == 403
    assert bilal.get(f"/documents/{doc}/permissions").status_code == 403
    assert bilal.delete(f"/documents/{doc}").status_code == 403
    assert "ACCESS_DENIED" in actions(1)
    assert ayesha.get(f"/documents/{doc}/download").content == SECRET  # unchanged


def test_editor_can_replace_with_new_key_but_not_share_or_delete(client, make_client):
    ayesha, bilal, _, doc = setup_three(client, make_client)
    share(ayesha, doc, "bilal", "editor")
    with SessionLocal() as db:
        before = db.get(Document, doc)

    r = bilal.put(f"/documents/{doc}", files={"file": ("v2.txt", b"version two", "text/plain")})
    assert r.status_code == 200 and r.json()["size"] == len(b"version two")
    with SessionLocal() as db:
        after = db.get(Document, doc)
    assert after.wrapped_dek != before.wrapped_dek and after.nonce != before.nonce  # new key on edit
    assert not storage.blob_path(before.storage_name).exists()  # old ciphertext removed
    assert ayesha.get(f"/documents/{doc}/download").content == b"version two"

    assert share(bilal, doc, "sara", "viewer").status_code == 403
    assert bilal.delete(f"/documents/{doc}").status_code == 403


def test_cannot_grant_owner_or_extra_fields(client, make_client):
    ayesha, _, _, doc = setup_three(client, make_client)
    assert share(ayesha, doc, "bilal", "owner").status_code == 422
    r = ayesha.post(f"/documents/{doc}/share", json={"username": "bilal", "role": "viewer", "owner_id": "x"})
    assert r.status_code == 422
    assert share(ayesha, doc, "ayesha", "viewer").status_code == 400
    assert share(ayesha, doc, "nobody", "viewer").status_code == 404


# ---------------------------------------------------------------- unrelated users / IDOR

def test_unrelated_user_sees_nothing(client, make_client):
    ayesha, bilal, sara, doc = setup_three(client, make_client)
    share(ayesha, doc, "bilal", "viewer")
    for method, path in [
        ("GET", f"/documents/{doc}"),
        ("GET", f"/documents/{doc}/download"),
        ("GET", f"/documents/{doc}/permissions"),
        ("DELETE", f"/documents/{doc}"),
        ("DELETE", f"/documents/{doc}/share/x"),
    ]:
        assert sara.request(method, path).status_code == 404, (method, path)
    assert sara.get("/documents").json() == []


def test_identifier_manipulation_on_revoke_route(client, make_client):
    """Bilal owns his own doc and tries to revoke someone's access on Ayesha's doc by swapping the ID."""
    ayesha, bilal, _, doc = setup_three(client, make_client)
    upload(bilal, b"bilal's own file", "mine.txt")
    share(ayesha, doc, "sara", "viewer")
    with SessionLocal() as db:
        sara_id = db.scalar(select(User.id).where(User.username == "sara"))
    assert bilal.delete(f"/documents/{doc}/share/{sara_id}").status_code == 404
    with SessionLocal() as db:
        assert db.scalar(select(Permission).where(Permission.user_id == sara_id)) is not None


# ---------------------------------------------------------------- revocation and expiry

def test_revoke_takes_effect_on_the_next_request(client, make_client):
    ayesha, bilal, _, doc = setup_three(client, make_client)
    share(ayesha, doc, "bilal", "viewer")
    assert bilal.get(f"/documents/{doc}/download").status_code == 200

    with SessionLocal() as db:
        bilal_id = db.scalar(select(User.id).where(User.username == "bilal"))
    assert ayesha.delete(f"/documents/{doc}/share/{bilal_id}").status_code == 204

    assert bilal.get(f"/documents/{doc}/download").status_code == 404
    assert bilal.get("/documents").json() == []
    assert actions(2) == ["ACCESS_DENIED", "REVOKE"]


def test_expired_grant_is_ignored(client, make_client):
    ayesha, bilal, _, doc = setup_three(client, make_client)
    assert share(ayesha, doc, "bilal", "viewer", days=7).json()["expires_at"] is not None
    with SessionLocal() as db:
        db.execute(update(Permission).values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1)))
        db.commit()
    assert bilal.get(f"/documents/{doc}/download").status_code == 404
    assert len(ayesha.get(f"/documents/{doc}/permissions").json()) == 1  # only the owner


def test_resharing_updates_role(client, make_client):
    ayesha, bilal, _, doc = setup_three(client, make_client)
    share(ayesha, doc, "bilal", "viewer")
    share(ayesha, doc, "bilal", "editor")
    perms = ayesha.get(f"/documents/{doc}/permissions").json()
    assert [(p["username"], p["role"]) for p in perms] == [("ayesha", "owner"), ("bilal", "editor")]
    assert ayesha.get("/documents").json()[0]["shared_with"] == 1


def test_deleting_document_removes_grants(client, make_client):
    ayesha, bilal, _, doc = setup_three(client, make_client)
    share(ayesha, doc, "bilal", "viewer")
    ayesha.delete(f"/documents/{doc}")
    with SessionLocal() as db:
        assert db.scalars(select(Permission)).all() == []
    assert bilal.get("/documents").json() == []


# ---------------------------------------------------------------- admin

def make_admin(name):
    with SessionLocal() as db:
        db.execute(update(User).where(User.username == name).values(role="admin"))
        db.commit()


def test_admin_cannot_read_documents_unless_shared(client, make_client):
    ayesha, bilal, _, doc = setup_three(client, make_client)
    make_admin("bilal")
    assert bilal.get(f"/documents/{doc}/download").status_code == 404
    assert bilal.get("/documents").json() == []
    users = bilal.get("/admin/users").json()
    assert {u["username"] for u in users} == {"ayesha", "bilal", "sara"}
    assert next(u for u in users if u["username"] == "ayesha")["documents"] == 1


def test_normal_user_cannot_use_admin_routes(client, make_client):
    ayesha, _, _, _ = setup_three(client, make_client)
    assert ayesha.get("/admin/users").status_code == 403
    with SessionLocal() as db:
        sara_id = db.scalar(select(User.id).where(User.username == "sara"))
    assert ayesha.post(f"/admin/users/{sara_id}/disable").status_code == 403


def test_admin_disable_ends_sessions(client, make_client):
    ayesha, bilal, sara, _ = setup_three(client, make_client)
    make_admin("bilal")
    with SessionLocal() as db:
        sara_id = db.scalar(select(User.id).where(User.username == "sara"))
        bilal_id = db.scalar(select(User.id).where(User.username == "bilal"))
    assert sara.get("/auth/me").status_code == 200
    assert bilal.post(f"/admin/users/{sara_id}/disable").json()["is_active"] is False
    assert sara.get("/auth/me").status_code == 401
    assert sara.post("/auth/login", json={"username": "sara", "password": PASSWORD}).status_code == 401
    assert bilal.post(f"/admin/users/{bilal_id}/disable").status_code == 400
    assert bilal.post(f"/admin/users/{sara_id}/enable").json()["is_active"] is True
