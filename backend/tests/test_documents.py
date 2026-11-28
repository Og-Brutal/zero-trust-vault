from sqlalchemy import select

from app.database import SessionLocal
from app.models import AuditLog, Document
from app.security import crypto
from app.services import storage

from .conftest import PASSWORD

SECRET = b"Q3 board minutes: revenue up 12%, office move approved. CONFIDENTIAL-MARKER"


def signup(c, name):
    assert c.post("/auth/register", json={"username": name, "password": PASSWORD}).status_code == 201
    return c


def upload(c, data=SECRET, name="minutes.txt"):
    return c.post("/documents", files={"file": (name, data, "text/plain")})


def get_doc(doc_id) -> Document:
    with SessionLocal() as db:
        return db.get(Document, doc_id)


def last_actions(n=3):
    with SessionLocal() as db:
        return [r.action for r in db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(n))]


def test_upload_download_roundtrip(client):
    signup(client, "ayesha")
    r = upload(client)
    assert r.status_code == 201, r.text
    doc = r.json()
    assert doc["filename"] == "minutes.txt" and doc["size"] == len(SECRET) and doc["my_role"] == "owner"
    assert doc["sha256"] == crypto.sha256_hex(SECRET)

    listed = client.get("/documents").json()
    assert [d["id"] for d in listed] == [doc["id"]]

    dl = client.get(f"/documents/{doc['id']}/download")
    assert dl.status_code == 200 and dl.content == SECRET
    assert dl.headers["content-type"] == "application/octet-stream"
    assert "attachment" in dl.headers["content-disposition"]


def test_storage_contains_only_ciphertext(client):
    signup(client, "ayesha")
    doc = get_doc(upload(client).json()["id"])
    blob = storage.blob_path(doc.storage_name).read_bytes()
    assert b"CONFIDENTIAL-MARKER" not in blob and SECRET not in blob
    assert len(blob) == len(SECRET) + 16  # ciphertext + 16-byte GCM tag
    assert "minutes" not in doc.storage_name  # random name, no filename leak


def test_database_holds_only_wrapped_key(client):
    signup(client, "ayesha")
    doc = get_doc(upload(client).json()["id"])
    assert len(doc.wrapped_dek) == 60  # nonce(12) + encrypted 32-byte key + tag(16)
    dek = crypto.unwrap_dek(doc.wrapped_dek, doc.id.encode())  # only works with MASTER_KEY
    assert dek not in doc.wrapped_dek


def test_each_upload_gets_its_own_key_and_nonce(client):
    signup(client, "ayesha")
    a = get_doc(upload(client).json()["id"])
    b = get_doc(upload(client).json()["id"])
    assert a.nonce != b.nonce and a.wrapped_dek != b.wrapped_dek
    assert storage.blob_path(a.storage_name).read_bytes() != storage.blob_path(b.storage_name).read_bytes()


def test_tampered_file_is_refused(client):
    signup(client, "ayesha")
    doc = get_doc(upload(client).json()["id"])
    path = storage.blob_path(doc.storage_name)
    raw = bytearray(path.read_bytes())
    raw[5] ^= 0x01  # flip a single bit outside the app
    path.write_bytes(bytes(raw))

    r = client.get(f"/documents/{doc.id}/download")
    assert r.status_code == 409
    assert last_actions(1) == ["INTEGRITY_FAIL"]


def test_swapping_two_files_on_disk_is_detected(client):
    signup(client, "ayesha")
    a = get_doc(upload(client, b"file A contents").json()["id"])
    b = get_doc(upload(client, b"file B contents").json()["id"])
    pa, pb = storage.blob_path(a.storage_name), storage.blob_path(b.storage_name)
    da, db_ = pa.read_bytes(), pb.read_bytes()
    pa.write_bytes(db_)
    pb.write_bytes(da)
    assert client.get(f"/documents/{a.id}/download").status_code == 409


def test_other_users_get_404_for_everything(client, make_client):
    signup(client, "ayesha")
    doc_id = upload(client).json()["id"]
    bilal = signup(make_client(), "bilal")

    assert bilal.get("/documents").json() == []
    for method, path in [
        ("GET", f"/documents/{doc_id}"),
        ("GET", f"/documents/{doc_id}/download"),
        ("DELETE", f"/documents/{doc_id}"),
    ]:
        r = bilal.request(method, path)
        assert r.status_code == 404, (method, path, r.status_code)
    # same answer as a document that doesn't exist at all
    assert bilal.get("/documents/00000000-0000-0000-0000-000000000000").status_code == 404
    assert "ACCESS_DENIED" in last_actions(4)
    assert client.get(f"/documents/{doc_id}/download").content == SECRET  # owner unaffected


def test_requires_sign_in(client, make_client):
    signup(client, "ayesha")
    doc_id = upload(client).json()["id"]
    anon = make_client()
    assert anon.get("/documents").status_code == 401
    assert anon.get(f"/documents/{doc_id}/download").status_code == 401
    assert upload(anon).status_code == 401


def test_delete_removes_record_and_ciphertext(client):
    signup(client, "ayesha")
    doc = get_doc(upload(client).json()["id"])
    assert client.delete(f"/documents/{doc.id}").status_code == 204
    assert get_doc(doc.id) is None
    assert not storage.blob_path(doc.storage_name).exists()
    assert client.get(f"/documents/{doc.id}").status_code == 404


def test_blocked_type_size_limit_and_path_in_filename(client):
    signup(client, "ayesha")
    assert upload(client, name="evil.html").status_code == 415
    assert upload(client, name="run.exe").status_code == 415
    assert upload(client, data=b"").status_code == 400
    assert upload(client, data=b"x" * (10 * 1024 * 1024 + 1)).status_code == 413
    r = upload(client, name="../../etc/notes.txt")
    assert r.status_code == 201 and r.json()["filename"] == "notes.txt"


def test_upload_and_download_are_audited_without_content(client):
    signup(client, "ayesha")
    doc_id = upload(client).json()["id"]
    client.get(f"/documents/{doc_id}/download")
    with SessionLocal() as db:
        rows = db.scalars(select(AuditLog)).all()
    assert {"UPLOAD", "DOWNLOAD"} <= {r.action for r in rows}
    assert all("CONFIDENTIAL" not in (r.details or "") for r in rows)
