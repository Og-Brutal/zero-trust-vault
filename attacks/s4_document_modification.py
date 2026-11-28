"""Scenario 4: a stored file is changed outside the app (directly on disk)."""
from common import accounts, audit_rows_for, blob_path_for, check, note, restore_file, show, step, summary, title


def main() -> bool:
    title(4, "Document modification outside the app", "Tampering with ciphertext on disk; swapping files", "Integrity of stored documents")
    alice = accounts()["alice"]
    original = b"Invoice 2041: pay PKR 12,000 to account 0001 - test data"
    doc = alice.upload("invoice.txt", original)
    other = alice.upload("other.txt", b"a different file - test data")

    step("Baseline: the file verifies and downloads")
    check("verify -> ok", alice.client.get(f"/documents/{doc['id']}/verify").json()["ok"] is True)

    path = blob_path_for(doc["id"])
    step(f"Attacker flips ONE bit in {path.name}")
    with restore_file(path):
        raw = bytearray(path.read_bytes())
        raw[10] ^= 0x01
        path.write_bytes(bytes(raw))
        show("byte 10 before -> after", f"{raw[10] ^ 0x01:#04x} -> {raw[10]:#04x}")

        r = alice.client.get(f"/documents/{doc['id']}/download")
        show("download", f"{r.status_code} {r.json().get('detail', '')[:70]}")
        check("download refused with 409 (no modified data is returned)", r.status_code == 409)
        v = alice.client.get(f"/documents/{doc['id']}/verify").json()
        show("verify", v)
        check("verify reports the file as modified", v["ok"] is False)
    step("File restored from backup")
    check("verify -> ok again", alice.client.get(f"/documents/{doc['id']}/verify").json()["ok"] is True)

    step("Attacker swaps two encrypted files on disk (both valid ciphertexts)")
    p1, p2 = blob_path_for(doc["id"]), blob_path_for(other["id"])
    with restore_file(p1), restore_file(p2):
        a, b = p1.read_bytes(), p2.read_bytes()
        p1.write_bytes(b)
        p2.write_bytes(a)
        r = alice.client.get(f"/documents/{doc['id']}/download")
        check("swapped file refused (document ID is bound in as GCM associated data)", r.status_code == 409)

    step("Attacker deletes the stored file")
    with restore_file(path):
        path.unlink()
        check("verify reports it missing", alice.client.get(f"/documents/{doc['id']}/verify").json()["ok"] is False)

    step("Audit log")
    rows = audit_rows_for(alice.username, "INTEGRITY_FAIL")
    for row in rows[:3]:
        show(f"#{row[0]}", f"{row[1]} ({row[3]})")
    check("integrity failures were recorded", len(rows) >= 1)
    check("after restore the original content downloads", alice.client.get(f"/documents/{doc['id']}/download").content == original)

    note(
        "Detection, not prevention: someone with disk access can still destroy or corrupt files; the app only "
        "guarantees it will never serve modified data. Fix: off-site backups so a corrupted file can be restored."
    )
    alice.client.delete(f"/documents/{doc['id']}")  # clean up
    alice.client.delete(f"/documents/{other['id']}")
    return summary()


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
