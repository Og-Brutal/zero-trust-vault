"""Administrator routes: account management only.

Admins deliberately have NO route that reads document contents. An admin who
needs a file must be given access by its owner like anyone else (least privilege,
separation of duties). Every admin action is audited.
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import AuditLog, LoginSession, User
from app.routers.documents import count_owned
from app.schemas import AdminUserOut, AuditOut, ChainOut, SuspiciousOut
from app.services import audit

router = APIRouter(prefix="/admin", tags=["admin"])

FAILED_LOGIN_THRESHOLD = 3
DENIED_THRESHOLD = 3


def _out(db: Session, u: User) -> AdminUserOut:
    return AdminUserOut(id=u.id, username=u.username, role=u.role, created_at=u.created_at, is_active=u.is_active, documents=count_owned(db, u.id))


@router.get("/users", response_model=list[AdminUserOut])
def list_users(request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return [_out(db, u) for u in db.scalars(select(User).order_by(User.created_at))]


@router.post("/users/{user_id}/disable", response_model=AdminUserOut)
def disable_user(user_id: str, request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if target.id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You can't disable your own account")
    target.is_active = False
    # End every open session for that user right away.
    db.execute(
        update(LoginSession)
        .where(LoginSession.user_id == target.id, LoginSession.revoked_at.is_(None))
        .values(revoked_at=datetime.now(timezone.utc))
    )
    db.commit()
    audit.record(db, "USER_DISABLED", request=request, user=admin, target=target.id, details=target.username)
    return _out(db, target)


# ---------------------------------------------------------------- audit log

@router.get("/audit", response_model=list[AuditOut])
def audit_log(
    request: Request,
    action: str | None = Query(default=None, max_length=32),
    username: str | None = Query(default=None, max_length=64),
    result: str | None = Query(default=None, pattern="^(ok|fail|denied)$"),
    before_id: int | None = Query(default=None, ge=1),
    limit: int = Query(default=100, ge=1, le=500),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Newest first. Read-only: there is no endpoint that edits or deletes audit rows."""
    q = select(AuditLog).order_by(AuditLog.id.desc()).limit(limit)
    if action:
        q = q.where(AuditLog.action == action.upper())
    if username:
        q = q.where(AuditLog.username == username.strip().lower())
    if result:
        q = q.where(AuditLog.result == result)
    if before_id:
        q = q.where(AuditLog.id < before_id)
    return db.scalars(q).all()


@router.get("/audit/verify", response_model=ChainOut)
def audit_verify(request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    report = audit.verify_chain(db)
    audit.record(
        db, "AUDIT_VERIFY", request=request, user=admin, result="ok" if report["ok"] else "fail",
        details=None if report["ok"] else f"broken at {report['broken_at']}: {report['reason']}",
    )
    return report


@router.get("/audit/suspicious", response_model=list[SuspiciousOut])
def suspicious(hours: int = Query(default=24, ge=1, le=720), admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Simple rules that separate normal use from things worth a look:
    repeated failed logins (password guessing), repeated denied requests
    (probing other people's document IDs) and any integrity failure."""
    since = (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat()
    rows = db.scalars(
        select(AuditLog).where(
            AuditLog.ts >= since, AuditLog.action.in_(["LOGIN_FAIL", "ACCESS_DENIED", "INTEGRITY_FAIL"])
        )
    ).all()

    stats: dict[str, dict] = {}
    for r in rows:
        s = stats.setdefault(r.username or "(unknown)", {"failed_logins": 0, "denied": 0, "integrity_failures": 0, "last_seen": r.ts})
        key = {"LOGIN_FAIL": "failed_logins", "ACCESS_DENIED": "denied", "INTEGRITY_FAIL": "integrity_failures"}[r.action]
        s[key] += 1
        s["last_seen"] = max(s["last_seen"], r.ts)

    out = []
    for name, s in stats.items():
        reasons = []
        if s["failed_logins"] >= FAILED_LOGIN_THRESHOLD:
            reasons.append(f"{s['failed_logins']} failed sign-ins")
        if s["denied"] >= DENIED_THRESHOLD:
            reasons.append(f"{s['denied']} denied requests")
        if s["integrity_failures"]:
            reasons.append("tampered file detected")
        if reasons:
            out.append(SuspiciousOut(username=name, reasons=reasons, **s))
    return sorted(out, key=lambda x: x.failed_logins + x.denied + 10 * x.integrity_failures, reverse=True)


@router.post("/users/{user_id}/enable", response_model=AdminUserOut)
def enable_user(user_id: str, request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    target.is_active = True
    db.commit()
    audit.record(db, "USER_ENABLED", request=request, user=admin, target=target.id, details=target.username)
    return _out(db, target)
