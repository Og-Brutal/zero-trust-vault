# Security Testing Report (Part 3)

All tests were run **only against our own application** on `localhost`, using test accounts the
scripts create themselves (`atk_alice_*`, `atk_bob_*`, `atk_mallory_*`) and test data. Scripts that
modify the database or storage files take a backup first and restore it afterwards.

## How to reproduce

```bash
# backend running on http://localhost:8000
backend/.venv/bin/python attacks/run_all.py        # all 7 scenarios
backend/.venv/bin/python attacks/run_all.py 3 7    # selected scenarios
cd backend && .venv/bin/pytest -q                  # 45 automated tests
```

The full console output of every scenario is saved in [`docs/evidence/`](evidence/) (`scenario-1.txt` … `scenario-7.txt`).
Screenshots of the same behaviour in the web UI go in `docs/screenshots/`.

## Summary

| # | Scenario | Checks | Result | Limitation found |
|---|---|---|---|---|
| 1 | Unauthorized document access | 8/8 | ✅ Blocked | — |
| 2 | Identifier manipulation (IDOR) | 9/9 | ✅ Blocked | — |
| 3 | Storage exposure | 6/6 | ✅ Contents protected | Metadata visible; `.env` theft defeats encryption |
| 4 | Document modification | 8/8 | ✅ Detected, never served | Detection only, not prevention |
| 5 | Privilege misuse | 14/14 | ✅ Blocked | — |
| 6 | Permission revocation | 8/8 | ✅ Immediate | Downloaded copies can't be recalled |
| 7 | Audit tampering | 6/6 | ✅ Blocked / detected | Tail truncation undetected; HMAC key theft |

---

## Scenario 1: Unauthorized document access
**Threat:** a signed-in user reads a document that was never shared with them. **Asset:** confidentiality of the owner's document.

**Steps** (`attacks/s1_unauthorized_access.py`)
1. Alice uploads `salaries-2026.txt`.
2. Mallory lists her documents, then requests Alice's document by ID: metadata, download, verify, permissions.
3. An anonymous client (no cookie) requests the download.
4. Read the audit log.

| | Expected | Actual |
|---|---|---|
| Mallory's list | Alice's file absent | Absent |
| Mallory's 4 direct requests | Refused, no hint the file exists | `404 Document not found` for all 4 |
| Anonymous request | Refused | `401 Not signed in` |
| Audit | Each attempt logged | 4 × `ACCESS_DENIED … denied` |
| Owner | Unaffected | Alice downloads normally |

**Why it works:** every document route calls `authorize()` (`backend/app/security/authz.py`), which looks up the caller's role for that document on every request and denies by default. Unknown and forbidden documents both return 404, so IDs can't be probed.

**Evidence:** `docs/evidence/scenario-1.txt`. **Limitation:** none found.

---

## Scenario 2: Identifier manipulation (IDOR)
**Threat:** changing an ID in a URL to reach another user's object. **Asset:** Alice's document and its sharing settings.

**Steps** (`attacks/s2_identifier_manipulation.py`)
1. Alice and Mallory each upload a file. Mallory's own download works (200).
2. Mallory swaps in Alice's document ID on `GET …/download`, `PUT` (replace), `DELETE` and `POST …/share`.
3. Mallory calls the revoke route `DELETE /documents/<alice's id>/share/<bob's id>`.
4. Mallory sends 20 requests with random UUIDs.

| | Expected | Actual |
|---|---|---|
| Swapped-ID requests (4 methods) | Refused | `404` for all |
| Revoke through foreign ID | Refused, Bob keeps access | `404`; Bob still downloads |
| Guessing | Nothing found | 0 / 20 hits (IDs are random UUIDv4) |
| Alice's file | Unchanged | Original content |

**Evidence:** `docs/evidence/scenario-2.txt`. **Limitation:** none found. Note that the defence is the server-side check, not the random IDs; random IDs only stop enumeration.

---

## Scenario 3: Storage exposure
**Threat:** an attacker obtains a copy of `backend/storage/` and `backend/app.db` (leaked backup, stolen disk). **Asset:** document contents and keys.

**Steps** (`attacks/s3_storage_exposure.py`)
1. Alice uploads `medical-record.txt` containing the marker `PATIENT-RECORD-7731`.
2. The attacker searches every stored file for the marker and inspects the bytes.
3. The attacker reads the `documents` and `users` tables.
4. The attacker tries to decrypt the file with what the database contains.

| | Expected | Actual |
|---|---|---|
| Marker in any stored file | Not found | Not found in any of 16 files |
| File names on disk | Reveal nothing | Random names, e.g. `5c1e…7b.bin` |
| Stored bytes | Random-looking | 2496 bytes = 2480 + 16-byte tag; entropy **7.93** bits/byte (plaintext 4.72) |
| Passwords in DB | Hashed | `$argon2id$v=19$m=65536,t=3,p=4$…` |
| Decrypt with the wrapped key, or a random key | Fails | GCM `InvalidTag` in both cases |

**What can be learned:** file names, sizes, owners, timestamps, who shared with whom, the SHA-256 of each plaintext (an attacker can confirm a guessed file), and Argon2id password hashes (offline guessing, slow by design).
**What cannot:** any document contents or data keys. These require the `MASTER_KEY`, which is only in `backend/.env`.

**Limitations & fixes**
- If `.env` is stolen together with the data, everything can be decrypted. *Fix:* keep the master key in a KMS/HSM or load it from a passphrase at startup.
- Metadata (file names) is in plaintext. *Fix:* encrypt file names with the document key.

**Evidence:** `docs/evidence/scenario-3.txt`.

---

## Scenario 4: Document modification outside the application
**Threat:** someone with disk access alters, swaps or deletes stored ciphertext. **Asset:** integrity of stored documents.

