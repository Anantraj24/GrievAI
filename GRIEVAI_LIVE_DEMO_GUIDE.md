# GrievAI Live Demonstration Guide

Follow this sequence to demonstrate all verified features smoothly during your academic presentation.

---

## 1. Pre-Demo Startup Checklist

Verify the 4 local processes from project root (`e:\GrievAI`):

1. **Ollama Daemon (`:11434`):** `ollama serve` (ensure `llama3` and `bge-m3` are pulled via `ollama list`).
2. **Backend FastAPI (`:8000`):**
   ```powershell
   cd e:\GrievAI\backend
   e:\GrievAI\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
3. **15-Minute Background Worker (Optional Live Window):**
   ```powershell
   cd e:\GrievAI\backend
   e:\GrievAI\venv\Scripts\python.exe -m app.worker --once
   ```
4. **Frontend Vite UI (`:5173`):**
   ```powershell
   cd e:\GrievAI\frontend
   npm run dev -- --host 127.0.0.1 --port 5173
   ```

Seeded demo accounts (`password123` on all):
- **Student:** `student@example.com`
- **Department Officer (`authority`):** `ramesh.sharma@institution.edu` (Estate & Campus Facilities)
- **Admin:** `admin@example.com`

---

## 2. Live Demo Flow (Recommended 6-Minute Walkthrough)

### Step A — Student Portal & Authoritative SLA Standards (1 min)
1. Sign in as `student@example.com`.
2. Show the **Student Dashboard**:
   - Point out the live **SLA Deadlines & Response Targets** card fetched from `GET /api/v1/grievances/sla-policy` (`CRITICAL 12h/2h`, `HIGH 24h/6h`, `MEDIUM 48h/12h`, `LOW 120h/24h`).
   - Note officer attribution, priority badge, and overdue status indicators.

### Step B — Honest Live Triage Preview & Submission (1.5 min)
1. Open **File a grievance** (`/student/submit`).
2. Type a Hinglish safety complaint:
   > *"Hostel Block A gate ke paas raat ko dark zone mein chedkhani aur bijli ka nanga tar hai."*
3. Point out the right panel updates immediately via debounced `POST /grievances/triage-preview` (`use_ai=false`) clearly labeled **"Preliminary rule-based suggestion — CRITICAL (Safety Override)"**—no fake AI claims.
4. Click **"Run Ollama AI preview"** (`use_ai=true`) to show live **`ollama / llama3`** output returning category + confidence score before submission.
5. Submit (with optional **Submit anonymously** checked + attach a `.jpg`/`.png`/`.pdf`), receive a unique `GRV-...` tracking ID, then open **Case Details -> Advisory Triage** after ~5s to show background `llama3` analysis + `bge-m3` (`1024`-d) embedding stored cleanly.

### Step C — Officer Duplicate Check, Status State Machine & AI Draft (1.5 min)
1. Switch/login to Officer (`ramesh.sharma@institution.edu`).
2. Open the new case in **Authority Workspace**:
   - Show the **Duplicate Review** tab if two similar Block A cases exist (`0.85+` similarity + category + location + 48h checks).
   - Post a public comment or transition `IN_PROGRESS -> RESOLVED` (demonstrating the state machine + AI Draft generator).

### Step D — Student 5-Point Satisfaction Survey (30 sec)
1. Back as `student@example.com`, open the resolved case -> click **Rate resolution experience**.
2. Rate **Overall Satisfaction**, **Ease of Use**, **Accessibility**, and **Perceived Response Time** (`1–5`), demonstrating live DB persistence.

### Step E — Admin Analytics, Cluster Review & Tamper-Evident Audit Verify (1.5 min)
1. Login as `admin@example.com`.
2. Open **Systemic Analytics** (`/admin/analytics`): toggle **Daily / Monthly** and **Weekly (7d) / Monthly (30d)** filters, showing **Average Resolution Time by Department**, **Department Workload (Pending vs Overdue)**, and **Recurring Clusters**.
3. Open **Institutional Audit Trail** (`/admin/audit-logs`): click **Verify Chain Integrity** to run live SHA-256 + HMAC verification (`Integrity verified: N of N entries intact` + tip sequence & hash + honest threat model notice).

### Step F — Live Offline AI Resilience (30 sec, Optional)
- Stop Ollama (`ollama`), submit one complaint, and confirm intake succeeds immediately with deterministic MCDM priority, `12h/24h/48h/120h` SLA deadlines, and `FALLBACK_REVIEW` queue routing without crashing.
