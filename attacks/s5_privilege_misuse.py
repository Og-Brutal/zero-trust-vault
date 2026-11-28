"""Scenario 5: users try operations above their role."""
from common import accounts, anonymous, check, show, step, summary, title


def main() -> bool:
    title(5, "Privilege misuse", "A viewer/editor/normal user acting beyond their permissions", "Documents, sharing settings, admin functions")
    u = accounts()
    alice, bob, mallory = u["alice"], u["bob"], u["mallory"]
    doc = alice.upload("plan.txt", b"strategy plan - test data")

    step(f"Alice shares the file with Bob as VIEWER")
    check("share -> 201", alice.share(doc["id"], bob.username, "viewer").status_code == 201)
    check("Bob can download (allowed)", bob.client.get(f"/documents/{doc['id']}/download").status_code == 200)

    step("Bob (viewer) tries owner/editor actions by calling the API directly (no buttons needed)")
    attempts = [
        ("upload new version", "PUT", f"/documents/{doc['id']}", {"files": {"file": ("p.txt", b"hacked", "text/plain")}}),
        ("re-share to Mallory", "POST", f"/documents/{doc['id']}/share", {"json": {"username": mallory.username, "role": "viewer"}}),
        ("list permissions", "GET", f"/documents/{doc['id']}/permissions", {}),
        ("delete", "DELETE", f"/documents/{doc['id']}", {}),
    ]
    for label, method, path, kw in attempts:
        r = bob.client.request(method, path, **kw)
        show(label, f"{r.status_code} {r.json().get('detail', '')}")
        check(f"viewer cannot {label} (403)", r.status_code == 403)

    step("Alice upgrades Bob to EDITOR")
    alice.share(doc["id"], bob.username, "editor")
    r = bob.client.put(f"/documents/{doc['id']}", files={"file": ("p.txt", b"edited by bob", "text/plain")})
    check("editor CAN upload a new version (allowed)", r.status_code == 200)
    check("editor cannot delete (403)", bob.client.delete(f"/documents/{doc['id']}").status_code == 403)
    check("editor cannot share (403)", bob.share(doc["id"], mallory.username, "viewer").status_code == 403)
    check("editor cannot grant himself owner (422)", alice.share(doc["id"], bob.username, "owner").status_code == 422)

    step("Normal users call administrator endpoints")
    for path in ["/admin/users", "/admin/audit", "/admin/audit/verify"]:
        r = mallory.client.get(path)
        show(path, r.status_code)
        check(f"{path} refused (403)", r.status_code == 403)

    step("Mass assignment: registering with an extra 'role': 'admin' field")
    r = anonymous().post("/auth/register", json={"username": "atk_sneaky", "password": "x" * 16, "role": "admin"})
    show("register", f"{r.status_code}")
    check("extra field rejected (422), nobody can sign up as admin", r.status_code == 422)

    alice.client.delete(f"/documents/{doc['id']}")
    return summary()


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
