"""Password hashing with Argon2id (argon2-cffi).

Defaults follow RFC 9106's recommended profile (memory-hard: 64 MiB, t=3, p=4),
with a random 16-byte salt per hash. The full PHC string
($argon2id$v=19$m=...,t=...,p=...$salt$hash) is stored, so parameters can be
raised later and old hashes upgraded on the next successful login.
"""
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

_ph = PasswordHasher()

# Verified against when the username doesn't exist, so a failed login takes
# the same time either way and doesn't reveal which usernames are registered.
_DUMMY_HASH = _ph.hash("timing-equaliser-not-a-real-password")


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return _ph.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    return _ph.check_needs_rehash(password_hash)
