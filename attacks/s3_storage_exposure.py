"""Scenario 3: an attacker gets a copy of the storage folder and the database file."""
import math
from collections import Counter

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from common import STORAGE, accounts, blob_path_for, check, db, note, show, step, summary, title

MARKER = b"PATIENT-RECORD-7731"


def entropy(data: bytes) -> float:
    counts = Counter(data)
    return -sum(c / len(data) * math.log2(c / len(data)) for c in counts.values())


def main() -> bool:
    title(3, "Storage exposure", "Theft of the storage folder and/or app.db (backup leak, stolen disk)", "Document contents and keys")
    alice = accounts()["alice"]

    step("Alice uploads a file containing a recognisable marker")
    plaintext = (MARKER + b" blood type O+, diagnosis: test data only. ") * 40
    doc = alice.upload("medical-record.txt", plaintext)
    show("plaintext size", f"{len(plaintext)} bytes")

    step("Attacker reads every file in backend/storage/")
    blobs = list(STORAGE.glob("*.bin"))
    show("files found", len(blobs))
    show("example file name", blobs[0].name if blobs else "-")
    found = [b for b in blobs if MARKER in b.read_bytes()]
    check("marker text not found in any stored file", not found)
    check("no stored file name reveals the original name", all("medical" not in b.name for b in blobs))

    blob = blob_path_for(doc["id"]).read_bytes()
    show("this document on disk", f"{len(blob)} bytes = {len(plaintext)} + 16-byte GCM tag")
    show("first 32 bytes (hex)", blob[:32].hex())
    show("entropy (bits per byte)", f"{entropy(blob):.3f} of 8.000 (plaintext: {entropy(plaintext):.3f})")
    check("ciphertext looks random (entropy > 7.5)", entropy(blob) > 7.5)

    step("Attacker also has app.db: what does the documents table reveal?")
    with db() as c:
        row = c.execute(
            "SELECT d.filename, d.size, u.username, d.created_at, d.sha256, length(d.wrapped_dek), d.nonce "
            "FROM documents d JOIN users u ON u.id = d.owner_id WHERE d.id = ?",
            (doc["id"],),
        ).fetchone()
        hashes = c.execute("SELECT substr(password_hash, 1, 31) FROM users WHERE username = ?", (alice.username,)).fetchone()
    show("filename", row[0])
    show("size / owner / time", f"{row[1]} bytes / {row[2]} / {row[3]}")
    show("sha256 of plaintext", row[4][:32] + "…")
    show("wrapped data key", f"{row[5]} bytes (encrypted with the master key)")
    show("password stored as", hashes[0] + "…")
    check("passwords are Argon2id hashes, not plaintext", hashes[0].startswith("$argon2id$"))

    step("Attacker tries to decrypt the file with what is in the database")
    with db() as c:
        wrapped, nonce = c.execute("SELECT wrapped_dek, nonce FROM documents WHERE id = ?", (doc["id"],)).fetchone()
    attempts = {
        "wrapped key used as the AES key": wrapped[12:44],
        "random 256-bit key": AESGCM.generate_key(256),
    }
    for label, key in attempts.items():
        try:
            AESGCM(key).decrypt(nonce, blob, doc["id"].encode())
            ok = False
        except (InvalidTag, ValueError):
            ok = True
        check(f"decryption fails ({label})", ok)

    note(
        "What CAN be learned from a storage + DB copy: file names, sizes, owners, timestamps, who shared with whom, "
        "SHA-256 of contents (lets an attacker confirm a guessed file), Argon2id password hashes (offline guessing, "
        "slow by design). What CANNOT: any file contents or data keys, without the MASTER_KEY in backend/.env. "
        "Limitation: if the server's .env is stolen too, everything can be decrypted. Fix: keep the master key in "
        "a KMS/HSM or derive it from a secret entered at startup; encrypt file names."
    )
    alice.client.delete(f"/documents/{doc['id']}")  # clean up
    return summary()


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
