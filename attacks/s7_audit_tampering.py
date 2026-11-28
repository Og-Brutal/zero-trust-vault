"""Scenario 7: someone edits or deletes audit log entries to hide what they did."""
import sqlite3

from common import accounts, check, db, limitation, note, restore_database, show, step, summary, title


def verify() -> dict:
    # Same verifier the admin "Check chain" button uses (needs AUDIT_HMAC_KEY from backend/.env).
    from app.database import SessionLocal
    from app.services.audit import verify_chain

    with SessionLocal() as s:
        return verify_chain(s)


def main() -> bool:
    title(7, "Audit log tampering", "Covering tracks by editing or deleting audit records", "Audit trail (accountability)")
    mallory = accounts()["mallory"]

    step("Mallory does something suspicious that gets logged")
    mallory.client.get("/documents/00000000-0000-0000-0000-000000000000/download")
    with db() as c:
        target_id, action = c.execute(
            "SELECT id, action FROM audit_logs WHERE username = ? ORDER BY id DESC LIMIT 1", (mallory.username,)
        ).fetchone()
    show("entry to hide", f"#{target_id} {action}")
    check("chain verifies before tampering", verify()["ok"])

    step("Attempt 1: edit the row through SQL (what the app, or an SQL injection, could do)")
    with db() as c:
        try:
            c.execute("UPDATE audit_logs SET action = 'VIEW', result = 'ok' WHERE id = ?", (target_id,))
            blocked = False
        except sqlite3.DatabaseError as e:
            blocked = True
            show("database says", str(e))
    check("UPDATE blocked by the append-only trigger", blocked)

    step("Attempt 2: delete the row")
    with db() as c:
        try:
            c.execute("DELETE FROM audit_logs WHERE id = ?", (target_id,))
            blocked = False
        except sqlite3.DatabaseError as e:
            blocked = True
            show("database says", str(e))
    check("DELETE blocked by the append-only trigger", blocked)

    with restore_database():
        step("Attempt 3: attacker with the database FILE drops the triggers and rewrites the entry")
        with db() as c:
            c.execute("DROP TRIGGER audit_logs_no_update")
            c.execute("DROP TRIGGER audit_logs_no_delete")
            c.execute("UPDATE audit_logs SET action = 'VIEW', result = 'ok', details = NULL WHERE id = ?", (target_id,))
        report = verify()
        show("chain check", report)
        check(f"tampering detected at the exact entry (#{target_id})", report["ok"] is False and report["broken_at"] == target_id)

    with restore_database():
        step("Attempt 4: attacker deletes an entry from the MIDDLE of the log")
        with db() as c:
            middle = c.execute("SELECT id FROM audit_logs WHERE id < ? ORDER BY id DESC LIMIT 1 OFFSET 3", (target_id,)).fetchone()[0]
            c.execute("DROP TRIGGER audit_logs_no_delete")
            c.execute("DELETE FROM audit_logs WHERE id = ?", (middle,))
        report = verify()
        show(f"deleted #{middle}, chain check", report)
        check("deletion detected (the following entry no longer links back)", report["ok"] is False)

    with restore_database():
        step("Attempt 5: attacker deletes the NEWEST entry (cuts the tail of the chain)")
        with db() as c:
            c.execute("DROP TRIGGER audit_logs_no_delete")
            c.execute("DELETE FROM audit_logs WHERE id = ?", (target_id,))
        report = verify()
        show(f"deleted #{target_id}, chain check", report)
        limitation(
            "removing the newest entries is NOT detected by the chain alone: what remains is still a valid chain",
            report["ok"] is True,
        )

    step("Database restored from snapshot")
    check("chain verifies again and triggers are back", verify()["ok"])
    with db() as c:
        triggers = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type = 'trigger'")]
    show("triggers", triggers)

    note(
        "Two layers: triggers stop edits through normal SQL; the HMAC chain detects edits and deletions in the "
        "middle by someone who bypasses the triggers. Limitations found: (1) truncating the newest entries leaves a "
        "valid shorter chain; (2) an attacker who also steals AUDIT_HMAC_KEY could recompute a valid chain. Fix for "
        "both: regularly anchor the latest entry's hash and count outside the server (e.g. send it to a separate log "
        "server or WORM storage); a shorter or different chain then no longer matches the anchor."
    )
    return summary()


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
