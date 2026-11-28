"""Session tokens: short-lived JWTs (HS256) carried in an HttpOnly cookie.

Each token's jti matches a row in the `sessions` table. A token is accepted only
if its signature and expiry are valid AND that row exists, isn't revoked and
hasn't expired. The user's role is always read from the database, never from
the token, so a changed role takes effect immediately.
"""
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Request, Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import LoginSession, User

settings = get_settings()

COOKIE_NAME = "ztv_session"
ALGORITHM = "HS256"


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def issue_session(db: Session, user: User, request: Request, response: Response) -> LoginSession:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    sess = LoginSession(
        user_id=user.id,
        expires_at=expires,
        ip=_client_ip(request),
        user_agent=(request.headers.get("user-agent") or "")[:256],
    )
    db.add(sess)
    db.commit()

    token = jwt.encode(
        {"sub": user.id, "jti": sess.id, "iat": now, "exp": expires},
        settings.key_bytes("JWT_SECRET"),
        algorithm=ALGORITHM,
    )
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=settings.JWT_EXPIRE_MINUTES * 60,
        httponly=True,  # not readable from JavaScript (limits XSS token theft)
        samesite="strict",  # not sent on cross-site requests (CSRF defence)
        secure=settings.COOKIE_SECURE,  # HTTPS-only in production
        path="/",
    )
    return sess


def decode_token(token: str) -> dict | None:
    try:
        return jwt.decode(
            token,
            settings.key_bytes("JWT_SECRET"),
            algorithms=[ALGORITHM],  # pinned: rejects "none" and algorithm-confusion tokens
            options={"require": ["sub", "jti", "exp", "iat"]},
        )
    except jwt.PyJWTError:
        return None


def clear_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/", samesite="strict", httponly=True, secure=settings.COOKIE_SECURE)
