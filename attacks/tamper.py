"""Demo helper: flip one bit in a stored document, and put it back afterwards.

For screenshots / live demos on YOUR OWN local app only.

    backend/.venv/bin/python attacks/tamper.py "report.pdf"            # tamper (keeps a backup)
    backend/.venv/bin/python attacks/tamper.py "report.pdf" --restore  # undo
"""
import shutil
import sqlite3
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent / "backend"


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    filename, restore = sys.argv[1], "--restore" in sys.argv[2:]

    rows = sqlite3.connect(BACKEND / "app.db").execute(
        "SELECT storage_name FROM documents WHERE filename = ? ORDER BY updated_at DESC", (filename,)
    ).fetchall()
    if not rows:
        print(f"No document named '{filename}'. Use the exact file name shown in the vault.")
        return 1
    blob = BACKEND / "storage" / f"{rows[0][0]}.bin"
    backup = blob.with_suffix(".bin.demo-backup")

    if restore:
        if not backup.exists():
            print("Nothing to restore (no backup found).")
            return 1
        shutil.move(backup, blob)
        print(f"Restored {blob.name}. Verify will show 'Intact' again.")
        return 0

    if backup.exists():
        print("Already tampered. Run with --restore first.")
        return 1
    shutil.copy2(blob, backup)
    data = bytearray(blob.read_bytes())
    data[5] ^= 0x01
    blob.write_bytes(bytes(data))
    print(f"Flipped one bit in {blob.name} ('{filename}'). Backup saved.")
    print("Now press Verify / Download on that file in the browser.")
    print(f'Undo with: backend/.venv/bin/python attacks/tamper.py "{filename}" --restore')
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
