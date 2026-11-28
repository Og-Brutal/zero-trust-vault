"""Document authorization: one function every document route goes through.

Model: per-document discretionary access control (the owner decides who gets
access) with three roles, plus a system role (user/admin) that grants NO
document access by itself (least privilege).

    action      minimum role
    view        viewer
    download    viewer
    update      editor
    share       owner   (also: list permissions, revoke)
    delete      owner

Rules:
  * Deny by default. No role → 404, the same answer as "doesn't exist", so IDs
    can't be probed (IDOR defence).
  * Role too low → 403 (the user already knows the document exists).
  * Expired grants count as no grant.
  * Every denial is written to the audit log.
"""
from datetime import datetime, timezone

from fastapi import HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Document, Permission, User
from app.services import audit

RANK = {"viewer": 1, "editor": 2, "owner": 3}
REQUIRED = {"view": "viewer", "download": "viewer", "update": "editor", "share": "owner", "delete": "owner"}


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def is_active_grant(p: Permission) -> bool:
    exp = _aware(p.expires_at)
    return exp is None or exp > datetime.now(timezone.utc)


def role_for(db: Session, doc: Document, user: User) -> str | None:
    if doc.owner_id == user.id:
        return "owner"
    p = db.scalar(select(Permission).where(Permission.document_id == doc.id, Permission.user_id == user.id))
    return p.role if p and is_active_grant(p) else None


def authorize(db: Session, doc_id: str, user: User, action: str, request: Request) -> tuple[Document, str]:
    needed = REQUIRED[action]  # KeyError on an unknown action: fail closed
    doc = db.get(Document, doc_id)
    role = role_for(db, doc, user) if doc else None

    if role is None:
        audit.record(db, "ACCESS_DENIED", request=request, user=user, target=doc_id[:64], result="denied", details=f"{action}: no access")
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Document not found")
    if RANK[role] < RANK[needed]:
        audit.record(
            db, "ACCESS_DENIED", request=request, user=user, target=doc.id, result="denied", details=f"{action}: role {role} < {needed}"
        )
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"Your access to this document ({role}) doesn't allow this")
    return doc, role
