"""Shared helpers for the Part 3 attack demonstrations.

These scripts attack ONLY this project's own app running on localhost, using
test accounts they create themselves (names start with "atk_"). Scripts that
touch the database or storage files make a backup first and restore it at the end.

Run from the project root with the backend's virtualenv:
    backend/.venv/bin/python attacks/run_all.py
"""
from __future__ import annotations

import json
import secrets
import shutil
import sqlite3
import sys
from contextlib import contextmanager
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
DB_PATH = BACKEND / "app.db"
STORAGE = BACKEND / "storage"
API = "http://localhost:8000"
ACCOUNTS_FILE = Path(__file__).resolve().parent / ".accounts.json"

# Lets scripts reuse the backend's own audit verifier (reads backend/.env for the HMAC key).
sys.path.insert(0, str(BACKEND))

# ---------------------------------------------------------------- pretty output

_results: list[tuple[str, bool]] = []


def title(n: int, name: str, threat: str, asset: str) -> None:
    print("=" * 78)
    print(f"Scenario {n}: {name}")
    print(f"Threat : {threat}")
    print(f"Asset  : {asset}")
    print("=" * 78)


def step(text: str) -> None:
    print(f"\n> {text}")


def show(label: str, value) -> None:
    print(f"    {label:<28} {value}")


def check(description: str, ok: bool) -> bool:
    _results.append((description, ok))
    print(f"    [{'PASS' if ok else 'FAIL'}] {description}")
    return ok


def limitation(description: str, reproduced: bool) -> None:
    """A known weakness the test confirms. Reported separately; doesn't count as a failed check."""
    print(f"    [LIMITATION{'' if reproduced else ' NOT REPRODUCED'}] {description}")


def summary() -> bool:
    passed = sum(ok for _, ok in _results)
    print("\n" + "-" * 78)
    print(f"Result: {passed}/{len(_results)} checks passed")
    return passed == len(_results)


def note(text: str) -> None:
    print(f"\n  Note: {text}")


# ---------------------------------------------------------------- test accounts

class User:
    def __init__(self, username: str, password: str, cookies: dict | None = None):
        self.username = username
        self.password = password
        self.client = httpx.Client(base_url=API, timeout=15)
        if cookies:
            self.client.cookies.update(cookies)

    def ensure_signed_in(self) -> None:
        if self.client.get("/auth/me").status_code == 200:
            return
        # Saved session expired: drop the old cookie first, otherwise the new login
        # leaves two "ztv_session" cookies and httpx refuses to pick one.
        self.client.cookies.clear()
        r = self.client.post("/auth/login", json={"username": self.username, "password": self.password})
        if r.status_code == 401:  # first run: account doesn't exist yet
            r = self.client.post("/auth/register", json={"username": self.username, "password": self.password})
        if r.status_code not in (200, 201):
            raise SystemExit(f"Could not sign in {self.username}: {r.status_code} {r.text}")

    def upload(self, name: str, data: bytes) -> dict:
        r = self.client.post("/documents", files={"file": (name, data, "application/octet-stream")})
        r.raise_for_status()
        return r.json()

    def share(self, doc_id: str, username: str, role: str, days: int | None = None) -> httpx.Response:
        body = {"username": username, "role": role}
        if days:
            body["expires_in_days"] = days
        return self.client.post(f"/documents/{doc_id}/share", json=body)


def accounts() -> dict[str, User]:
    """alice (owner), bob (gets shared access), mallory (attacker). Created once, reused.

    Sessions are cached so repeated runs don't hit the login rate limit.
    """
    saved = json.loads(ACCOUNTS_FILE.read_text()) if ACCOUNTS_FILE.exists() else {}
    users = {}
    for role in ("alice", "bob", "mallory"):
        info = saved.get(role) or {"username": f"atk_{role}_{secrets.token_hex(3)}", "password": secrets.token_urlsafe(16)}
        u = User(info["username"], info["password"], info.get("cookies"))
        u.ensure_signed_in()
        users[role] = u
        saved[role] = {"username": u.username, "password": u.password, "cookies": dict(u.client.cookies)}
    ACCOUNTS_FILE.write_text(json.dumps(saved, indent=2))
    ACCOUNTS_FILE.chmod(0o600)
    return users


def anonymous() -> httpx.Client:
    return httpx.Client(base_url=API, timeout=15)


# ---------------------------------------------------------------- direct file / DB access (the "attacker with disk access")

def db() -> sqlite3.Connection:
    return sqlite3.connect(DB_PATH)


def blob_path_for(doc_id: str) -> Path:
    with db() as c:
        (name,) = c.execute("SELECT storage_name FROM documents WHERE id = ?", (doc_id,)).fetchone()
    return STORAGE / f"{name}.bin"


@contextmanager
def restore_file(path: Path):
    """Back up a file, let the attack modify it, then put the original back."""
    backup = path.with_suffix(path.suffix + ".attack-backup")
    shutil.copy2(path, backup)
    try:
        yield path
    finally:
        shutil.copy2(backup, path)
        backup.unlink()


@contextmanager
def restore_database():
    """Snapshot the live SQLite database (safe while the server runs) and restore it afterwards."""
    snapshot = sqlite3.connect(":memory:")
    with db() as live:
        live.backup(snapshot)
    try:
        yield
    finally:
        with db() as live:
            snapshot.backup(live)
        snapshot.close()


def audit_rows_for(username: str, action: str) -> list[tuple]:
    with db() as c:
        return c.execute(
            "SELECT id, action, result, details FROM audit_logs WHERE username = ? AND action = ? ORDER BY id DESC LIMIT 5",
            (username, action),
        ).fetchall()


def server_up() -> bool:
    try:
        return httpx.get(f"{API}/health", timeout=3).status_code == 200
    except httpx.HTTPError:
        return False