**Steps** (`attacks/s4_document_modification.py`; each change is undone from a backup)
1. Flip **one bit** in the stored file, then download and verify.
2. Swap two valid encrypted files on disk.
3. Delete the stored file.

| | Expected | Actual |
|---|---|---|
| One flipped bit: download | Refused | `409` "failed its integrity check", nothing returned |
| One flipped bit: verify | Reports modified | `ok: false, reason: authentication tag check failed` |
| Swapped files | Detected | `409`: the document ID is GCM *associated data*, so a ciphertext only decrypts as its own document |
| Deleted file | Detected | `verify → ok: false` (stored file is missing) |
| Audit | Logged | `INTEGRITY_FAIL` entries |
| After restore | Works | Original content downloads |

There are two independent checks: the AES-GCM authentication tag, then the SHA-256 recorded at upload.

**Limitation:** detection, not prevention. An attacker with disk access can still destroy files; the app guarantees only that it never serves modified data. *Fix:* off-site, versioned backups.

**Evidence:** `docs/evidence/scenario-4.txt`.

---

## Scenario 5: Privilege misuse
**Threat:** a user performs an action above their role by calling the API directly (no UI needed). **Asset:** documents, sharing settings, admin functions.

**Steps** (`attacks/s5_privilege_misuse.py`)
1. Alice shares with Bob as **viewer**. Bob calls replace, re-share, list permissions, delete.
2. Alice upgrades Bob to **editor**. Bob replaces (allowed), then tries delete, share, and becoming owner.
3. A normal user calls `/admin/users`, `/admin/audit`, `/admin/audit/verify`.
4. Registration with an extra `"role": "admin"` field.

| | Expected | Actual |
|---|---|---|
| Viewer: replace / share / permissions / delete | Refused | `403` for all four |
| Editor: replace | Allowed | `200`, stored with a **new** key |
| Editor: delete / share | Refused | `403` |
| Granting `owner` | Impossible | `422` (only `viewer`/`editor` accepted) |
| Normal user on admin routes | Refused | `403` ×3 |
| Self-registering as admin | Impossible | `422` (unknown fields rejected) |

**Evidence:** `docs/evidence/scenario-5.txt`. **Limitation:** none found.

---

## Scenario 6: Access after revocation
**Threat:** a former collaborator keeps using a document after access is removed. **Asset:** Alice's shared document.

**Steps** (`attacks/s6_permission_revocation.py`)
1. Alice shares with Bob; Bob downloads a copy.
2. Alice revokes. Bob retries **with the same session**.
3. Alice shares again with a 1-day expiry.

| | Expected | Actual |
|---|---|---|
| Bob's requests after revoke | Refused on the next request | `404` immediately; file gone from his list |
| Audit | Revocation logged | `REVOKE` entry |
| Expiring grant | Has an end date | `expires_at` = now + 1 day; expired grants are treated as no access |
| Bob's earlier download | Still on his device | Still exists (SHA-256 shown in evidence) |

**Limitation:** revocation can't recall copies already downloaded. *Mitigations:* share as viewer only when needed, use short expiry, add download watermarks, or offer a view-only (no download) mode for sensitive files.

**Evidence:** `docs/evidence/scenario-6.txt`.

---

## Scenario 7: Audit log tampering
**Threat:** someone edits or deletes audit records to hide what they did. **Asset:** the audit trail (accountability).

**Steps** (`attacks/s7_audit_tampering.py`; the database is snapshotted and restored)
1. Mallory triggers an `ACCESS_DENIED` entry. Chain verifies.
2. `UPDATE` that entry through SQL. `DELETE` it.
3. As an attacker with the database **file**: drop the triggers and rewrite the entry.
4. Delete an entry from the **middle** of the log.
5. Delete the **newest** entry.

| | Expected | Actual |
|---|---|---|
| SQL `UPDATE` / `DELETE` | Blocked | `audit log is append-only` (SQLite triggers) |
| Rewrite after dropping triggers | Detected at that entry | `ok: false, broken_at: <that id>, row contents changed` |
| Delete a middle entry | Detected | `ok: false, previous row missing or changed` |
| Delete the newest entry | — | **Not detected**: the remaining shorter chain is still valid |
| After restore | Clean | Chain verifies, triggers present |

**Limitations found & fixes**
1. **Tail truncation** (found by this test): removing the most recent entries leaves a valid shorter chain.
2. An attacker who also steals `AUDIT_HMAC_KEY` from `.env` can recompute a valid chain.

*Fix for both:* periodically anchor the latest entry's hash and the entry count outside the server (a separate log server or WORM storage). A shorter or rewritten chain then no longer matches the anchor.

**Evidence:** `docs/evidence/scenario-7.txt`. The same check is available in the UI: **Admin → Audit log → Check chain**.

---

## Automated test suite

45 `pytest` tests in `backend/tests/` cover the same properties without a running server:

| File | Covers |
|---|---|
| `test_auth.py` | Argon2id storage, HttpOnly/SameSite cookie, mass assignment, identical errors for unknown user vs wrong password, logout revocation, forged/`alg:none` tokens, disabled accounts, audit chain edit/delete detection |
| `test_documents.py` | Ciphertext-only storage, wrapped keys, unique key and nonce per file, bit-flip and file-swap detection, 404 for other users, size/type limits, path traversal in filenames |
| `test_sharing.py` | Viewer/editor/owner rights, new key on edit, revocation, expiry, IDOR on the revoke route, admin has no document access, disabling ends sessions |
| `test_integrity_audit.py` | Verify endpoint (tag, missing file, changed hash), append-only triggers, admin audit filters, chain check API, suspicious-activity rules |
