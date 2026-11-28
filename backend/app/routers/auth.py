"""Registration, login, logout and "who am I"."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_session, get_current_user
from app.models import LoginSession, User
from app.ratelimit import limiter, login_limit
from app.schemas import LoginIn, RegisterIn, UserOut
from app.security.passwords import hash_password, needs_rehash, verify_password
from app.security.tokens import clear_cookie, issue_session
from app.services import audit

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
@limiter.limit(login_limit)
def register(body: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.username == body.username)):
        audit.record(db, "REGISTER", request=request, username=body.username, result="fail", details="username taken")
        # Trade-off: this reveals that the name exists; rate limiting slows down probing.
        raise HTTPException(status.HTTP_409_CONFLICT, "That username is already taken")

    # Everyone who signs up is a normal user. Admins are created only with scripts/create_admin.py.
    user = User(username=body.username, password_hash=hash_password(body.password), role="user")
    db.add(user)
    db.commit()
    audit.record(db, "REGISTER", request=request, user=user)

    issue_session(db, user, request, response)
    audit.record(db, "LOGIN_OK", request=request, user=user, details="after registration")
    return user


@router.post("/login", response_model=UserOut)
@limiter.limit(login_limit)
def login(body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.username == body.username))

    # Always run Argon2 (against a dummy hash if the user doesn't exist) so the
    # response time doesn't reveal whether the username is registered.
    ok = verify_password(user.password_hash if user else None, body.password)
    if not ok or user is None or not user.is_active:
        audit.record(
            db,
            "LOGIN_FAIL",
            request=request,
            user=user,
            username=body.username,
            result="fail",
            details="disabled account" if (ok and user and not user.is_active) else "bad credentials",
        )
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong username or password")

    if needs_rehash(user.password_hash):  # transparently upgrade to stronger Argon2 parameters
        user.password_hash = hash_password(body.password)
        db.commit()

    issue_session(db, user, request, response)
    audit.record(db, "LOGIN_OK", request=request, user=user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    request: Request,
    response: Response,
    sess: LoginSession = Depends(get_current_session),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sess = db.merge(sess)
    sess.revoked_at = datetime.now(timezone.utc)  # token is dead server-side, even if someone copied it
    db.commit()
    clear_cookie(response)
    audit.record(db, "LOGOUT", request=request, user=user)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user
