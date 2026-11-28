"""Document encryption: AES-256-GCM with envelope encryption.

  * Every document gets its own random 256-bit data encryption key (DEK).
  * The file is encrypted with AES-256-GCM under the DEK and a random 96-bit nonce.
    The document's ID is passed as associated data (AAD), so a ciphertext only
    decrypts as *that* document; swapping two files on disk is detected.
  * The DEK is itself encrypted ("wrapped") with the MASTER_KEY (the KEK), also
    AES-256-GCM, and only the wrapped form is stored in the database.
  * The MASTER_KEY lives in the server's environment (.env), never in the DB or
    the storage folder.

All primitives come from the `cryptography` package (OpenSSL); nothing here
implements a cipher by hand.
"""
import hashlib
import os

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.config import get_settings

NONCE_LEN = 12  # 96-bit nonce, the recommended size for GCM


class IntegrityError(Exception):
    """Ciphertext, nonce, AAD or key don't match: the data was changed or swapped."""


def _master_key() -> bytes:
    return get_settings().key_bytes("MASTER_KEY")


def new_dek() -> bytes:
    return AESGCM.generate_key(bit_length=256)


def encrypt(dek: bytes, plaintext: bytes, aad: bytes) -> tuple[bytes, bytes]:
    """Returns (nonce, ciphertext_with_tag). A fresh random nonce every call."""
    nonce = os.urandom(NONCE_LEN)
    return nonce, AESGCM(dek).encrypt(nonce, plaintext, aad)


def decrypt(dek: bytes, nonce: bytes, ciphertext: bytes, aad: bytes) -> bytes:
    try:
        return AESGCM(dek).decrypt(nonce, ciphertext, aad)
    except InvalidTag as exc:
        raise IntegrityError("authentication tag check failed") from exc


def wrap_dek(dek: bytes, aad: bytes) -> bytes:
    """Encrypt a DEK under the master key. Stored format: nonce(12) || ciphertext+tag(48)."""
    nonce, ct = encrypt(_master_key(), dek, aad)
    return nonce + ct


def unwrap_dek(wrapped: bytes, aad: bytes) -> bytes:
    return decrypt(_master_key(), wrapped[:NONCE_LEN], wrapped[NONCE_LEN:], aad)


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()
