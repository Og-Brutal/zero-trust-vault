"""Document upload, listing, download and deletion.

Every route loads the document *and* checks the caller's permission on the
server. A document the caller can't access gets the same 404 as one that
doesn't exist, so IDs can't be probed (IDOR defence).
"""
import re
import unicodedata
import uuid
from pathlib import PurePath
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.deps import get_current_user
from app.models import Document, User
from app.schemas import DocumentOut
from app.security.crypto import IntegrityError
from app.services import audit, storage

router = APIRouter(prefix="/documents", tags=["documents"])
settings = get_settings()

ALLOWED_EXTENSIONS = {
    ".pdf", ".txt", ".md", ".csv", ".json",
    ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".zip",
}

_NOT_FOUND = HTTPException(status.HTTP_404_NOT_FOUND, "Document not found")


def _clean_filename(raw: str | None) -> str:
    name = PurePath((raw or "").replace("\\", "/")).name  # drop any path parts ("../../etc/passwd")
    name = unicodedata.normalize("NFC", name)
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()  # control characters
    return name[:200] or "untitled"


def _out(doc: Document, owner: User, role: str) -> DocumentOut:
    return DocumentOut(
        id=doc.id,
        filename=doc.filename,
        content_type=doc.content_type,
        size=doc.size,
        sha256=doc.sha256,
        owner_id=doc.owner_id,
        owner_username=owner.username,
        my_role=role,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


def _load_owned(db: Session, doc_id: str, user: User, request: Request, action: str) -> Document:
    """Fetch a document the user owns. Anything else is a 404 and an audited denial.

    Phase 3 replaces this with a role-based check that also covers shared documents.
    """
    doc = db.get(Document, doc_id)
    if doc is None or doc.owner_id != user.id:
        audit.record(db, "ACCESS_DENIED", request=request, user=user, target=doc_id[:64], result="denied", details=action)
        raise _NOT_FOUND
    return doc


async def _read_limited(file: UploadFile) -> bytes:
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, f"File is larger than {settings.MAX_UPLOAD_MB} MB")
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "File is empty")
    return data


@router.post("", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload(file: UploadFile, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    filename = _clean_filename(file.filename)
    ext = PurePath(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        audit.record(db, "UPLOAD", request=request, user=user, target=filename[:128], result="fail", details=f"blocked type {ext}")
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, f"File type {ext or '(none)'} isn't allowed")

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
    return _out(doc, user, "owner")


@router.get("", response_model=list[DocumentOut])
def list_documents(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    docs = db.scalars(select(Document).where(Document.owner_id == user.id).order_by(Document.created_at.desc())).all()
    return [_out(d, user, "owner") for d in docs]


@router.get("/{doc_id}", response_model=DocumentOut)
def get_document(doc_id: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc = _load_owned(db, doc_id, user, request, "view")
    return _out(doc, user, "owner")


@router.get("/{doc_id}/download")
def download(doc_id: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc = _load_owned(db, doc_id, user, request, "download")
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
        # Always served as a download, never rendered by the browser (prevents stored XSS via uploaded HTML/SVG).
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(doc.filename)}",
            "X-Content-SHA256": doc.sha256,
        },
    )


@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(doc_id: str, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    doc = _load_owned(db, doc_id, user, request, "delete")
    name, filename = doc.storage_name, doc.filename
    db.delete(doc)
    db.commit()
    storage.remove(name)
    audit.record(db, "DELETE", request=request, user=user, target=doc_id, details=filename[:100])
    return Response(status_code=status.HTTP_204_NO_CONTENT)


