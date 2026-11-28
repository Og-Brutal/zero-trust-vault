# SecureDocs — Secure Document Management System (CS3002 Project Plan)

## Context
CS3002 Information Security semester project. We need a working, defensible Secure Document
Management System plus a report (.docx) and ZIP/GitHub repo. Deadline: **29-Nov-2026**.
Stack chosen by team: **Next.js (frontend) + FastAPI (backend) + SQLite (DB)**.
Project folder `/home/wahab/IS project` is empty — greenfield build.
Environment: Node v26, Python 3.14.

Goal: small but defensible — every security decision justified, and 7 attack scenarios demonstrated.

---

## Final Architecture (target)

```
[Browser: Next.js UI]  --HTTPS/JSON + HttpOnly cookie-->  [FastAPI backend]
                                                             |-- auth / RBAC+DAC checks on every route
                                                             |-- crypto service (AES-256-GCM, envelope keys)
                                                             |-- audit service (hash-chained + HMAC)
                                                             |
                                    +------------------------+-----------------------+
                                    |                                                |
                           [SQLite: app.db]                              [storage/ folder]
                    users, documents (metadata, wrapped DEK,            <uuid>.bin  (ciphertext only,
                    hash), permissions, share_links, audit_logs          random names, no plaintext)
                                    
                           [.env / keys/]  MASTER_KEY (KEK), AUDIT_HMAC_KEY  — never in DB or storage
```

### Key security design (summary)
| Area | Decision |
|---|---|
| Passwords | Argon2id (`argon2-cffi`) |
| Sessions | Short-lived JWT in **HttpOnly, SameSite=Strict** cookie (`PyJWT`), session id stored in DB so logout/revoke works |
| Doc encryption | Server-side **AES-256-GCM** (`cryptography` lib), fresh random 256-bit **DEK per document**, 96-bit nonce |
| Key management | **Envelope encryption**: DEK wrapped with MASTER_KEY (KEK, AES-GCM) from `.env`; DB holds only wrapped DEK. Key rotation = re-wrap DEKs |
| Integrity | GCM auth tag + SHA-256 of plaintext stored in DB; verified on every download + "Verify" button |
| Storage | Ciphertext on disk with random UUID filenames; original filename/metadata only in DB; DB and storage separated |
| Access control | **RBAC** (system roles: `admin`, `user`) + **DAC per document** (`owner`, `editor`, `viewer`) checked server-side on every request; deny-by-default |
| Admin | Admin can manage users & read audit logs but **cannot read documents** unless shared (least privilege) |
| Sharing | Share with registered user + role + optional expiry; revoke deletes permission immediately. Optional share link = random 32-byte token, stored hashed, expiry, revocable |
| IDs | UUIDv4 doc IDs (no enumeration) + still full authz check (IDOR defence) |
| Audit | Append-only table; each entry stores `prev_hash` + `entry_hash = HMAC(AUDIT_KEY, prev_hash‖data)`; verify-chain endpoint detects edit/delete. Never log passwords/keys/content |
| Web hardening | CORS locked to frontend origin, rate-limit login, file size/type limits, security headers |

---

## Folder Structure (target)
```
IS project/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app, CORS, headers, routers
│   │   ├── config.py          # loads .env (MASTER_KEY, AUDIT_HMAC_KEY, JWT_SECRET)
│   │   ├── database.py        # SQLAlchemy + SQLite
│   │   ├── models.py          # User, Document, Permission, ShareLink, AuditLog, Session
│   │   ├── schemas.py         # Pydantic models
│   │   ├── security/
│   │   │   ├── passwords.py   # Argon2
│   │   │   ├── tokens.py      # JWT + cookie
│   │   │   ├── crypto.py      # AES-GCM encrypt/decrypt, wrap/unwrap DEK, sha256
│   │   │   └── authz.py       # require_doc_permission(doc_id, action) dependency
│   │   ├── services/audit.py  # hash-chained log + verify_chain()
│   │   └── routers/           # auth.py, documents.py, sharing.py, admin.py, audit.py
│   ├── storage/               # encrypted blobs (gitignored)
│   ├── scripts/gen_keys.py    # generates .env secrets
│   ├── tests/                 # pytest: functional + 7 attack scenarios
│   ├── requirements.txt
│   └── .env.example
├── frontend/                  # Next.js (App Router, TypeScript, Tailwind)
│   └── app/  login, register, dashboard, documents/[id], shared, admin/audit
├── attacks/                   # demo scripts for Part 3 (curl/python) on our own app only
├── docs/                      # architecture diagram, threat model, DDRs, test report, screenshots
└── README.md                  # setup & run instructions
```

---

## Phases

### Phase 0 — Setup (≈30 min)
- Create `backend/` venv, install: `fastapi uvicorn sqlalchemy pydantic argon2-cffi cryptography pyjwt python-multipart python-dotenv slowapi pytest httpx`
- Create Next.js app in `frontend/` (TypeScript + Tailwind)
- `scripts/gen_keys.py` → `.env` with random MASTER_KEY, AUDIT_HMAC_KEY, JWT_SECRET; `.env.example` committed, `.env` gitignored
- `git init`, `.gitignore`, base README
- **Done when:** `uvicorn` serves `/health`, `npm run dev` shows a page.

