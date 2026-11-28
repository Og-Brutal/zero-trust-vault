# 🔐 Zero-Trust Vault

A **Secure Document Management System** built for the **CS3002 Information Security** course.

**Stack:** Next.js (frontend) · FastAPI (backend) · SQLite (database)

**Security features (planned):** AES-256-GCM envelope encryption · Argon2id password hashing ·
RBAC with per-document access control · IDOR protection · secure sharing and revocation ·
integrity verification · tamper-evident hash-chained audit log.

See [PROJECT_PLAN.md](PROJECT_PLAN.md) for the phased plan.

---

## Project structure
```
backend/    FastAPI API, crypto, access control, audit log
frontend/   Next.js UI
attacks/    Security test / attack demo scripts (run against this app only)
docs/       Design docs, threat model, decision records, screenshots
```

## Setup

### Requirements
- Python 3.11+
- Node.js 20+

### 1. Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python scripts/gen_keys.py          # creates backend/.env with random secrets
uvicorn app.main:app --reload --port 8000
```
Check it at http://localhost:8000/health. Interactive API docs are at http://localhost:8000/docs.

> ⚠️ `backend/.env` holds the master key. It is git-ignored and must never be committed.
> If you lose it, the stored documents can no longer be decrypted.

### 2. Frontend
```bash
cd frontend
cp .env.local.example .env.local
npm install
npm run dev
```
Open http://localhost:3000. It should report **Backend: online**.

### 3. Create an admin (optional)
Admins can't sign up through the website. Create one from the server terminal:
```bash
cd backend && source .venv/bin/activate
python scripts/create_admin.py
```

### 4. Run the tests
```bash
cd backend && source .venv/bin/activate
pytest -q
```

## Responsible use
All security tests and attack demos in this repository are performed **only** against this
application, using test accounts and test data.
