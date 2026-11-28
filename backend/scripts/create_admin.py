"""Create (or promote) an admin account from the server's terminal.

Usage (from backend/):  python scripts/create_admin.py
Admins can't be created through the API: this needs shell access to the server.
The password is typed with getpass, so it isn't echoed or saved in shell history.
"""
import sys
from getpass import getpass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.database import SessionLocal, init_db  # noqa: E402
from app.models import User  # noqa: E402
from app.schemas import RegisterIn  # noqa: E402
from app.security.passwords import hash_password  # noqa: E402
from app.services import audit  # noqa: E402


def main() -> None:
    init_db()
    username = input("Admin username: ")
    password = getpass("Password (min 12 chars): ")
    if password != getpass("Repeat password: "):
        sys.exit("Passwords don't match.")
    try:
        data = RegisterIn(username=username, password=password)
    except Exception as exc:  # noqa: BLE001
        sys.exit(f"Invalid input: {exc}")

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username == data.username))
        if user:
            user.role = "admin"
            user.password_hash = hash_password(data.password)
            action = "promoted"
        else:
            user = User(username=data.username, password_hash=hash_password(data.password), role="admin")
            db.add(user)
            action = "created"
        db.commit()
        audit.record(db, "ADMIN_CREATED", user=user, details=f"{action} via create_admin.py")
    print(f"Admin '{data.username}' {action}.")


if __name__ == "__main__":
    main()
