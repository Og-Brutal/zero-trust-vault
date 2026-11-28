"""Administrator routes: account management only.

Admins deliberately have NO route that reads document contents. An admin who
needs a file must be given access by its owner like anyone else (least privilege,
separation of duties). Every admin action is audited.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import LoginSession, User
from app.routers.documents import count_owned
from app.schemas import AdminUserOut
from app.services import audit

router = APIRouter(prefix="/admin", tags=["admin"])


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


@router.post("/users/{user_id}/enable", response_model=AdminUserOut)
def enable_user(user_id: str, request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    target.is_active = True
    db.commit()
    audit.record(db, "USER_ENABLED", request=request, user=admin, target=target.id, details=target.username)
    return _out(db, target)
