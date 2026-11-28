"""Request dependencies: who is calling, and are they allowed?"""
from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import LoginSession, User
from app.security.tokens import COOKIE_NAME, decode_token

_UNAUTH = HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in")


def _aware(dt: datetime) -> datetime:
    # SQLite returns naive datetimes; we always store UTC.
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def get_current_session(request: Request, db: Session = Depends(get_db)) -> LoginSession:
    token = request.cookies.get(COOKIE_NAME)
    claims = decode_token(token) if token else None
    if not claims:
        raise _UNAUTH
    sess = db.get(LoginSession, claims["jti"])
    if (
        sess is None
        or sess.user_id != claims["sub"]
        or sess.revoked_at is not None
        or _aware(sess.expires_at) <= datetime.now(timezone.utc)
    ):
        raise _UNAUTH
    return sess


def get_current_user(sess: LoginSession = Depends(get_current_session), db: Session = Depends(get_db)) -> User:
    user = db.get(User, sess.user_id)
    if user is None or not user.is_active:
        raise _UNAUTH
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admins only")
    return user
