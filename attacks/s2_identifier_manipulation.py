"""Scenario 2: IDOR. A user swaps the document ID in a request for someone else's."""
import uuid

from common import accounts, check, show, step, summary, title


def main() -> bool:
    title(2, "Identifier manipulation (IDOR)", "Changing an ID in a URL to reach another user's object", "Alice's document and its sharing settings")
    u = accounts()
    alice, bob, mallory = u["alice"], u["bob"], u["mallory"]

    step("Both users upload a file")
    alice_doc = alice.upload("contract.txt", b"Alice contract - test data")
    mallory_doc = mallory.upload("notes.txt", b"Mallory notes - test data")
    show("Alice's doc id", alice_doc["id"])
    show("Mallory's doc id", mallory_doc["id"])

    step("Mallory's own request works")
    r = mallory.client.get(f"/documents/{mallory_doc['id']}/download")
    check("GET /documents/<mallory's id>/download -> 200", r.status_code == 200)

    step("Mallory edits the URL and puts Alice's ID in it")
    for method, path in [
        ("GET", f"/documents/{alice_doc['id']}/download"),
        ("PUT", f"/documents/{alice_doc['id']}"),
        ("DELETE", f"/documents/{alice_doc['id']}"),
        ("POST", f"/documents/{alice_doc['id']}/share"),
    ]:
        kwargs = {}
        if method == "PUT":
            kwargs["files"] = {"file": ("x.txt", b"overwritten", "text/plain")}
        if method == "POST":
            kwargs["json"] = {"username": mallory.username, "role": "editor"}
        r = mallory.client.request(method, path, **kwargs)
        show(f"{method} {path.split('/')[-1] if path.count('/') > 2 else ''}".strip(), r.status_code)
        check(f"{method} on Alice's document refused (404)", r.status_code == 404)

    step("Mallory tries to remove Bob's access to Alice's file through the revoke route")
    alice.share(alice_doc["id"], bob.username, "viewer")
    bob_id = bob.client.get("/auth/me").json()["id"]
    r = mallory.client.delete(f"/documents/{alice_doc['id']}/share/{bob_id}")
    check("revoke with a foreign document ID refused (404)", r.status_code == 404)
    check("Bob still has access afterwards", bob.client.get(f"/documents/{alice_doc['id']}/download").status_code == 200)

    step("Guessing IDs")
    show("ID format", "random UUIDv4 (122 random bits), e.g. " + str(uuid.uuid4()))
    hits = sum(mallory.client.get(f"/documents/{uuid.uuid4()}").status_code != 404 for _ in range(20))
    check("20 random guesses found nothing", hits == 0)

    step("Alice's file is unchanged")
    check("content still the original", alice.client.get(f"/documents/{alice_doc['id']}/download").content == b"Alice contract - test data")
    alice.client.delete(f"/documents/{alice_doc['id']}")  # clean up
    mallory.client.delete(f"/documents/{mallory_doc['id']}")
    return summary()


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
