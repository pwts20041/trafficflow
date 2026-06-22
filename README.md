# TrafficFlow AI — Complete Platform

AI-assisted traffic data collection and transportation study workflow with **mandatory engineer verification**.

**Workflow:** Video → AI Count → QA Review → TMC Excel → Charts → Report Draft → Engineer Approval

## Architecture

| Component | Stack |
|-----------|-------|
| Web App | Next.js 15, TypeScript, Tailwind, Prisma |
| AI Service | Python FastAPI, YOLO11, OpenCV, ByteTrack-style tracking |
| Database | PostgreSQL |
| Queue | Redis |
| Storage | MinIO (S3-compatible) |

## Modules (All 12)

1. **Project Workspace** — Projects, clients, intersections, report types
2. **Video Upload** — MP4/MOV/AVI with metadata
3. **Computer Vision** — YOLO detection + object tracking
4. **Movement Classification** — L/T/R counts, ped/bike, U-turns
5. **Count Interval Engine** — 15-min TMC, peak hour summaries
6. **QA Engine** — Confidence flags, review-needed clips
7. **Human Review Console** — Corrections, approve, lock counts
8. **TMC Excel Generator** — Municipality-friendly spreadsheets
9. **Charts & Diagrams** — Volume charts, movement diagrams
10. **Municipality Rule Engine** — Ontario municipalities, checklists
11. **Report Generator** — Draft traffic study Word sections
12. **Municipal Comment Response** — AI draft responses

## Quick Start (easy — recommended)

**Requirements:** [Docker Desktop](https://www.docker.com/products/docker-desktop/), [Node.js 20+](https://nodejs.org/), [Python 3.11+](https://www.python.org/downloads/)

### First time

Double-click **`scripts\setup.bat`** or run:

```powershell
.\scripts\setup.ps1
```

This installs everything and **automatically uses your GPU** (NVIDIA or Apple) if present — no manual configuration.

### Every day

Double-click **`scripts\start.bat`** or run:

```powershell
.\scripts\start.ps1
```

Opens the app at http://localhost:3000 (demo login below if `SEED_DEMO=true`).

---

## Manual Quick Start (advanced)

### 1. Start infrastructure

```bash
docker compose up -d postgres redis minio
```

### 2. Configure environment

```bash
cp .env.example web/.env
```

### 3. Setup database

```bash
cd web
npm install
npm run db:setup
```

### 4. Start web app

```bash
npm run dev
```

Open http://localhost:3000

### 5. AI + worker (required for video counting)

```powershell
cd ai-service
.\scripts\install-ai.ps1
.\.venv\Scripts\Activate.ps1
$env:YOLO_DEVICE="auto"
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

```bash
cd web && npm run worker
```

---

## Demo Login

| Role | Email | Password |
|------|-------|----------|
| Analyst | analyst@demo-traffic.ca | demo1234 |
| Engineer | engineer@demo-traffic.ca | demo1234 |
| Owner | owner@demo-traffic.ca | demo1234 |

## Full Docker Stack

```bash
docker compose up --build
cd web && npm install && npm run db:setup && npm run dev
```

## API Endpoints

- `POST /api/auth/login` — Authentication
- `GET/POST /api/projects` — Project CRUD
- `POST /api/videos` — Video upload
- `POST /api/videos/:id` — Trigger AI processing
- `POST /api/videos/:id/review` — Corrections & approval
- `POST /api/exports` — TMC Excel, PDF, diagrams
- `POST /api/reports` — Generate traffic study draft
- `POST /api/comments` — Municipal comment response
- `POST /api/benchmark` — Accuracy benchmarking
- `GET /api/municipalities` — Ontario municipality profiles

## AI Service

- `GET /health` — Health check
- `POST /process` — Video → counts pipeline
- `POST /benchmark` — AI vs human accuracy

## Legal Disclaimer

TrafficFlow AI does not provide professional engineering judgment. Outputs are draft technical materials requiring review and approval by qualified professionals before submission to municipalities, regions, or government agencies.
