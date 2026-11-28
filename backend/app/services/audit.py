"""Tamper-evident audit log (hash chain with HMAC-SHA256).

Each row stores the previous row's hash, and its own hash is
    HMAC(AUDIT_HMAC_KEY, prev_hash + canonical JSON of the row).
Because the key is secret, someone with write access to the database can't
recompute valid hashes after editing or deleting a row. `verify_chain` walks the
log from the first row and reports the first row that doesn't match.

Rule: never pass passwords, keys, tokens or document contents in here.
"""
import hashlib
import hmac
import json
from datetime import datetime, timezone

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AuditLog, User

settings = get_settings()
GENESIS = "0" * 64


def _canonical(row: AuditLog) -> bytes:
    data = {
        "ts": row.ts,
        "user_id": row.user_id,
        "username": row.username,
        "action": row.action,
        "target": row.target,
        "result": row.result,
        "ip": row.ip,
        "details": row.details,
    }
    return json.dumps(data, sort_keys=True, separators=(",", ":")).encode()


def _hash(prev_hash: str, row: AuditLog) -> str:
    return hmac.new(settings.key_bytes("AUDIT_HMAC_KEY"), prev_hash.encode() + _canonical(row), hashlib.sha256).hexdigest()


def record(
    db: Session,
    action: str,
    *,
    request: Request | None = None,
    user: User | None = None,
    username: str | None = None,
    target: str | None = None,
    result: str = "ok",
    details: str | None = None,
) -> AuditLog:
    """Append one entry and commit it immediately (even if the request later fails)."""
    last = db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(1)).first()
    row = AuditLog(
        ts=datetime.now(timezone.utc).isoformat(timespec="microseconds"),
        user_id=user.id if user else None,
        username=(user.username if user else username),
        action=action,
        target=target,
        result=result,
        ip=request.client.host if request and request.client else None,
        details=details,
        prev_hash=last.entry_hash if last else GENESIS,
    )
    row.entry_hash = _hash(row.prev_hash, row)
    db.add(row)
    db.commit()
    return row


def verify_chain(db: Session) -> dict:
    """Recompute the whole chain. Returns ok + the first broken row id, if any."""
    expected_prev = GENESIS
    count = 0
    for row in db.scalars(select(AuditLog).order_by(AuditLog.id)):
        count += 1
        if row.prev_hash != expected_prev:
            return {"ok": False, "checked": count, "broken_at": row.id, "reason": "previous row missing or changed"}
        if not hmac.compare_digest(row.entry_hash, _hash(row.prev_hash, row)):
            return {"ok": False, "checked": count, "broken_at": row.id, "reason": "row contents changed"}
        expected_prev = row.entry_hash
    return {"ok": True, "checked": count, "broken_at": None, "reason": None}
