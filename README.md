# Sunstone Automated College Timetable & Resource Scheduling System

Full-stack automated campus timetable scheduler built with **React (Vite) + Tailwind CSS + `@dnd-kit/core`** and **FastAPI + SQLite**, powered by a modular DSA Scheduling Engine.

## Architecture

- `backend/app/engine/priority_queue.py`: Binary Min/Max Heap (`SchedulingPriorityQueue`) prioritizing 2-hour continuous Labs, visiting faculty with constrained availability, scarce rooms, and high-credit courses.
- `backend/app/engine/conflict_graph.py`: Undirected `ConflictGraph` modeling sessions as vertices and shared faculty/batch/room bottlenecks as edges, with **Welsh-Powell** static degree and **DSatur** dynamic saturation degree.
- `backend/app/engine/constraints.py`: Hard (zero overlap, room capacity, lab-to-lab matching, availability matrix, continuous non-break 2-hr lab blocks) and Soft CSP constraint evaluation.
- `backend/app/engine/scheduler.py`: `SchedulerEngine` combining Priority Queue + DSatur Graph Coloring + Recursive Backtracking with Forward Checking, real-time DnD grid validation, and Emergency Leave Smart Substitution.
- `frontend/src/`: React + Vite + Tailwind CSS dashboard, CRUD Resource Manager, Algorithm Visualizer Drawer, `@dnd-kit/core` Drag-and-Drop Timetable Grid, Smart Substitution Tool, and PDF/Excel/`.ics` Export Center.

## Running Locally

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)

From `C:\Users\Himanshu\.gemini\antigravity\scratch\sunstone-scheduler\backend`:

```powershell
$env:PYTHONPATH = "$PWD;$PWD\.packages"
& "C:\Users\Himanshu\AppData\Roaming\uv\python\cpython-3.11.15-windows-x86_64-none\python.exe" -m uvicorn app.main:app --reload --port 8000
```

### 2. Start the React (Vite) Frontend (`http://localhost:5173`)

Requires Node.js (v18+ LTS). From `C:\Users\Himanshu\.gemini\antigravity\scratch\sunstone-scheduler\frontend`:

```powershell
npm install
npm run dev
```
