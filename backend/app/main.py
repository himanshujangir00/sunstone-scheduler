"""FastAPI Backend Server for Sunstone Automated College Timetable & Resource Scheduling."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Optional
import uuid

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse

from .database import Database
from .engine.constraints import entry_occupied_slots
from .engine.scheduler import SchedulerEngine
from .models import (
    AffectedClassSubstitution,
    ApplyMoveRequest,
    AssignSubstituteRequest,
    Batch,
    Faculty,
    GenerateRequest,
    GenerateResponse,
    MoveValidationRequest,
    MoveValidationResponse,
    Room,
    ScheduledClass,
    Subject,
    SubstitutionRequest,
    TimeSlot,
)
from .presets import get_sunstone_preset

app = FastAPI(
    title="Sunstone Automated College Timetable & Resource Scheduling API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

db = Database()


def _build_engine() -> SchedulerEngine:
    return SchedulerEngine(
        faculty=db.list_faculty(),
        subjects=db.list_subjects(),
        batches=db.list_batches(),
        rooms=db.list_rooms(),
        slots=db.list_slots(),
        days=db.get_days(),
    )


def _ensure_initialized() -> None:
    """Seed Sunstone preset and generate initial schedule on startup if empty."""
    if not db.list_slots() and not db.list_batches():
        db.clear_all_and_seed(get_sunstone_preset())
    if not db.list_entries() and db.list_batches() and db.list_subjects():
        engine = _build_engine()
        entries, _, stats = engine.generate()
        db.replace_entries(entries)
        db.set_last_stats(stats)


_ensure_initialized()


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "engine": "DSatur + PriorityQueue + Backtracking CSP",
        "database": db.backend,
    }


@app.get("/api/state")
def get_full_state():
    """Return all campus resources, current timetable entries, and last solver stats."""
    entries = db.list_entries()
    engine = _build_engine()
    conflict_score, summary = engine.audit_schedule(entries)
    return {
        "days": db.get_days(),
        "slots": db.list_slots(),
        "batches": db.list_batches(),
        "rooms": db.list_rooms(),
        "faculty": db.list_faculty(),
        "subjects": db.list_subjects(),
        "entries": entries,
        "conflict_score": conflict_score,
        "constraint_summary": summary,
        "last_stats": db.get_last_stats(),
    }


@app.post("/api/preset/sunstone")
def load_sunstone_preset(auto_generate: bool = True):
    """One-Click 'Load Sunstone Campus Preset' endpoint."""
    preset = get_sunstone_preset()
    db.clear_all_and_seed(preset)

    if auto_generate:
        engine = _build_engine()
        entries, unscheduled, stats = engine.generate()
        db.replace_entries(entries)
        db.set_last_stats(stats)
        return {
            "seeded": True,
            "entries": entries,
            "unscheduled": unscheduled,
            "stats": stats,
        }
    return {"seeded": True, "entries": [], "unscheduled": [], "stats": None}


# ---------------- Resource CRUD ----------------

@app.post("/api/faculty", response_model=Faculty)
def save_faculty(item: Faculty):
    if not item.id:
        item.id = f"f-{uuid.uuid4().hex[:6]}"
    return db.upsert_faculty(item)


@app.delete("/api/faculty/{faculty_id}")
def remove_faculty(faculty_id: str):
    db.delete_faculty(faculty_id)
    return {"deleted": faculty_id}


@app.post("/api/subjects", response_model=Subject)
def save_subject(item: Subject):
    if not item.id:
        item.id = f"sub-{uuid.uuid4().hex[:6]}"
    return db.upsert_subject(item)


@app.delete("/api/subjects/{subject_id}")
def remove_subject(subject_id: str):
    db.delete_subject(subject_id)
    return {"deleted": subject_id}


@app.post("/api/batches", response_model=Batch)
def save_batch(item: Batch):
    if not item.id:
        item.id = f"b-{uuid.uuid4().hex[:6]}"
    return db.upsert_batch(item)


@app.delete("/api/batches/{batch_id}")
def remove_batch(batch_id: str):
    db.delete_batch(batch_id)
    return {"deleted": batch_id}


@app.post("/api/rooms", response_model=Room)
def save_room(item: Room):
    if not item.id:
        item.id = f"r-{uuid.uuid4().hex[:6]}"
    return db.upsert_room(item)


@app.delete("/api/rooms/{room_id}")
def remove_room(room_id: str):
    db.delete_room(room_id)
    return {"deleted": room_id}


@app.post("/api/slots", response_model=TimeSlot)
def save_slot(item: TimeSlot):
    if not item.id:
        item.id = f"S{len(db.list_slots()) + 1}"
    return db.upsert_slot(item)


@app.delete("/api/slots/{slot_id}")
def remove_slot(slot_id: str):
    db.delete_slot(slot_id)
    return {"deleted": slot_id}


# ---------------- Scheduling & DnD Validation ----------------

@app.post("/api/schedule/generate", response_model=GenerateResponse)
def generate_timetable(req: GenerateRequest):
    """Run Graph Coloring (DSatur) + Priority Queue + Backtracking CSP solver."""
    if req.days:
        db.set_days(req.days)
    engine = SchedulerEngine(
        faculty=db.list_faculty(),
        subjects=db.list_subjects(),
        batches=db.list_batches(),
        rooms=db.list_rooms(),
        slots=db.list_slots(),
        days=req.days or db.get_days(),
        strict_theory_non_lab=req.strict_theory_non_lab,
    )
    entries, unscheduled, stats = engine.generate(
        use_backtracking=req.use_backtracking,
        max_backtracks=req.max_backtracks,
    )
    db.replace_entries(entries)
    db.set_last_stats(stats)
    return GenerateResponse(entries=entries, unscheduled=unscheduled, stats=stats)


@app.post("/api/schedule/validate-move", response_model=MoveValidationResponse)
def validate_move(req: MoveValidationRequest):
    """Real-time conflict check across every grid cell for drag-and-drop editing."""
    engine = _build_engine()
    entries = db.list_entries()
    target_valid, target_reasons, slot_map = engine.validate_move(
        entries=entries,
        entry_id=req.entry_id,
        target_day=req.target_day,
        target_slot_id=req.target_slot_id,
        target_room_id=req.target_room_id,
    )
    return MoveValidationResponse(
        entry_id=req.entry_id,
        target_valid=target_valid,
        target_reasons=target_reasons,
        slot_map=slot_map,
    )


@app.post("/api/schedule/move")
def apply_move(req: ApplyMoveRequest):
    """Move a scheduled class to a new day/slot/room if conflict-free."""
    engine = _build_engine()
    entries = db.list_entries()
    target = next((e for e in entries if e.id == req.entry_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Scheduled class not found")

    target_valid, reasons, slot_map = engine.validate_move(
        entries=entries,
        entry_id=req.entry_id,
        target_day=req.target_day,
        target_slot_id=req.target_slot_id,
        target_room_id=req.target_room_id,
    )
    if not target_valid and not req.force:
        raise HTTPException(status_code=409, detail={"reasons": reasons})

    cell = slot_map.get(f"{req.target_day}:{req.target_slot_id}")
    chosen_room_id = req.target_room_id or (cell.suggested_room_id if cell and cell.suggested_room_id else target.room_id)
    req_slots = engine.checker.get_required_slots(req.target_slot_id, target.duration_slots)
    if not req_slots:
        raise HTTPException(status_code=400, detail="Invalid target slot (break or insufficient consecutive slots for Lab)")

    target.day = req.target_day
    target.slot_id = req.target_slot_id
    target.end_slot_id = req_slots[-1] if len(req_slots) > 1 else None
    target.room_id = chosen_room_id
    db.upsert_entry(target)

    updated_entries = db.list_entries()
    conflict_score, summary = engine.audit_schedule(updated_entries)
    return {
        "updated_entry": target,
        "entries": updated_entries,
        "conflict_score": conflict_score,
        "constraint_summary": summary,
    }


# ---------------- Emergency Leave / Smart Substitution ----------------

@app.post("/api/schedule/substitute", response_model=list[AffectedClassSubstitution])
def find_substitutes(req: SubstitutionRequest):
    """Suggest ranked substitute faculty via Priority Queue for an emergency leave slot."""
    engine = _build_engine()
    entries = db.list_entries()
    return engine.suggest_substitutes(
        entries=entries,
        faculty_id=req.faculty_id,
        day=req.day,
        slot_id=req.slot_id,
    )


@app.post("/api/schedule/assign-substitute")
def assign_substitute(req: AssignSubstituteRequest):
    """Apply selected substitute faculty to a scheduled class."""
    engine = _build_engine()
    entries = db.list_entries()
    target = next((e for e in entries if e.id == req.entry_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Scheduled class not found")

    hard = engine.checker.check_hard_constraints(
        batch_id=target.batch_id,
        subject_id=target.subject_id,
        faculty_id=req.substitute_faculty_id,
        room_id=target.room_id,
        day=target.day,
        start_slot_id=target.slot_id,
        duration_slots=target.duration_slots,
        existing_entries=entries,
        ignore_entry_id=target.id,
    )
    if not hard.valid:
        raise HTTPException(status_code=409, detail={"reasons": hard.reasons})

    if not target.original_faculty_id:
        target.original_faculty_id = target.faculty_id
    target.faculty_id = req.substitute_faculty_id
    target.is_substituted = True
    db.upsert_entry(target)

    updated_entries = db.list_entries()
    conflict_score, summary = engine.audit_schedule(updated_entries)
    return {
        "updated_entry": target,
        "entries": updated_entries,
        "conflict_score": conflict_score,
        "constraint_summary": summary,
    }


# ---------------- Analytics & .ics Export ----------------

@app.get("/api/analytics")
def get_analytics():
    """Compute KPI cards, faculty workload distribution, and room occupancy heatmap."""
    batches = db.list_batches()
    faculty = db.list_faculty()
    rooms = db.list_rooms()
    slots = [s for s in db.list_slots() if not s.is_break]
    days = db.get_days()
    entries = db.list_entries()
    engine = _build_engine()
    conflict_score, constraint_summary = engine.audit_schedule(entries)

    total_room_slot_capacity = max(1, len(rooms) * len(days) * len(slots))
    occupied_room_slots = sum(e.duration_slots for e in entries)
    room_utilization_pct = round((occupied_room_slots / total_room_slot_capacity) * 100, 1)

    fac_hours: dict[str, int] = {f.id: 0 for f in faculty}
    for e in entries:
        fac_hours[e.faculty_id] = fac_hours.get(e.faculty_id, 0) + e.duration_slots

    faculty_workload = [
        {
            "faculty_id": f.id,
            "name": f.name,
            "department": f.department,
            "assigned_hours": fac_hours.get(f.id, 0),
            "max_hours": f.max_hours_per_week,
            "utilization_pct": round((fac_hours.get(f.id, 0) / max(1, f.max_hours_per_week)) * 100, 1),
            "is_visiting": f.is_visiting,
        }
        for f in faculty
    ]

    # Room Occupancy Heatmap: room x day count & percentage
    total_slots_per_day = max(1, len(slots))
    room_heatmap = []
    for r in rooms:
        day_counts = {d: 0 for d in days}
        for e in entries:
            if e.room_id == r.id and e.day in day_counts:
                day_counts[e.day] += e.duration_slots
        total_r = sum(day_counts.values())
        room_heatmap.append(
            {
                "room_id": r.id,
                "room_name": r.name,
                "room_type": r.type,
                "capacity": r.capacity,
                "total_hours": total_r,
                "utilization_pct": round((total_r / max(1, len(days) * total_slots_per_day)) * 100, 1),
                "by_day": {
                    d: {
                        "hours": day_counts[d],
                        "pct": round((day_counts[d] / total_slots_per_day) * 100, 0),
                    }
                    for d in days
                },
            }
        )

    return {
        "kpis": {
            "total_batches": len(batches),
            "active_faculty": len(faculty),
            "total_rooms": len(rooms),
            "total_scheduled_hours": occupied_room_slots,
            "room_utilization_pct": room_utilization_pct,
            "conflict_score": conflict_score,
        },
        "faculty_workload": faculty_workload,
        "room_heatmap": room_heatmap,
        "constraint_summary": constraint_summary,
    }


@app.get("/api/export/ics", response_class=PlainTextResponse)
def export_ics(
    filter_type: Optional[str] = Query(default=None),
    filter_id: Optional[str] = Query(default=None),
):
    """Generate RFC-5545 .ics calendar file for filtered or master timetable."""
    entries = db.list_entries()
    if filter_type == "batch" and filter_id:
        entries = [e for e in entries if e.batch_id == filter_id]
    elif filter_type == "faculty" and filter_id:
        entries = [e for e in entries if e.faculty_id == filter_id]
    elif filter_type == "room" and filter_id:
        entries = [e for e in entries if e.room_id == filter_id]

    subj_map = {s.id: s for s in db.list_subjects()}
    fac_map = {f.id: f for f in db.list_faculty()}
    batch_map = {b.id: b for b in db.list_batches()}
    room_map = {r.id: r for r in db.list_rooms()}
    slot_map = {s.id: s for s in db.list_slots()}

    # Anchor to the upcoming Monday for recurring weekly RRULE events
    today = datetime.now().date()
    days_until_mon = (0 - today.weekday()) % 7
    base_monday = today + timedelta(days=days_until_mon)
    day_offsets = {"Mon": 0, "Tue": 1, "Wed": 2, "Thu": 3, "Fri": 4, "Sat": 5}

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Sunstone//Automated Timetable Scheduler//EN",
        "CALSCALE:GREGORIAN",
        "X-WR-CALNAME:Sunstone Campus Timetable",
    ]

    for e in entries:
        s_slot = slot_map.get(e.slot_id)
        e_slot = slot_map.get(e.end_slot_id) if e.end_slot_id else s_slot
        if not s_slot or not e_slot or e.day not in day_offsets:
            continue
        event_date = base_monday + timedelta(days=day_offsets[e.day])
        dt_start = f"{event_date.strftime('%Y%m%d')}T{s_slot.start_time.replace(':', '')}00"
        dt_end = f"{event_date.strftime('%Y%m%d')}T{e_slot.end_time.replace(':', '')}00"
        subj = subj_map.get(e.subject_id)
        fac = fac_map.get(e.faculty_id)
        batch = batch_map.get(e.batch_id)
        room = room_map.get(e.room_id)
        summary = f"{subj.code if subj else ''} {subj.name if subj else e.subject_id} ({batch.name if batch else e.batch_id})"
        desc = f"Faculty: {fac.name if fac else e.faculty_id}\\nBatch: {batch.name if batch else e.batch_id}\\nType: {'2-hr Lab' if e.is_lab else 'Theory'}"
        loc = room.name if room else e.room_id
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:{e.id}@sunstone.scheduler",
                f"DTSTART:{dt_start}",
                f"DTEND:{dt_end}",
                "RRULE:FREQ=WEEKLY;COUNT=16",
                f"SUMMARY:{summary}",
                f"LOCATION:{loc}",
                f"DESCRIPTION:{desc}",
                "END:VEVENT",
            ]
        )

    lines.append("END:VCALENDAR")
    return PlainTextResponse("\r\n".join(lines), media_type="text/calendar")
