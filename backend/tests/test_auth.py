from sqlalchemy import select, text

from app.database import SessionLocal
from app.models import AuditLog, User
from app.security.tokens import COOKIE_NAME
from app.services.audit import verify_chain

from .conftest import PASSWORD, drop_audit_triggers


def register(c, username="ayesha", password=PASSWORD):
    return c.post("/auth/register", json={"username": username, "password": password})


def test_register_sets_httponly_session_cookie(client):
    r = register(client)
    assert r.status_code == 201
    assert r.json()["username"] == "ayesha"
    assert r.json()["role"] == "user"
    cookie = r.headers["set-cookie"]
    assert COOKIE_NAME in cookie and "HttpOnly" in cookie and "SameSite=strict" in cookie
    assert client.get("/auth/me").json()["username"] == "ayesha"


def test_password_is_stored_as_argon2id_hash(client):
    register(client)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username == "ayesha"))
    assert user.password_hash.startswith("$argon2id$")
    assert PASSWORD not in user.password_hash


def test_short_password_and_bad_username_rejected(client):
    assert register(client, password="short").status_code == 422
    assert register(client, username="Bad Name!").status_code == 422


def test_cannot_self_assign_admin_role(client):
    r = client.post("/auth/register", json={"username": "mallory", "password": PASSWORD, "role": "admin"})
    assert r.status_code == 422


def test_duplicate_username_rejected(client):
    register(client)
    assert register(client).status_code == 409


def test_login_wrong_password_and_unknown_user_look_the_same(client, make_client):
    register(client)
    other = make_client()
    a = other.post("/auth/login", json={"username": "ayesha", "password": "wrong-password-123"})
    b = other.post("/auth/login", json={"username": "nobody", "password": "wrong-password-123"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_login_and_me(client, make_client):
    register(client)
    c = make_client()
    assert c.get("/auth/me").status_code == 401
    assert c.post("/auth/login", json={"username": "AYESHA ", "password": PASSWORD}).status_code == 200
    assert c.get("/auth/me").json()["username"] == "ayesha"


def test_logout_revokes_token_server_side(client):
    register(client)
    stolen = client.cookies.get(COOKIE_NAME)
    assert client.post("/auth/logout").status_code == 204
    # Even if someone kept a copy of the cookie, it no longer works.
    client.cookies.set(COOKIE_NAME, stolen)
    assert client.get("/auth/me").status_code == 401


def test_forged_or_tampered_token_rejected(client):
    register(client)
    token = client.cookies.get(COOKIE_NAME)
    client.cookies.set(COOKIE_NAME, token[:-2] + ("aa" if not token.endswith("aa") else "bb"))
    assert client.get("/auth/me").status_code == 401
    # "alg: none" token
    client.cookies.set(COOKIE_NAME, "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJ4In0.")
    assert client.get("/auth/me").status_code == 401


def test_disabled_user_is_locked_out(client):
    register(client)
    with SessionLocal() as db:
        db.execute(text("UPDATE users SET is_active = 0 WHERE username = 'ayesha'"))
        db.commit()
    assert client.get("/auth/me").status_code == 401


def test_auth_events_are_audited_without_secrets(client, make_client):
    register(client)
    make_client().post("/auth/login", json={"username": "ayesha", "password": "wrong-password-123"})
    with SessionLocal() as db:
        rows = db.scalars(select(AuditLog).order_by(AuditLog.id)).all()
        actions = [r.action for r in rows]
        assert actions[:3] == ["REGISTER", "LOGIN_OK", "LOGIN_FAIL"]
        assert all(PASSWORD not in (r.details or "") for r in rows)
        assert verify_chain(db)["ok"]


def test_audit_tampering_is_detected(client):
    register(client)
    with SessionLocal() as db:
        drop_audit_triggers(db)  # attacker with direct access to the database file
        db.execute(text("UPDATE audit_logs SET result = 'fail' WHERE id = 1"))
        db.commit()
        report = verify_chain(db)
    assert report == {"ok": False, "checked": 1, "broken_at": 1, "reason": "row contents changed"}


def test_audit_deletion_is_detected(client):
    register(client)
    client.post("/auth/logout")
    with SessionLocal() as db:
        drop_audit_triggers(db)
        db.execute(text("DELETE FROM audit_logs WHERE id = 2"))
        db.commit()
        report = verify_chain(db)
    assert not report["ok"] and report["broken_at"] == 3


def test_password_equal_to_username_rejected(client):
    r = client.post("/auth/register", json={"username": "longusername1", "password": "LongUsername1"})
    assert r.status_code == 422
