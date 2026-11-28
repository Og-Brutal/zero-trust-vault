"""Scenario 6: access is revoked; the user tries again."""
import hashlib

from common import accounts, audit_rows_for, check, note, show, step, summary, title


def main() -> bool:
    title(6, "Access after revocation", "A former collaborator keeps using a shared document", "Alice's shared document")
    u = accounts()
    alice, bob = u["alice"], u["bob"]
    content = b"Q3 board pack - test data"
    doc = alice.upload("board-pack.txt", content)

    step("Alice shares with Bob (viewer); Bob downloads a copy")
    alice.share(doc["id"], bob.username, "viewer")
    copy = bob.client.get(f"/documents/{doc['id']}/download").content
    check("Bob's download works while shared", copy == content)

    step("Alice revokes Bob's access")
    bob_id = bob.client.get("/auth/me").json()["id"]
    r = alice.client.delete(f"/documents/{doc['id']}/share/{bob_id}")
    check("revoke -> 204", r.status_code == 204)

    step("Bob tries again with the SAME session (no re-login)")
    for label, path in [("download", f"/documents/{doc['id']}/download"), ("metadata", f"/documents/{doc['id']}")]:
        r = bob.client.get(path)
        show(label, r.status_code)
        check(f"{label} refused immediately (404)", r.status_code == 404)
    check("document gone from Bob's list", all(d["id"] != doc["id"] for d in bob.client.get("/documents").json()))
    rows = audit_rows_for(alice.username, "REVOKE")
    check("revocation recorded in audit log", bool(rows))

    step("Time-limited sharing")
    r = alice.share(doc["id"], bob.username, "viewer", days=1)
    show("expires_at", r.json()["expires_at"])
    check("grant has an expiry date", r.json()["expires_at"] is not None)
    alice.client.delete(f"/documents/{doc['id']}/share/{bob_id}")

    step("Limitation: the copy Bob downloaded earlier")
    show("Bob's local copy SHA-256", hashlib.sha256(copy).hexdigest()[:32] + "…")
    check("the earlier copy still exists outside the system (cannot be recalled)", copy == content)
    note(
        "Revocation stops all future access on the very next request, because every request re-checks the "
        "permissions table. It cannot recall data already downloaded. Mitigations: share as viewer only when needed, "
        "use short expiry, watermark downloads, or move to a view-only (no download) mode for sensitive files."
    )
    alice.client.delete(f"/documents/{doc['id']}")
    return summary()


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
