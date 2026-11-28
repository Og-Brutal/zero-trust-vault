"""Request/response shapes. Pydantic rejects anything that doesn't match."""
from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator, model_validator

USERNAME_PATTERN = r"^[a-z0-9_.-]{3,32}$"

# SQLite hands back naive datetimes. Everything is stored in UTC, so mark it as
# UTC; otherwise browsers read the time as local and show it hours off.
UTCDatetime = Annotated[datetime, AfterValidator(lambda d: d if d.tzinfo else d.replace(tzinfo=timezone.utc))]


class RegisterIn(BaseModel):
    model_config = ConfigDict(extra="forbid")  # e.g. a sneaked-in "role": "admin" is rejected

    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=12, max_length=128)

    @field_validator("username", mode="before")
    @classmethod
    def _normalise(cls, v: str) -> str:
        return v.strip().lower() if isinstance(v, str) else v

    @field_validator("username")
    @classmethod
    def _pattern(cls, v: str) -> str:
        import re

        if not re.fullmatch(USERNAME_PATTERN, v):
            raise ValueError("3-32 characters: lowercase letters, digits, . _ -")
        return v

    @model_validator(mode="after")
    def _password_not_username(self) -> "RegisterIn":
        if self.password.strip().lower() == self.username:
            raise ValueError("Password must be different from the username")
        return self


class LoginIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)

    @field_validator("username", mode="before")
    @classmethod
    def _normalise(cls, v: str) -> str:
        return v.strip().lower() if isinstance(v, str) else v


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    filename: str
    content_type: str
    size: int
    sha256: str
    owner_id: str
    owner_username: str
    my_role: Literal["owner", "editor", "viewer"]
    shared_with: int = 0  # number of people with access (only filled in for the owner)
    created_at: UTCDatetime
    updated_at: UTCDatetime


class ShareIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=3, max_length=32)
    role: Literal["viewer", "editor"]  # "owner" can't be granted: ownership never transfers
    expires_in_days: int | None = Field(default=None, ge=1, le=365)

    @field_validator("username", mode="before")
    @classmethod
    def _normalise(cls, v: str) -> str:
        return v.strip().lower() if isinstance(v, str) else v


class PermissionOut(BaseModel):
    user_id: str
    username: str
    role: Literal["owner", "editor", "viewer"]
    granted_at: UTCDatetime
    expires_at: UTCDatetime | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    username: str
    role: str
    created_at: UTCDatetime


class VerifyOut(BaseModel):
    ok: bool
    checked_at: UTCDatetime
    sha256: str
    reason: str | None = None


class AuditOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ts: str
    user_id: str | None
    username: str | None
    action: str
    target: str | None
    result: str
    ip: str | None
    details: str | None
    prev_hash: str
    entry_hash: str


class ChainOut(BaseModel):
    ok: bool
    checked: int
    broken_at: int | None
    reason: str | None


class SuspiciousOut(BaseModel):
    username: str
    failed_logins: int
    denied: int
    integrity_failures: int
    last_seen: str
    reasons: list[str]


class AdminUserOut(UserOut):
    is_active: bool
    documents: int
