# 🎓 GrievAI — Autonomous AI-Powered Institutional Grievance Resolution Platform

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%200.110-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%208-61DAFB.svg?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript%206-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Python](https://img.shields.io/badge/Python-3.10%20%7C%203.11%20%7C%203.12-3776AB.svg?logo=python&logoColor=white)](https://python.org)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%20%2B%20pgvector-336791.svg?logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![Ollama](https://img.shields.io/badge/AI%20Engine-Ollama%20(Llama%203%20%2B%20BGE--M3)-FB7A24.svg?logo=ollama&logoColor=white)](https://ollama.ai)
[![TailwindCSS](https://img.shields.io/badge/Styling-Tailwind%20CSS%203-38B2AC.svg?logo=tailwind-css&logoColor=white)](https://tailwindcss.com)

**GrievAI** is an institutional-grade, multi-tier autonomous grievance intelligence and SLA management platform designed for universities, colleges, and enterprise campuses. It combines **Local Generative AI (LLMs & Dense Vector Embeddings)** with **Deterministic Finite State Automata (DFA)** to deliver fast, fair, transparent, and explainable grievance triage, routing, escalation, and resolution.

---

## 📑 Table of Contents

- [Key Capabilities](#-key-capabilities)
- [System Architecture](#-system-architecture)
- [System Prerequisites](#-system-prerequisites)
- [Quick Start Guide (Step-by-Step for New Users)](#-quick-start-guide-step-by-step-for-new-users)
  - [Part 1: Setup & Run AI Service (Ollama)](#part-1-setup--run-the-ai-service-ollama)
  - [Part 2: Setup & Run Backend API (FastAPI)](#part-2-setup--run-the-backend-fastapi)
  - [Part 3: Setup & Run Frontend (React + Vite)](#part-3-setup--run-the-frontend-react--vite)
- [Alternative: 1-Click Docker Startup](#-alternative-1-click-docker-startup)
- [Pre-Seeded Demo Accounts](#-pre-seeded-demo-accounts)
- [Core Portals & Features](#-core-portals--features)
- [Project Directory Structure](#-project-directory-structure)
- [Environment Configuration (.env)](#-environment-configuration-env)
- [Running Tests](#-running-tests)
- [Troubleshooting & FAQs](#-troubleshooting--faqs)

---

## 🚀 Key Capabilities

* 🧠 **Dual Intelligence Engine**:
  * **Probabilistic AI Layer (Ollama / Local LLMs)**: Natural language understanding (NLU), entity & severity extraction, multilingual support (English, Hindi, Hinglish), 1024-dim dense vector embeddings, and AI-assisted official response drafting.
  * **Deterministic Rules Layer**: Priority rubric (`0.30 S* + 0.25 U* + 0.20 I* + 0.25 R*` with `R* >= 0.90` safety override), Figure 16 dual SLA clocks (`2/6/12/24h` first-response and `12/24/48/96h` resolution), confidence-gated routing (`0.80` default), and audited state transitions.
  * **Graceful Offline Fallback**: Runs 100% locally on SQLite even when Ollama and PostgreSQL are unavailable.
* 🔍 **pgvector Semantic Deduplication**: Instantly flags semantically identical complaints and groups recurring issues into high-level **Institutional Problem Clusters**.
* 🛡️ **Role-Based Access Control (RBAC) & Security**:
  * Strict JWT authentication with scoped roles: **Student**, **Authority Officer**, and **Admin**.
  * Complete IDOR protection and upload sanitization (SHA-256 integrity checks, MIME-type whitelisting, 10MB limits).
  * Pre-flight prompt injection defense against LLM jailbreak attempts.
* 📊 **Institutional Analytics**: Real-time resolution metrics, SLA breach audits, category distributions, and department workload performance dashboards.

---

## 🏛 System Architecture

```
                               ┌─────────────────────────────────────────┐
                               │       React 19 Frontend SPA (Vite)      │
                               │  Student Portal │ Authority │ Admin Hub │
                               └────────────────────┬────────────────────┘
                                                    │ HTTPS / JWT Auth
                                                    ▼
                               ┌─────────────────────────────────────────┐
                               │         FastAPI Backend Service         │
                               │  ┌──────────────┐ ┌──────────────────┐  │
                               │  │  Auth & RBAC │ │  Grievance CRUD  │  │
                               │  └──────┬───────┘ └────────┬─────────┘  │
                               │         │                  │            │
                               │  ┌──────▼──────────────────▼─────────┐  │
                               │  │    Deterministic Rules Engine     │  │
                               │  │ Priority • SLA Timers • Routing   │  │
                               │  └──────────────────┬────────────────┘  │
                               │                     │                   │
                               │  ┌──────────────────▼────────────────┐  │
                               │  │    AI Microservice Orchestrator   │  │
                               │  │   NLU • Deduplication • Drafts    │  │
                               │  └──────────────────┬────────────────┘  │
                               └─────────────────────┼───────────────────┘
                                                     │
                             ┌───────────────────────┴───────────────────────┐
                             ▼                                               ▼
              ┌─────────────────────────────┐                 ┌─────────────────────────────┐
              │    PostgreSQL + pgvector    │                 │   Ollama Local AI Engine    │
              │  23 Relational Core Tables  │                 │  Llama 3 / Mistral / BGE-M3 │
              │   (or SQLite for Local Dev) │                 │   (Port 11434, with Offline │
              │         (Port 5432)         │                 │          Fallback)          │
              └─────────────────────────────┘                 └─────────────────────────────┘
```

---

## 📦 System Prerequisites

Before starting, ensure you have the following installed on your machine:

| Tool | Minimum Version | Download Link | Purpose |
| :--- | :--- | :--- | :--- |
| **Python** | 3.10 or newer | [python.org](https://www.python.org/downloads/) | Backend API runtime |
| **Node.js** | 18.x or 20.x+ | [nodejs.org](https://nodejs.org/) | Frontend runtime & package manager |
| **Git** | 2.x+ | [git-scm.com](https://git-scm.com/) | Version control |
| **Ollama** *(Optional for AI)* | Latest | [ollama.ai](https://ollama.ai/download) | Local LLM inference engine |
| **Docker** *(Optional)* | Latest | [docker.com](https://www.docker.com/) | Containerized orchestration |

---

## 🛠 Quick Start Guide (Step-by-Step for New Users)

Follow these 3 easy parts to get everything up and running locally.

### Clone the Repository

Open your terminal (PowerShell, Command Prompt, Bash, or Zsh) and run:

```bash
git clone https://github.com/Anantraj24/GrievAI.git
cd GrievAI
```

---

### Part 1: Setup & Run the AI Service (Ollama)

GrievAI uses **Ollama** for local AI intelligence (NLU triage extraction, vector embeddings, and resolution drafting).

> 💡 **Note**: If you do not have Ollama installed yet, **the backend still works!** It will automatically activate its built-in offline fallback engine. To enable full AI features:

1. **Install Ollama**:
   - **Windows & macOS**: Download and run the installer from [ollama.ai/download](https://ollama.ai/download).
   - **Linux**: Run `curl -fsSL https://ollama.com/install.sh | sh`.

2. **Pull the AI Models**:
   Open a terminal and download the recommended LLM and embedding models:
   ```bash
   # Download the LLM for grievance triage and response drafting (approx. 4.7 GB)
   ollama pull llama3

   # Download the dense vector embedding model for similarity & duplicate search
   ollama pull bge-m3
   ```

3. **Start the Ollama Server**:
   ```bash
   ollama serve
   ```
   *Ollama will run at `http://localhost:11434`.*

---

### Part 2: Setup & Run the Backend (FastAPI)

Open a **new terminal window** in the project root (`GrievAI`):

#### 1. Navigate to the backend folder:
```bash
cd backend
```

#### 2. Create and activate a Python Virtual Environment:

- **On Windows (PowerShell):**
  ```powershell
  python -m venv venv
  .\venv\Scripts\Activate.ps1
  ```
  *(If you get a script execution policy error in PowerShell, run: `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` and then run the activate command again)*

- **On Windows (Command Prompt):**
  ```cmd
  python -m venv venv
  .\venv\Scripts\activate.bat
  ```

- **On macOS / Linux:**
  ```bash
  python3 -m venv venv
  source venv/bin/activate
  ```

#### 3. Install backend dependencies:
```bash
pip install --upgrade pip
pip install -r requirements.txt
```

#### 4. Configure Environment Variables:
Create your local `.env` configuration file from the template:

- **Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env
  ```
- **Windows (CMD):**
  ```cmd
  copy .env.example .env
  ```
- **macOS / Linux:**
  ```bash
  cp .env.example .env
  ```

> **Database Note**: Set `DATABASE_URL=sqlite:///./grievai_offline.db` and `ENVIRONMENT=development` in `backend/.env` for zero-setup offline SQLite operation.

#### 5. Apply Migrations & Seed Initial Data:
```bash
alembic upgrade head
python seed.py
```

#### 6. Start the FastAPI Server (and Optional Worker):
```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000
# In a second terminal for 15-min clustering & SLA breach scans:
python -m app.worker --interval-minutes 15
```

- Backend API is live at: **`http://localhost:8000`**
- Interactive Swagger API Documentation: **`http://localhost:8000/api/v1/docs`**
- Healthcheck Endpoint: **`http://localhost:8000/api/v1/health`**

---

### Part 3: Setup & Run the Frontend (React + Vite)

Open a **third terminal window** in the project root (`GrievAI`):

#### 1. Navigate to the frontend folder:
```bash
cd frontend
```

#### 2. Install Node packages:
```bash
npm install
```

#### 3. Configure Frontend Environment:
Create a `.env` file in the `frontend` directory:
- **Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env
  ```
- **macOS / Linux / CMD:**
  ```bash
  cp .env.example .env
  ```
Ensure your `frontend/.env` contains:
```ini
VITE_API_URL=http://localhost:8000/api/v1
```

#### 4. Start the Vite Development Server:
```bash
npm run dev
```

- Frontend App is live at: **`http://localhost:5173`** (or **`http://localhost:3000`**)
- Open your browser and navigate to `http://localhost:5173`.

---

## 🐳 Alternative: 1-Click Docker Startup

If you have **Docker** and **Docker Compose** installed, you can spin up the entire stack (PostgreSQL with `pgvector` + FastAPI Backend + React Frontend) with a single command:

```bash
docker-compose up --build
```

- **Frontend**: `http://localhost:3000`
- **Backend API**: `http://localhost:8000`
- **Database**: `localhost:5432`

To stop all containers:
```bash
docker-compose down
```

---

## 👥 Pre-Seeded Demo Accounts

The database comes pre-populated with accounts for testing every persona:

| Role | Email | Password | Access / Portal Permissions |
| :--- | :--- | :--- | :--- |
| 🧑‍🎓 **Student** | `student@example.com` | `password123` | Submit complaints, track status live, upload evidence, submit feedback |
| 🧑‍🎓 **Student (Alt)** | `anantraj@institution.edu` | `password123` | Secondary student account for multi-user testing |
| 👮 **Authority Officer** | `authority@example.com` | `password123` | Triage queue, accept AI drafts, change status, assign work, resolve tickets |
| 👮 **Authority (Estate)** | `anindya.biswas@institution.edu` | `password123` | Estate & Campus Facilities specialist authority |
| 👮 **Authority (Academic)**| `arvind.nambiar@institution.edu`| `password123` | Academic Affairs & Examinations officer |
| 🛡️ **Super Admin** | `admin@example.com` | `password123` | Full admin analytics, SLA policy manager, department routing, user audit logs |

---

## 🌟 Core Portals & Features

### 1. Student Grievance Portal
- **Smart Submission**: Real-time client-side guidance with automatic category suggestions and safety alerts.
- **Multilingual Support**: Submit issues in English, Hindi, or Hinglish.
- **Live Timeline & SLA Tracking**: Transparent status progression with live countdown clocks and immutable audit events.
- **Evidence Vault**: Secure file attachment upload (images, documents, PDFs) with anti-tamper checksums.
- **Resolution Feedback**: 5-star rating system with CSAT sentiment collection.

### 2. Authority Resolution Workspace
- **Actionable Triage Board**: Filter by department, priority level, SLA breach risk, and affected scope.
- **Duplicate & Related Ticket Detection**: Visual semantic similarity score matching with one-click issue merging.
- **AI Response Co-Pilot**: Auto-drafts contextual, empathetic, and professional resolution messages with custom tone selection (Formal, Empathetic, Direct).
- **Escalation Management**: Proactively request supervisor intervention or re-route misclassified tickets.

### 3. Institutional Admin Center
- **System-Wide Analytics**: Real-time statistics on MTTR (Mean Time to Resolution), SLA adherence percentage, and volume trends.
- **Institutional Problem Clusters**: Automatically detects widespread campus anomalies (e.g., floor-wide water outage or Wi-Fi gateway disruption).
- **Taxonomy & SLA Governance**: Define custom departments, categories, subcategories, and priority-to-hour SLA thresholds.

---

## 📂 Project Directory Structure

```
GrievAI/
├── backend/                       # FastAPI Backend Service
│   ├── app/
│   │   ├── ai/                    # LLM client (`ai_service.py`) & BGE-M3 similarity (`embeddings.py`)
│   │   ├── api/                   # FastAPI REST routers (`auth.py`, `grievances.py`, `ai.py`, `evidence.py`, `notifications.py`, `admin.py`, `analytics.py`, `deps.py`)
│   │   ├── core/                  # Config, DB engine, bcrypt/JWT security, rate limiter
│   │   ├── rules/                 # Pure deterministic rules (`priority.py`, `routing.py`, `sla.py`, `state_machine.py`)
│   │   ├── schemas/               # Pydantic request/response contracts
│   │   ├── services/              # Workflows (`ai_tasks.py`, `routing_service.py`, `duplicate_service.py`, `institutional_service.py`, `sla_service.py`, `grievance_service.py`)
│   │   ├── models.py              # SQLAlchemy ORM schema
│   │   ├── worker.py              # Background clustering & SLA scan worker CLI
│   │   └── main.py                # FastAPI application entrypoint
│   ├── experiments/               # Reproducible evaluation runner, metrics & synthetic dataset
│   ├── migrations/                # Alembic schema migration versions (`cd1346307e2b` .. `20261219_06`)
│   ├── tests/                     # Pytest suite (unit, security, integration, Phase 01–13)
│   ├── requirements.txt           # Python dependencies
│   └── seed.py                    # Database seeder
│
├── frontend/                      # React 19 + TypeScript + Vite Application
│   ├── src/
│   │   ├── api/                   # Configured Axios client
│   │   ├── components/            # Layouts, PortalShell, UI primitives & grievance widgets
│   │   ├── context/               # AuthContext & ToastContext
│   │   ├── pages/
│   │   │   ├── auth/              # Login, Register, NotFound
│   │   │   ├── student/           # Student portal views
│   │   │   ├── authority/         # Authority triage, workspace & duplicate review views
│   │   │   └── admin/             # Admin users, departments, SLA, audit & analytics views
│   │   ├── services/              # API client service layer
│   │   ├── utils/                 # Shared user mapper & URL security helpers
│   │   └── App.tsx                # Router & role guards
│   └── package.json
│
├── research/                      # Reproducible Experiments A-E datasets, scripts, Locust load & JSON outputs
│   ├── datasets/                  # 25 EN-Hinglish pairs + 5 water pairs
│   ├── load/                      # Locust simulated loopback load test (`locustfile.py`)
│   ├── results/                   # Measured JSON outputs (`experiment_a..e_results.json`)
│   └── scripts/                   # Evaluation runners (`run_experiment_a..e.py`)
│
└── docs/                          # Organized Documentation Index
    ├── presentation/              # Live demo script, PPT corrections, easy guide & PDF
    ├── architecture/              # System design, API reference, folder structure & deployment guides
    ├── audits/                    # Prototype audits (V1/V2), checklists, security & UI reviews
    └── research/                  # Written experimental reports & historical baseline
```

---

## 🔧 Environment Configuration (.env)

### Backend (`backend/.env`)

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `PROJECT_NAME` | `GrievAI` | Application display title |
| `ENVIRONMENT` | `development` | `development` or `production` |
| `PORT` | `8000` | Backend listening port |
| `SECRET_KEY` | *(Random hex key)* | Cryptographic key for signing JWT tokens |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `1440` | JWT token lifespan (24 hours) |
| `DATABASE_URL` | `postgresql+psycopg://...` | Connection URI (PostgreSQL or SQLite) |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Endpoint for Ollama local AI server |
| `OLLAMA_LLM_MODEL` | `llama3` | Ollama model used for NLU & text drafting |
| `OLLAMA_EMBED_MODEL` | `bge-m3` | Ollama embedding model for vector search |
| `CORS_ORIGINS` | `http://localhost:3000,...` | Whitelisted frontend origins |
| `EVIDENCE_STORAGE_DIR` | `storage/evidence` | Local directory for uploaded files |

### Frontend (`frontend/.env`)

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `http://localhost:8000/api/v1` | URL pointing to the FastAPI backend API |

---

## 🧪 Running Tests

### Backend Automated Test Suite
The backend includes a test suite verifying authentication, RBAC, state machines, SLA rules, and AI resilience.

Run all tests from the `backend/` directory:
```bash
# Make sure your virtual environment is active
cd backend
pytest -v
```

### Frontend Code Quality, Typecheck, Tests & Build
```bash
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```

See [GRIEVAI_LIVE_DEMO_GUIDE.md](docs/presentation/GRIEVAI_LIVE_DEMO_GUIDE.md), [COMPLETE_ARCHITECTURE_AND_WORKING.md](docs/presentation/COMPLETE_ARCHITECTURE_AND_WORKING.md), [GRIEVAI_PROTOTYPE_AUDIT_V2.md](docs/audits/GRIEVAI_PROTOTYPE_AUDIT_V2.md), and [GRIEVAI_RESEARCH_RESULTS.md](docs/research/GRIEVAI_RESEARCH_RESULTS.md) for offline startup, presentation walkthrough, audits, and research metrics.

---

## ❓ Troubleshooting & FAQs

### 1. PowerShell Script Execution Error on Windows
- **Symptom**: `File ...\Activate.ps1 cannot be loaded because running scripts is disabled on this system.`
- **Fix**: Open PowerShell and run:
  ```powershell
  Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
  ```
  Then reactivate your virtual environment.

### 2. Ollama is Not Running or Models Are Not Downloaded
- **Symptom**: AI triage returns fallback classifications or warnings in backend logs.
- **Fix**:
  1. Make sure Ollama is running: open a separate terminal and run `ollama serve`.
  2. Verify the models exist: run `ollama list` and ensure `llama3` and `bge-m3` are listed. If not, run `ollama pull llama3` and `ollama pull bge-m3`.
  3. GrievAI will function normally even without Ollama using its built-in deterministic fallback engine.

### 3. Port Already in Use (8000 or 5173)
- **Symptom**: `[Errno 10048] error while attempting to bind on address ('0.0.0.0', 8000)`
- **Fix**: Change the port in your startup command:
  - For Backend: `uvicorn app.main:app --reload --port 8001` (remember to update `VITE_API_URL` in `frontend/.env`).
  - For Frontend: Vite will automatically suggest the next open port (e.g., `5174`).

### 4. Database Connection Errors
- **Symptom**: `psycopg.OperationalError: could not connect to server`
- **Fix**: If you don't have PostgreSQL installed locally, switch to SQLite for quick testing by editing `backend/.env`:
  ```ini
  DATABASE_URL=sqlite:///./grievai_dev.db
  ```
  Then re-run `python seed.py` and restart the backend.

---

## 📜 License & Contributions

- **License**: MIT License. Open source for educational and institutional research purposes.
- **Contributions**: Contributions, issue reports, and pull requests are welcome!
