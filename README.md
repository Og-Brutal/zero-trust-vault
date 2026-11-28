# 🔐 Zero-Trust Vault

A **Secure Document Management System** built for the **CS3002 Information Security** course
(FAST-NUCES Chiniot-Faisalabad). Users upload documents, share them as viewers or editors, and can
check at any time that a stored file hasn't been changed. Admins manage accounts and investigate a
tamper-evident audit log, but **can't read users' documents**.

**Stack:** Next.js · FastAPI · SQLite

![Architecture](docs/diagrams/architecture.png)

## Security features

| Area | What we did |
|---|---|
| Storage | Files are encrypted before they touch disk; random file names; metadata and keys kept apart |
| Encryption | AES-256-GCM with a new key per document version, wrapped by a master key (envelope encryption); document ID as associated data |
| Integrity | GCM tag + SHA-256 checked on every download; **Verify** button |
| Passwords | Argon2id (64 MiB, t=3, p=4) |
| Sessions | JWT in an HttpOnly, SameSite=Strict cookie, backed by a revocable sessions table |
| Access control | RBAC (user/admin) + per-document DAC (owner/editor/viewer), checked on every request, deny by default; 404 for no access (IDOR-safe) |
| Sharing | Grants to registered users with optional expiry; revocation applies on the next request |
| Audit | Append-only table (DB triggers) + HMAC-SHA256 hash chain + admin chain check and suspicious-activity view |
| Hardening | Rate-limited login, strict CORS, security headers, upload size/type limits, downloads always as attachments |

## Documentation

| | |
|---|---|
| [Security research and design (Part 1)](docs/06-research-and-design.md) | Alternatives, choices and answers to every question in the brief |
| [Architecture](docs/01-architecture.md) | Components, data flows, trust boundaries |
| [Threat model](docs/02-threat-model.md) | Assets, actors, STRIDE table, residual risks |
| [Database and storage design](docs/03-storage-design.md) | What is stored, where and why |
| [Cryptographic design](docs/04-crypto-design.md) | Algorithms, key hierarchy and lifecycle, trust assumptions |
| [Access-control design](docs/05-access-control.md) | Roles, permission matrix, where checks happen |
| [Implementation](docs/08-implementation.md) | Feature checklist, layout, setup |
| [Security testing report (Part 3)](docs/security-testing.md) | 7 attack scenarios with evidence in [docs/evidence](docs/evidence) |
| [Design decision records (Part 4)](docs/07-decision-records.md) | 7 decisions |
| [Limitations and references](docs/09-limitations-references.md) | Known weaknesses, future work, citations |
| [Demo script](docs/10-demo-script.md) | Presentation walkthrough |

## Project structure
```
backend/    FastAPI API: auth, access control, crypto, storage, audit (app/), tests (tests/), scripts/
frontend/   Next.js UI
attacks/    Part 3 attack demonstrations (run only against this app)
docs/       Design documents, diagrams, evidence, report builder
```

## Setup

**Requirements:** Python 3.11+, Node.js 20+

### 1. Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python scripts/gen_keys.py          # creates backend/.env with random secrets
uvicorn app.main:app --reload --port 8000
```
API docs: http://localhost:8000/docs

> ⚠️ `backend/.env` holds the master key. It is git-ignored and must never be committed.
> If you lose it, the stored documents can no longer be decrypted.

### 2. Frontend
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```
Open http://localhost:3000.

### 3. Create an admin (optional)
Admins can't sign up through the website. Create one from the server terminal:
```bash
cd backend && source .venv/bin/activate
python scripts/create_admin.py
```

## Testing

```bash
# 46 automated tests (no server needed)
cd backend && source .venv/bin/activate && pytest -q

# 7 attack scenarios against the running app (from the project root)
backend/.venv/bin/python attacks/run_all.py
```
Each scenario's output is saved to `docs/evidence/scenario-N.txt`.

## Building the report
Fill in names and roll numbers in `docs/report/team.json`, then:
```bash
python3 -m pip install python-docx   # once
python3 docs/report/build_report.py
```

## Responsible use
All security tests and attack demos in this repository are performed **only** against this
application, using test accounts and test data. No real secrets are included: `.env`, the database
and the storage folder are git-ignored, and `scripts/gen_keys.py` creates fresh keys on each machine.
