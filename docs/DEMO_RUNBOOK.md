# GrievAI Local Demo Runbook

## 1. Prerequisites
- **Python**: `3.14+` with `e:\GrievAI\venv\Scripts\python.exe` (dependencies from `backend/requirements.txt`)
- **Node.js / npm**: `v26+` / `12+` (dependencies from `frontend/package.json`)
- **Optional PostgreSQL + pgvector**: Required for production pgvector cosine-distance queries. For local offline/demo use, SQLite (`sqlite:///./grievai_demo.db`) is supported.
- **Optional Ollama**: Required for live local `llama3` classification and `bge-m3` 1024-dim embeddings (`ollama pull llama3` and `ollama pull bge-m3`). When unavailable, deterministic rules and `PENDING_REVIEW` fallback operate safely.

## 2. Environment Variables (No live secrets committed)
In `backend/.env` (or PowerShell session):
- `ENVIRONMENT=development`
- `SECRET_KEY=<32+-char-random-secret>`
- `DATABASE_URL=sqlite:///./grievai_demo.db` (or `postgresql+psycopg://<user>:<pass>@<host>:5432/<db>`)
- `CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173`
- `OLLAMA_BASE_URL=http://127.0.0.1:11434`
- `OLLAMA_LLM_MODEL=llama3`
- `OLLAMA_EMBED_MODEL=bge-m3`

In `frontend/.env.local` (or PowerShell):
- `VITE_API_URL=http://127.0.0.1:8000/api/v1`

## 3. Database Migration & Seed (PowerShell)
```powershell
Push-Location backend
$env:DATABASE_URL = "sqlite:///./grievai_demo.db"
e:\GrievAI\venv\Scripts\python.exe -m alembic upgrade head
e:\GrievAI\venv\Scripts\python.exe seed.py
Pop-Location
```

## 4. Start Services (3 separate PowerShell terminals)
**Terminal 1 — FastAPI Backend (`http://127.0.0.1:8000`):**
```powershell
Push-Location backend
$env:DATABASE_URL = "sqlite:///./grievai_demo.db"
e:\GrievAI\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
Verify health: `http://127.0.0.1:8000/health`

**Terminal 2 — Background Worker (15-minute clustering + SLA scan):**
```powershell
Push-Location backend
$env:DATABASE_URL = "sqlite:///./grievai_demo.db"
# One-shot run:
e:\GrievAI\venv\Scripts\python.exe -m app.worker --once
# Or continuous 15-minute schedule:
e:\GrievAI\venv\Scripts\python.exe -m app.worker --interval-minutes 15
```

**Terminal 3 — React/Vite Frontend (`http://127.0.0.1:5173`):**
```powershell
Push-Location frontend
$env:VITE_API_URL = "http://127.0.0.1:8000/api/v1"
npm run dev -- --host 127.0.0.1 --port 5173
```

## 5. Model & Evaluation Checks
```powershell
ollama list
Push-Location backend
e:\GrievAI\venv\Scripts\python.exe -m experiments.run_all_experiments
```

## 6. Troubleshooting & Rollback
- **Migration error**: `backend/entrypoint.sh` aborts startup (`exit 1`) on `alembic upgrade head` failure. Never run `alembic downgrade base` on user data; restore from backup or inspect `alembic current`.
- **Ollama offline**: Grievances still persist with `PENDING` / `FALLBACK_REVIEW` and deterministic priority/emergency safeguards.
- **Stop services**: Press `Ctrl+C` in each terminal and delete disposable `backend/grievai_demo.db` when finished.
