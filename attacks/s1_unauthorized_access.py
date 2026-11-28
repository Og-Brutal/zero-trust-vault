"""Scenario 1: a user tries to open a document they were never given access to."""
from common import accounts, anonymous, audit_rows_for, check, show, step, summary, title


def main() -> bool:
    title(1, "Unauthorized document access", "A signed-in user reads someone else's confidential file", "Alice's document (confidentiality)")
    u = accounts()
    alice, mallory = u["alice"], u["mallory"]

    step(f"Alice ({alice.username}) uploads a confidential file")
    doc = alice.upload("salaries-2026.txt", b"CONFIDENTIAL salary list - test data only")
    show("document id", doc["id"])

    step(f"Mallory ({mallory.username}) lists her documents")
    listed = mallory.client.get("/documents").json()
    check("Alice's file does not appear in Mallory's list", all(d["id"] != doc["id"] for d in listed))

    step("Mallory requests the document directly by its ID")
    for label, path in [
        ("metadata", f"/documents/{doc['id']}"),
        ("download", f"/documents/{doc['id']}/download"),
        ("verify", f"/documents/{doc['id']}/verify"),
        ("permissions", f"/documents/{doc['id']}/permissions"),
    ]:
        r = mallory.client.get(path)
        show(f"GET {label}", f"{r.status_code} {r.json().get('detail')}")
        check(f"{label}: refused with 404 (same as a missing document)", r.status_code == 404)

    step("An anonymous request (no session cookie)")
    r = anonymous().get(f"/documents/{doc['id']}/download")
    show("GET download", f"{r.status_code} {r.json().get('detail')}")
    check("anonymous request refused with 401", r.status_code == 401)

    step("Audit log")
    rows = audit_rows_for(mallory.username, "ACCESS_DENIED")
    for row in rows[:4]:
        show(f"#{row[0]}", f"{row[1]} {row[2]} ({row[3]})")
    check("every denied attempt was recorded as ACCESS_DENIED", len(rows) >= 4)

    step("Owner is unaffected")
    check("Alice can still download her file", alice.client.get(f"/documents/{doc['id']}/download").status_code == 200)
    alice.client.delete(f"/documents/{doc['id']}")  # clean up
    return summary()


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
