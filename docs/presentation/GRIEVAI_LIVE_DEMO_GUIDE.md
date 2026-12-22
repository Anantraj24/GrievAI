# GrievAI Live Presentation Script & Demonstration Guide

A complete, ready-to-read **7–8 minute presentation script** and click-by-click live walkthrough for demonstrating **GrievAI** offline on your laptop (`SQLite` + `Ollama llama3` + `bge-m3`).

---

## 1. Before You Step Up to Present (Pre-Demo Setup)

### Option A — One-Command Launcher (Recommended)
Run this from `e:\GrievAI` in PowerShell:
```powershell
cd e:\GrievAI
.\start-demo.ps1
```
This automatically:
1. Starts `ollama serve` on `127.0.0.1:11434` (if not already running) and pre-warms `bge-m3` (`1.2 GB`) and `llama3` (`4.7 GB`) so your first live AI preview responds fast.
2. Starts the **Backend FastAPI server** (`http://127.0.0.1:8000`).
3. Starts the **15-minute Background Worker** (`app.worker --interval-minutes 15`).
4. Starts the **Frontend Vite UI** (`http://127.0.0.1:5173`).

### Option B — Manual 4-Terminal Startup (If Needed)
1. **Ollama:** `ollama serve` (verify `llama3:latest` and `bge-m3:latest` via `ollama list`)
2. **Backend API (`:8000`):**
   ```powershell
   cd e:\GrievAI\backend
   e:\GrievAI\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
3. **Background Worker (run once right before demo or keep running):**
   ```powershell
   cd e:\GrievAI\backend
   e:\GrievAI\venv\Scripts\python.exe -m app.worker --once
   ```
4. **Frontend UI (`:5173`):**
   ```powershell
   cd e:\GrievAI\frontend
   npm run dev -- --host 127.0.0.1 --port 5173
   ```

### Quick 10-Second Health Check
- Open `http://127.0.0.1:5173` in Chrome/Edge (clear any stale session if already open, or log out cleanly).
- Verify `http://127.0.0.1:8000/health` returns `"status": "ok", "database": "connected"`.

---

## 2. Pre-Seeded Database Snapshot (Ready for Demo)

Your local SQLite database (`backend/grievai_offline.db`) is pre-seeded with:
- **15 realistic campus complaints** mapped to real student roll numbers (`241001020010`–`241001020026`):
  - **12 `RESOLVED`** cases (`GRV-2026-0001` through `GRV-2026-0012` — **80.0%** initial resolution rate across IT, Safety, Hostel, Academic, Finance, and Estate)
  - **3 active** cases:
    - `GRV-2026-0013` — `ESCALATED` (Hostel Block A no water supply, Gaurav Pathak `241001020025`)
    - `GRV-2026-0014` — `IN_PROGRESS` (Hostel Block A taps dry / water outage, Gaurvee Singh `241001020026`)
    - `GRV-2026-0015` — `PENDING_REVIEW` (*"Hostel Block A mein subah se paani nahi aa raha, water outage"*, Anant Raj `241001020020`)
- **Semantic Duplicate Pair Ready:** `GRV-2026-0013` & `GRV-2026-0014` are linked as a `POTENTIAL_DUPLICATE` candidate via `bge-m3` (`1024`-dim embeddings).
- **Tamper-Evident Audit Chain:** Intact `27`-entry SHA-256 + HMAC-SHA256 ledger (`chain_seq` 1–27).

### Demo Credentials (`password123` on all)
| Persona | Role | Name | Email |
| :--- | :--- | :--- | :--- |
| **Student** | `student` | **Anant Raj (`241001020020`)** | `student@example.com` |
| **Department Officer** | `authority` | **Dr. Anindya Kumar Biswas** (Estate & Facilities) | `anindya.biswas@institution.edu` |
| **Admin / Ombudsman** | `admin` | **Ishan Ghosh** | `admin@example.com` |

*(You can also switch between these three roles cleanly using the bottom-right **Demo Role Switcher** or the quick-login buttons on `/login`.)*

---

## 3. Step-by-Step Live Demonstration Script (7–8 Minutes)

### Part 1 — Introduction & Architecture Hook (0:00 – 1:00)
**Screen:** Stay on `http://127.0.0.1:5173/login`.

**What to say:**
> *"Good morning everyone. Today we are presenting **GrievAI** — a privacy-first, multilingual campus grievance redressal and intelligent triage platform.*
> *Unlike cloud-dependent tools that send sensitive student complaints to external APIs, our entire prototype runs **100% offline locally**: React + TypeScript on the frontend, FastAPI + SQLite on the backend, **Ollama (`llama3`)** for multilingual complaint analysis, and **`bge-m3` (1024-dimensional embeddings)** for semantic duplicate detection — all hosted right here on this machine."*

---

