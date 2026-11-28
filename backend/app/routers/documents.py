"""Documents: upload, list, view, download, replace, delete, share and revoke.

Every route that touches an existing document goes through
`authorize(...)` in app/security/authz.py, which checks the caller's role on
the server for that specific action. Hiding a button in the UI is never relied on.
"""
import re
import unicodedata
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import PurePath
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, Response, UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user
from app.models import Document, Permission, User, utcnow
from app.schemas import DocumentOut, PermissionOut, ShareIn, VerifyOut
from app.security.authz import authorize, is_active_grant
from app.security.crypto import IntegrityError
from app.services import audit, storage

router = APIRouter(prefix="/documents", tags=["documents"])
settings = get_settings()

ALLOWED_EXTENSIONS = {
    ".pdf", ".txt", ".md", ".csv", ".json",
    ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".zip",
}


def _clean_filename(raw: str | None) -> str:
    name = PurePath((raw or "").replace("\\", "/")).name  # drop any path parts ("../../etc/passwd")
    name = unicodedata.normalize("NFC", name)
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()  # control characters
    return name[:200] or "untitled"


def _check_type(db: Session, request: Request, user: User, filename: str, action: str) -> None:
    ext = PurePath(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        audit.record(db, action, request=request, user=user, target=filename[:128], result="fail", details=f"blocked type {ext}")
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, f"File type {ext or '(none)'} isn't allowed")


async def _read_limited(file: UploadFile) -> bytes:
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, f"File is larger than {settings.MAX_UPLOAD_MB} MB")
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "File is empty")
    return data


def _shared_count(db: Session, doc_id: str) -> int:
    rows = db.scalars(select(Permission).where(Permission.document_id == doc_id)).all()
    return sum(1 for p in rows if is_active_grant(p))