### Phase 1 — Auth & Users
- Models: `User(id, username, password_hash, role, created_at, is_active)`, `Session`
- Endpoints: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- Argon2id hashing, JWT in HttpOnly cookie, login rate-limit, generic error messages
- First admin created via seed script
- Frontend: login/register pages, auth context, protected routes
- **Done when:** register → login → `/me` works; wrong password rejected; audit hooks ready.

### Phase 2 — Encrypted Document Storage
- `crypto.py`: `generate_dek()`, `encrypt(data, dek)`, `decrypt()`, `wrap_dek()/unwrap_dek()` with MASTER_KEY, `sha256()`
- Model `Document(id uuid, owner_id, filename, mime, size, storage_name, nonce, wrapped_dek, sha256, created_at)`
- Endpoints: upload (encrypt before write), list (own + shared), download (decrypt + verify GCM + hash), delete (owner only; removes blob + perms)
- Size/type limits; files written as `storage/<uuid>.bin`
- Frontend: dashboard with upload, list, download, delete
- **Done when:** stored file in `storage/` is unreadable gibberish; download returns original.

### Phase 3 — Access Control & Sharing
- Model `Permission(doc_id, user_id, role[owner|editor|viewer], granted_by, expires_at)`
- `authz.py` dependency: action matrix → `view/download: viewer+`, `update: editor+`, `share/revoke/delete: owner`; deny by default; 404 vs 403 policy documented
- Endpoints: `POST /documents/{id}/share`, `DELETE /documents/{id}/share/{user_id}`, `GET /documents/{id}/permissions`, `PUT /documents/{id}` (editor re-upload → new DEK/nonce)
- Optional: share link token (hashed, expiring, revocable)
- Admin routes: list users, disable user — **no document read access**
- Frontend: share dialog, permissions list with revoke, "Shared with me" page, admin page
- **Done when:** viewer can't edit/delete, revoked user gets 403 instantly, changing ID in URL fails.

### Phase 4 — Integrity Verification & Audit Trail
- `GET /documents/{id}/verify` → decrypt + compare SHA-256 → `OK` / `TAMPERED`
- `AuditLog(id, timestamp, user_id, action, doc_id, ip, result, prev_hash, entry_hash)`
- Log: login success/fail, logout, upload, download, update, delete, share, revoke, access denied, verify, admin actions
- `GET /admin/audit` (admin only, filters), `GET /admin/audit/verify` → walks chain, reports first broken entry
- Suspicious-activity view: repeated denied attempts / failed logins per user
- Frontend: verify badge on docs, admin audit page with chain status
- **Done when:** manual SQL edit/delete of a log row is detected by verify.

### Phase 5 — Security Testing (Part 3, 7 scenarios)
Pytest tests + `attacks/` demo scripts, each producing evidence (output + screenshots):
1. Unauthorized access → 403/404 + audit entry
2. IDOR (swap doc id) → denied
3. Storage exposure → show blob hexdump + DB dump: no plaintext, wrapped DEK useless without MASTER_KEY (limitation: if server + `.env` both stolen)
4. Tamper blob on disk → download fails GCM / verify shows TAMPERED
5. Privilege misuse (viewer deletes/shares, user hits admin API) → 403
6. Revocation → 403 after revoke (limitation: already-downloaded copies)
7. Audit tampering (edit/delete row via sqlite3) → chain verify fails (limitation: attacker with HMAC key could rebuild; fix: external log shipping/WORM)
- **Done when:** `pytest` green and screenshots saved in `docs/screenshots/`.

### Phase 6 — Documentation & Submission
- `docs/`: architecture diagram, threat model (STRIDE: assets, threats, trust boundaries, mitigations), DB/storage design, crypto design (key lifecycle), access-control matrix, security test report, **5+ Design Decision Records** (storage, crypto+keys, auth+access model, sharing+revocation, audit)
- Report: `Roll#01_Roll#02_Roll#03_IS_Project.docx` (cite libraries: FastAPI, cryptography, argon2-cffi, PyJWT, Next.js)
- README setup steps, seed/test data (no real secrets), push GitHub, make ZIP
- Presentation demo script (login → upload → share → revoke → 3–4 live attacks)

---

## Verification (end-to-end)
- `cd backend && pytest -v` — all functional + attack tests pass
- Run backend (`uvicorn app.main:app --reload`) + frontend (`npm run dev`), walk the flow in browser
- Run `attacks/*.py` scripts and capture output for the report
- `sqlite3 app.db` + `xxd storage/*.bin` to show no plaintext at rest

## Suggested time split (deadline 29-Nov)
Phase 0–1: 2h · Phase 2: 2h · Phase 3: 2.5h · Phase 4: 1.5h · Phase 5: 1.5h · Phase 6: 2–3h