### Part 2 — Student Portal, Real Data & Authoritative SLA Standards (1:00 – 2:15)
**Actions:**
1. Click the **Student** quick-login button (`student@example.com` — **Anant Raj (`241001020020`)**).
2. Show the **Student Dashboard**:
   - Point out **Resolved** case `GRV-2026-0010` (*Bathroom tap leakage in Hostel Block C*) and **Active** Hinglish case `GRV-2026-0015` (*Hostel Block A mein subah se paani nahi aa raha*).
   - Point out the live **SLA Deadlines & Response Targets** card pulled from `/api/v1/grievances/sla-policy`.

**What to say:**
> *"Here I am signed in as student **Anant Raj (`241001020020`)**. Across our seeded campus registry, we have 15 realistic student grievances — 12 already resolved and 3 active.*
> *Notice every ticket has a unique tracking ID like `GRV-2026-0015`, assigned department and officer, overdue indicator, and a transparent SLA card pulled directly from the backend policy: **Critical: 12 hours, High: 24 hours, Medium: 48 hours, and Low: 120 hours**, with distinct proposed first-response targets (`2h / 6h / 12h / 24h`)."*

---

### Part 3 — Hinglish Safety Submission, Honest Triage Preview & MCDM Formula (2:15 – 3:45)
**Actions:**
1. Click **File a grievance** (`/student/submit`).
2. Fill in:
   - **Title:** `Live wire and dark zone hazard at Hostel Block A gate`
   - **Detailed description** (copy-paste this exact Hinglish text):
     > `Hostel Block A gate ke paas raat ko dark zone mein chedkhani aur bijli ka nanga tar hai.`
   - **Campus location:** `Hostel Block A Main Gate`
   - Leave **Category** as `Auto-detect from description`.
   - Optionally check **Submit anonymously** (explain privacy protection).
3. **Wait 1 second** — point to the right sidebar (**Preliminary rule-based suggestion**).
4. Click **Run Ollama AI preview** — show it switching to **Live Ollama preview** powered by `llama3`.
5. Click **Submit Grievance Docket**, copy/show the new `GRV-2026-XXXX` ID on **Submission Success**, then click into **Case Details** and wait ~3–5 seconds (refresh if needed) to show the **Advisory Triage** card.

**What to say:**
> *"Now let's file a real **Hinglish** safety complaint. Watch the right-hand panel carefully: first, our UI is completely honest — before touching the LLM, it shows a clearly labeled **Preliminary rule-based suggestion** calculated by our deterministic **MCDM formula** ($P = 0.30S + 0.25U + 0.20I + 0.25R$, with a **Critical Override** when normalized risk $R^* \ge 0.90$).*
> *Because Hinglish safety terms like `chedkhani` and `nanga tar` are caught immediately, safety complaints are never downgraded just because they aren't written in formal English.*
> *Now I'll click **Run Ollama AI preview** — this sends a real request to our local `llama3` model with prompt-injection sanitization, returning live structured triage before I even submit.*
> *Let's submit the docket (`Submit Grievance Docket`). Intake returns immediately with a unique tracking code, while full `llama3` analysis and a **1024-dimensional `bge-m3` embedding** run cleanly in the background."*

---

### Part 4 — Department Officer Workspace & Duplicate Review (3:45 – 5:15)
**Actions:**
1. Use the **Demo Role Switcher** (bottom-right) or sign out -> click **Authority** (`anindya.biswas@institution.edu` — **Dr. Anindya Kumar Biswas**).
2. On **Authority Dashboard / Grievance Queue**:
   - Point out the new safety case (`CRITICAL`, 12h SLA) and overdue Hostel water outage `GRV-2026-0013` (`ESCALATED`).
3. Open `GRV-2026-0013` (or `GRV-2026-0014`) -> open **Duplicate Case Review** (`/authority/duplicates/:id`) to demonstrate the Block A water outage semantic match (`GRV-2026-0013` vs `GRV-2026-0014`).
4. Open your newly submitted case -> demonstrate status transition (`ASSIGNED` -> `IN_PROGRESS` -> `RESOLVED`), show the AI response draft helper, and mark it **Resolved** so we can rate it as the student!

**What to say:**
> *"Switching to Department Officer **Dr. Anindya Kumar Biswas** (`anindya.biswas@institution.edu`). In the triage queue, critical and escalated cases surface at the top with live SLA countdowns.*
> *Looking at the Hostel Block A water outages (`GRV-2026-0013` and `GRV-2026-0014`), our `bge-m3` cosine similarity crosses the `0.85` threshold alongside matching category, location, and 48-hour contextual checks. Notice **we never blindly auto-merge complaints** — each student keeps their own `GRV-...` tracking ID, and an officer reviews and links duplicates manually.*
> *Now I'll transition our new complaint through the state machine (`ASSIGNED -> IN_PROGRESS -> RESOLVED`) with a resolution note, which immediately records every step in the audit chain."*

---

