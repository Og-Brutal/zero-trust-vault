"""Per-IP rate limiting (slowapi) to slow down password guessing."""
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import get_settings

limiter = Limiter(key_func=get_remote_address)


def login_limit() -> str:
    return get_settings().LOGIN_RATE_LIMIT
