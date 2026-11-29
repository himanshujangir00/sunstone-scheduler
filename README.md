# Sunstone Automated College Timetable & Resource Scheduling System

A full-stack, zero-conflict **Automated College Timetable & Resource Scheduling System** built for modern tech-enabled campuses (**@SunstoneIND**), combining a **React (Vite) + Tailwind CSS + `@dnd-kit/core`** workspace with a **FastAPI + SQLAlchemy (PostgreSQL / SQLite)** backend and a modular **DSA Scheduling Engine**.

---

## Live Deployment & Repository

| Resource | Link |
| --- | --- |
| **Live Web App (Vercel)** | https://sunstone-scheduler.vercel.app |
| **Live Backend API (Render)** | https://sunstone-scheduler-api.onrender.com |
| **API Health Check** | https://sunstone-scheduler-api.onrender.com/api/health |
| **GitHub Repository** | https://github.com/himanshujangir00/sunstone-scheduler |

> **Note:** On free-tier Render hosting, the first API request after inactivity may take ~30–50 seconds while the container wakes up. On startup, the backend automatically seeds the **Sunstone Campus Preset** and generates a conflict-free timetable if the database is empty.

---

## Key Features

- **Sunstone Campus Branding (`@SunstoneIND`):** Deep Navy Blue (`#0B192C`) & Amber/Gold (`#F59E0B`) UI with the Sunstone stepped-block crest mark, analytics KPI cards, faculty workload bars, and classroom/lab occupancy heatmap.
- **Modular DSA Scheduling Engine (`SchedulerEngine`):**
  - **Priority Queue (Binary Min/Max Heap)** (`backend/app/engine/priority_queue.py`) prioritizing 2-hour continuous Labs, visiting faculty with tight availability windows, scarce rooms, and high-credit core subjects.
  - **Graph Coloring (DSatur & Welsh-Powell)** (`backend/app/engine/conflict_graph.py`) modeling sessions as vertices and shared faculty/batch/room constraints as edges.
  - **CSP & Recursive Backtracking with Forward Checking** (`backend/app/engine/constraints.py`, `backend/app/engine/scheduler.py`) enforcing hard constraints (zero faculty/batch/room overlap, capacity checks, Lab-to-Lab room matching, availability matrix, continuous non-lunch 2-hr blocks) and minimizing soft penalties.
  - **Algorithm Visualizer Drawer:** Inspect solve runtime (`ms`), graph vertices/edges, nodes colored, backtracks performed, and step-by-step solver trace.
- **Independent Per-Tab Resource Management (`ResourceManager.jsx`):**
  - Separate tabs for **Faculty** (with interactive Day × Slot availability matrix), **Subjects** (Theory vs. 2-hr Lab), **Student Batches**, **Rooms & Labs**, and **Time Slots**.
  - Each tab works independently with its own **Paste List & Submit** box (one item per line with smart defaults) and **direct inline table row editing** (`Edit` → `Save`/`Cancel`), saving straight to PostgreSQL/SQLite.
  - **Bulk Import Modal (`CSV / PDF / Quick Paste`):** Upload `.csv` templates, paste Excel/Google Sheets ranges, or upload `.pdf` files (with `pypdf` extraction, `pypdfium2` + `rapidocr-onnxruntime` OCR fallback for scanned PDFs, editable raw text, and interactive column mapping).
- **Transposed Interactive Timetable Grid & Drag-and-Drop (`TimetableGrid.jsx`):**
  - Weekdays (`Mon`–`Sat`) down the left column and time slots across the top header row with a vertical **Campus Lunch Break** column and 2-hour lab indicators.
  - Filter by **Batch**, **Faculty**, **Classroom**, or **Master** view.
  - Drag and drop scheduled cards via `@dnd-kit/core` with real-time slot validation highlighting valid slots in green and conflicting slots in red with exact CSP conflict reasons.
- **Emergency Leave & Smart Substitution (`SubstitutionView.jsx`):**
  - Select a faculty member on leave for a day/slot to rank available replacement faculty via Max-Heap Priority Queue or pick conflict-free reschedule slots.
- **Read-Only Student & Faculty Portal + Batch QR (`StudentPortalView.jsx`, `BatchQrModal.jsx`):**
  - Instant header/sidebar toggle between **Admin Console** and read-only **Student Portal** (supports deep links via `/?mode=student&batch=<batchId>`), **Today's Live & Upcoming Classes** banner, and scannable **Share Batch QR** PNG/link generator.
- **Multi-Format Exports:** Export master or filtered schedules as formatted **PDF** (`jspdf` + `jspdf-autotable`), **Excel (`.xlsx`)** (`xlsx`), or recurring **`.ics` Calendar** feeds (`/api/export/ics`).

---

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Lucide Icons (`lucide-react`), `@dnd-kit/core`, `qrcode.react`, `jspdf`, `jspdf-autotable`, `xlsx`
- **Backend:** Python 3.11+, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2, `psycopg[binary]`, `pypdf`, `pypdfium2`, `rapidocr-onnxruntime`, Pillow
- **Database:** PostgreSQL (via `DATABASE_URL`, Neon SSL-ready) with zero-config SQLite (`timetable.db`) fallback locally

---

## Project Structure

```text
sunstone-scheduler/
├── backend/
│   ├── app/
│   │   ├── engine/
│   │   │   ├── conflict_graph.py   # ConflictGraph (Welsh-Powell & DSatur)
│   │   │   ├── constraints.py      # Hard & Soft CSP ConstraintChecker
│   │   │   ├── priority_queue.py   # Binary Min/Max Heap Priority Queue
│   │   │   └── scheduler.py        # SchedulerEngine + DnD validator + substitution
│   │   ├── database.py             # SQLAlchemy PostgreSQL / SQLite persistence
│   │   ├── main.py                 # FastAPI REST endpoints & CORS
│   │   ├── models.py               # Pydantic schemas
│   │   ├── pdf_parser.py           # PDF text & OCR table extraction
│   │   └── presets.py              # Sunstone Campus Preset dataset
│   ├── tests/
│   │   └── test_scheduler_engine.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/client.js           # API client (VITE_API_URL / /api proxy)
│   │   ├── components/             # Dashboard, ResourceManager, TimetableGrid, Portal, Modals
│   │   └── utils/exporters.js      # PDF, Excel (.xlsx), and .ics exporters
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.js
└── README.md
```

---

## Running Locally (Windows PowerShell)

### 1. Clone the Repository

```powershell
git clone https://github.com/himanshujangir00/sunstone-scheduler.git
cd sunstone-scheduler
```

### 2. Start the FastAPI Backend (`http://127.0.0.1:8000`)

From the `backend` directory:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- **Local SQLite fallback:** If `DATABASE_URL` is not set, the backend automatically uses local `timetable.db`.
- **PostgreSQL / Neon:** Set `$env:DATABASE_URL = "postgresql://..."` before starting `uvicorn` to persist to PostgreSQL.
- **Run backend tests:**

```powershell
pytest tests -v
```

### 3. Start the React (Vite) Frontend (`http://localhost:5173`)

Requires Node.js (v18+ LTS). Open a second PowerShell terminal in the `frontend` directory:

```powershell
cd frontend
npm install
npm run dev
```

To create a production bundle:

```powershell
npm run build
```

> Locally, Vite proxies `/api` requests to `http://127.0.0.1:8000`. In production (Vercel), set the `VITE_API_URL` environment variable to your deployed backend origin (for example, `https://sunstone-scheduler-api.onrender.com`).