### Part 5 — Student 5-Point Satisfaction Survey (5:15 – 5:45)
**Actions:**
1. Switch back to **Student** (`student@example.com` — **Anant Raj**).
2. Open the newly resolved case -> click **Rate resolution experience** (`/student/rate/:id`).
3. Set ratings across **Overall Satisfaction**, **Ease of Use**, **Accessibility**, and **Perceived Response Time** (`1–5`), add a quick note, and submit.

**What to say:**
> *"Back in the student portal, once a complaint is resolved, the student can submit a **5-point satisfaction survey** across Overall Satisfaction, Ease of Use, Accessibility, and Perceived Response Time — stored directly in SQLite and aggregated live in Admin Analytics rather than using static survey numbers."*

---

### Part 6 — Admin Analytics & Tamper-Evident Audit Chain (5:45 – 7:15)
**Actions:**
1. Switch to **Admin** (`admin@example.com` — **Ishan Ghosh**).
2. Open **Systemic Institutional Analytics** (`/admin/analytics`):
   - Show the KPI cards (total cases, **80%+ resolution rate**, mean resolution hours, overdue count).
   - Toggle **Daily / Monthly** and reporting windows (**7d / 30d**).
   - Point out **Average Resolution Time by Department**, **Department Workload (Pending vs Overdue)**, and **Recurring Issue Clusters**.
3. Open **Institutional Audit Trail** (`/admin/audit-logs`):
   - Click **Verify Chain Integrity** button at top right.
   - Show the green verification banner (`Integrity verified: N of N entries intact` + tip sequence hash + threat-model summary).

**What to say:**
> *"Finally, signing in as Institutional Ombudsman & Admin **Ishan Ghosh** (`admin@example.com`).*
> *Every chart on **Systemic Institutional Analytics** comes from live SQL queries over the database — daily intake vs resolved velocity, department-level resolution speed, pending vs overdue workload, and recurring complaint clusters.*
> *Next, in the **Institutional Audit Trail**, every submission, status change, and escalation is chained using sequential **SHA-256 `prev_hash` / `entry_hash` + server-side HMAC-SHA256**. When I click **Verify Chain Integrity**, the backend recomputes every link and confirms zero rows were altered, deleted, or reordered — while transparently documenting our threat model if an attacker gained both host root access and the HMAC key."*

---

### Part 7 — Optional Closing / Offline AI Fallback Check (7:15 – 7:45)
*(Only run if the panel specifically asks: "What happens if Ollama crashes or stops running?")*
- Explain (or stop `ollama` live and submit a test case):
  > *"If Ollama stops or times out, intake **never fails**: `evaluate_deterministic_mcdm` assigns the `12h/24h/48h/120h` SLA deadline immediately and routes the ticket into a `FALLBACK_REVIEW` state for human officer verification."*

---

## 4. Tough Panel Q&A — Honest Evidence-Backed Answers

| Likely Panel Question | Exact, Verified Answer You Should Give |
| :--- | :--- |
| **"How accurate is your Hinglish vs English triage?"** | *"We ran a reproducible 50-message (25 EN–Hinglish pair) benchmark in `research/`. Our deterministic safety + Hinglish keyword layer achieved **96% accuracy (`48/50`)** and **100% safety recall (`10/10`)** — ensuring Hinglish safety reports are never downgraded. Raw uncalibrated 8B `llama3` numeric scores dropped to `40%` on routine severity, which is why our production pipeline anchors `llama3` outputs with deterministic MCDM severity floors."* |
| **"Are your load tests from real Campus Wi-Fi?"** | *"No — we distinguish simulation from field trials. Our `research/` Locust/Python benchmark ran over **local loopback (`127.0.0.1`)**: at 10 concurrent users it achieved **29.97 req/s with 0% errors**, while at `25–50` concurrent users single-file SQLite WAL write locks caused saturation (`25%` to `100%` timeouts). That empirically justifies migrating to PostgreSQL for campus-wide deployment."* |
| **"Is PostgreSQL + pgvector working right now?"** | *"Currently our demo runs offline on **SQLite** because no local PostgreSQL server is installed on this laptop. However, the **Alembic `pgvector` HNSW cosine index migration (`20261222_04`)** and dual SQLite/PostgreSQL vector query paths are implemented and ready when connected to Postgres."* |
| **"Is the audit log 100% unhackable?"** | *"It is **tamper-evident**, not magically tamper-proof. Sequential `chain_seq` + SHA-256 + HMAC-SHA256 detects any DB row edit, deletion, reordering, or forged hash without the HMAC secret. As documented right in our UI, a root attacker who compromises both the database AND the server's `AUDIT_HMAC_KEY` could truncate the tip unless chain tips are anchored externally."* |
| **"Where are the automated tests?"** | *"Every claim is backed by automated suites right in the repo: **85 passing pytest tests** (`1` optional Postgres test skipped locally), **10/10 frontend Vitest tests**, **0 `oxlint` warnings/errors**, and clean `tsc -b && vite build`."* |