def _out(db: Session, doc: Document, role: str) -> DocumentOut:
    owner = db.get(User, doc.owner_id)
    return DocumentOut(
        id=doc.id,
        filename=doc.filename,
        content_type=doc.content_type,
        size=doc.size,
        sha256=doc.sha256,
        owner_id=doc.owner_id,
        owner_username=owner.username if owner else "(deleted)",
        my_role=role,
        shared_with=_shared_count(db, doc.id) if role == "owner" else 0,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


# ---------------------------------------------------------------- create / list

@router.post("", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload(file: UploadFile, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    filename = _clean_filename(file.filename)
    _check_type(db, request, user, filename, "UPLOAD")
    data = await _read_limited(file)

    doc = Document(
        id=str(uuid.uuid4()),
        owner_id=user.id,
        filename=filename,
        content_type=(file.content_type or "application/octet-stream")[:100],
    )
    storage.seal(doc, data)  # encrypt with a new key, write ciphertext to disk
    del data
    db.add(doc)
    db.commit()

    audit.record(db, "UPLOAD", request=request, user=user, target=doc.id, details=f"{doc.size} bytes")
    return _out(db, doc, "owner")


@router.get("", response_model=list[DocumentOut])
def list_documents(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Documents the caller owns, plus documents shared with them (unexpired grants only)."""
    grants = {p.document_id: p for p in db.scalars(select(Permission).where(Permission.user_id == user.id)) if is_active_grant(p)}
    docs = db.scalars(
        select(Document)
        .where(or_(Document.owner_id == user.id, Document.id.in_(list(grants))))
        .order_by(Document.updated_at.desc())
    ).all()
    return [_out(db, d, "owner" if d.owner_id == user.id else grants[d.id].role) for d in docs]


# ---------------------------------------------------------------- single document

@router.get("/{doc_id}", response_model=DocumentOut)
def get_document(doc_id: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc, role = authorize(db, doc_id, user, "view", request)
    return _out(db, doc, role)


@router.get("/{doc_id}/download")
def download(doc_id: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc, _ = authorize(db, doc_id, user, "download", request)
    try:
        data = storage.open_sealed(doc)
    except IntegrityError as exc:
        audit.record(db, "INTEGRITY_FAIL", request=request, user=user, target=doc.id, result="fail", details=str(exc))
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This file failed its integrity check. It was changed or damaged in storage, so we won't return it.",
        ) from exc

    audit.record(db, "DOWNLOAD", request=request, user=user, target=doc.id)
    return Response(
        content=data,
        # Always a download, never rendered by the browser (prevents stored XSS via uploaded HTML/SVG).
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(doc.filename)}",
            "X-Content-SHA256": doc.sha256,
        },
    )


@router.get("/{doc_id}/verify", response_model=VerifyOut)
def verify(doc_id: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Check that the stored file hasn't been modified: unwrap the key, check the GCM tag,
    compare the SHA-256 with the one recorded at upload. Returns only the verdict, never the contents."""
    doc, _ = authorize(db, doc_id, user, "view", request)
    try:
        data = storage.open_sealed(doc)
        del data
        ok, reason = True, None
    except IntegrityError as exc:
        ok, reason = False, str(exc)

    audit.record(db, "VERIFY", request=request, user=user, target=doc.id, result="ok" if ok else "fail", details=reason)
    return VerifyOut(ok=ok, checked_at=utcnow(), sha256=doc.sha256, reason=reason)


@router.put("/{doc_id}", response_model=DocumentOut)
async def replace(doc_id: str, file: UploadFile, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Upload a new version. Owner or editor. A fresh data key and nonce are generated."""
    doc, role = authorize(db, doc_id, user, "update", request)
    _check_type(db, request, user, _clean_filename(file.filename), "UPDATE")
    data = await _read_limited(file)

    storage.seal(doc, data)
    del data
    doc.content_type = (file.content_type or doc.content_type)[:100]
    doc.updated_at = utcnow()
    db.commit()

    audit.record(db, "UPDATE", request=request, user=user, target=doc.id, details=f"{doc.size} bytes, new key")
    return _out(db, doc, role)


@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(doc_id: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc, _ = authorize(db, doc_id, user, "delete", request)
    name, filename = doc.storage_name, doc.filename
    db.delete(doc)  # permissions are removed by ON DELETE CASCADE
    db.commit()
    storage.remove(name)
    audit.record(db, "DELETE", request=request, user=user, target=doc_id, details=filename[:100])
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- sharing

@router.get("/{doc_id}/permissions", response_model=list[PermissionOut])
def list_permissions(doc_id: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc, _ = authorize(db, doc_id, user, "share", request)
    out = [PermissionOut(user_id=user.id, username=user.username, role="owner", granted_at=doc.created_at)]
    rows = db.execute(
        select(Permission, User).join(User, User.id == Permission.user_id).where(Permission.document_id == doc.id).order_by(Permission.created_at)
    ).all()
    for p, u in rows:
        if is_active_grant(p):
            out.append(PermissionOut(user_id=u.id, username=u.username, role=p.role, granted_at=p.created_at, expires_at=p.expires_at))
    return out


@router.post("/{doc_id}/share", response_model=PermissionOut, status_code=status.HTTP_201_CREATED)
def share(doc_id: str, body: ShareIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc, _ = authorize(db, doc_id, user, "share", request)

    target = db.scalar(select(User).where(User.username == body.username, User.is_active.is_(True)))
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No active user with that username")
    if target.id == user.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You already own this document")

    expires = datetime.now(timezone.utc) + timedelta(days=body.expires_in_days) if body.expires_in_days else None
    perm = db.scalar(select(Permission).where(Permission.document_id == doc.id, Permission.user_id == target.id))
    if perm:  # change role / expiry of an existing grant
        perm.role, perm.expires_at, perm.granted_by, perm.created_at = body.role, expires, user.id, utcnow()
    else:
        perm = Permission(document_id=doc.id, user_id=target.id, role=body.role, granted_by=user.id, expires_at=expires)
        db.add(perm)
    db.commit()

    audit.record(
        db, "SHARE", request=request, user=user, target=doc.id,
        details=f"{target.username}:{body.role}" + (f", {body.expires_in_days}d" if body.expires_in_days else ""),
    )
    return PermissionOut(user_id=target.id, username=target.username, role=perm.role, granted_at=perm.created_at, expires_at=perm.expires_at)


@router.delete("/{doc_id}/share/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke(doc_id: str, user_id: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc, _ = authorize(db, doc_id, user, "share", request)
    perm = db.scalar(select(Permission).where(Permission.document_id == doc.id, Permission.user_id == user_id))
    if perm is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That user doesn't have access")
    target = db.get(User, user_id)
    db.delete(perm)  # takes effect on that user's very next request
    db.commit()
    audit.record(db, "REVOKE", request=request, user=user, target=doc.id, details=target.username if target else user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def count_owned(db: Session, user_id: str) -> int:
    return db.scalar(select(func.count()).select_from(Document).where(Document.owner_id == user_id)) or 0
