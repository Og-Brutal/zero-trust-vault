"""Request/response shapes. Pydantic rejects anything that doesn't match."""
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

USERNAME_PATTERN = r"^[a-z0-9_.-]{3,32}$"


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


class LoginIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=256)

    @field_validator("username", mode="before")
    @classmethod
    def _normalise(cls, v: str) -> str:
        return v.strip().lower() if isinstance(v, str) else v


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    username: str
    role: str
    created_at: datetime
