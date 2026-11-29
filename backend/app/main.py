"""FastAPI Backend Server for Sunstone Automated College Timetable & Resource Scheduling."""

from __future__ import annotations

from datetime import datetime, timedelta
import re
from typing import Literal, Optional
import uuid

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse

from .database import Database
from .engine.constraints import entry_occupied_slots
from .engine.scheduler import SchedulerEngine
from .pdf_parser import extract_pdf_text_with_fallback, parse_pdf_resource_rows
from .models import (
    AffectedClassSubstitution,
    ApplyMoveRequest,
    AssignSubstituteRequest,
    Batch,
    BulkImportRequest,
    BulkImportResponse,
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
from .presets import get_sunstone_kl_preset, get_sunstone_preset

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


def _compute_bootstrap_payload() -> dict:
    """Gather full campus state and analytics in a single DB read pass."""
    days = db.get_days()
    all_slots = db.list_slots()
    teaching_slots = [s for s in all_slots if not s.is_break]
    batches = db.list_batches()
    rooms = db.list_rooms()
    faculty = db.list_faculty()
    subjects = db.list_subjects()
    entries = db.list_entries()
    last_stats = db.get_last_stats()

    engine = SchedulerEngine(
        faculty=faculty,
        subjects=subjects,
        batches=batches,
        rooms=rooms,
        slots=all_slots,
        days=days,
    )
    conflict_score, constraint_summary = engine.audit_schedule(entries)

    total_room_slot_capacity = max(1, len(rooms) * len(days) * len(teaching_slots))
    occupied_room_slots = sum(e.duration_slots for e in entries)
    room_utilization_pct = round(
        (occupied_room_slots / total_room_slot_capacity) * 100, 1
    )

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
            "utilization_pct": round(
                (fac_hours.get(f.id, 0) / max(1, f.max_hours_per_week)) * 100, 1
            ),
            "is_visiting": f.is_visiting,
        }
        for f in faculty
    ]

    total_slots_per_day = max(1, len(teaching_slots))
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
                "utilization_pct": round(
                    (total_r / max(1, len(days) * total_slots_per_day)) * 100, 1
                ),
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
        "state": {
            "days": days,
            "slots": all_slots,
            "batches": batches,
            "rooms": rooms,
            "faculty": faculty,
            "subjects": subjects,
            "entries": entries,
            "conflict_score": conflict_score,
            "constraint_summary": constraint_summary,
            "last_stats": last_stats,
        },
        "analytics": {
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
        },
    }


@app.get("/health")
@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "engine": "DSatur + PriorityQueue + Backtracking CSP",
        "database": db.backend,
    }


@app.get("/api/bootstrap")
def get_bootstrap():
    """Single lightweight endpoint returning initial resources, timetable, and analytics."""
    return _compute_bootstrap_payload()


@app.get("/api/resources")
def get_resources():
    """Return campus resources (days, slots, batches, rooms, faculty, subjects)."""
    state = _compute_bootstrap_payload()["state"]
    return {
        "days": state["days"],
        "slots": state["slots"],
        "batches": state["batches"],
        "rooms": state["rooms"],
        "faculty": state["faculty"],
        "subjects": state["subjects"],
    }


@app.get("/api/faculty")
def list_faculty():
    """Return all faculty records."""
    _ensure_initialized()
    return db.list_faculty()


@app.get("/api/state")
def get_full_state():
    """Return all campus resources, current timetable entries, and last solver stats."""
    return _compute_bootstrap_payload()["state"]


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


@app.post("/api/preset/sunstone-kl")
def load_sunstone_kl_preset(auto_generate: bool = True):
    """One-Click 'Load Sunstone K & L Section Preset' endpoint for B.Tech III Sem K & L."""
    preset = get_sunstone_kl_preset()
    db.clear_all_and_seed(preset)

    if auto_generate:
        engine = _build_engine()
        entries, unscheduled, stats = engine.generate()
        db.replace_entries(entries)
        db.set_last_stats(stats)
        return {
            "seeded": True,
            "preset": "sunstone-kl",
            "entries": entries,
            "unscheduled": unscheduled,
            "stats": stats,
        }
    return {"seeded": True, "preset": "sunstone-kl", "entries": [], "unscheduled": [], "stats": None}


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
        existing_ids = {s.id for s in db.list_slots()}
        idx = len(existing_ids) + 1
        while f"S{idx}" in existing_ids:
            idx += 1
        item.id = f"S{idx}"
    return db.upsert_slot(item)


@app.delete("/api/slots/{slot_id}")
def remove_slot(slot_id: str):
    db.delete_slot(slot_id)
    return {"deleted": slot_id}


def _normalize_room_type(raw_type: Optional[str]) -> str:
    val = (raw_type or "Lecture Hall").strip().lower()
    if "lab" in val:
        return "Lab"
    if "seminar" in val or "auditorium" in val:
        return "Seminar Hall"
    return "Lecture Hall"


def _parse_bool(val) -> bool:
    if isinstance(val, bool):
        return val
    return str(val or "").strip().lower() in ("true", "1", "yes", "y", "visiting")


def _parse_tags(val) -> list[str]:
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip()]
    raw = str(val or "").strip()
    if not raw:
        return []
    sep = ";" if ";" in raw else ("|" if "|" in raw else ",")
    return [x.strip() for x in raw.split(sep) if x.strip()]


_SUBJECT_PALETTE = [
    "#4f46e5",
    "#0891b2",
    "#7c3aed",
    "#0284c7",
    "#059669",
    "#d97706",
    "#e11d48",
    "#0d9488",
]


def _default_faculty_email(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", ".", name.lower()).strip(".")
    return f"{slug or 'faculty'}@sunstone.edu.in"


def _default_subject_code(name: str, idx: int) -> str:
    alnum = re.sub(r"[^A-Za-z0-9]+", "", name).upper()
    return alnum[:8] if alnum else f"SUB{100 + idx}"


def _infer_room_type(name: str, raw_type: Optional[str]) -> str:
    if raw_type and str(raw_type).strip():
        return _normalize_room_type(raw_type)
    lower = name.lower()
    if "lab" in lower:
        return "Lab"
    if "seminar" in lower or "auditorium" in lower:
        return "Seminar Hall"
    return "Lecture Hall"


def _infer_batch_defaults(name: str) -> tuple[str, int]:
    sem_match = re.search(r"sem(?:ester)?[\s\-:]*(\d+)", name, re.IGNORECASE)
    semester = int(sem_match.group(1)) if sem_match else 1
    cleaned = re.split(r"\bsem(?:ester)?\b", name, maxsplit=1, flags=re.IGNORECASE)[0].strip(" -:,")
    program = cleaned or "B.Tech"
    return program, max(1, semester)


def _infer_slot_times(label: str, raw_start: Optional[str], raw_end: Optional[str]) -> tuple[str, str]:
    start = str(raw_start or "").strip()
    end = str(raw_end or "").strip()
    if not (start and end):
        match = re.search(r"(\d{1,2}:\d{2})\s*[-–to]+\s*(\d{1,2}:\d{2})", label, re.IGNORECASE)
        if match:
            s_raw, e_raw = match.group(1), match.group(2)
            start = start or s_raw.zfill(5)
            end = end or e_raw.zfill(5)
    return start or "09:00", end or "10:00"


def _validate_and_persist_bulk_items(
    resource_type: Literal["faculty", "subjects", "rooms", "batches", "slots"],
    items: list[dict],
    replace_existing: bool = False,
) -> BulkImportResponse:
    """Validate and bulk-persist Faculty, Subjects, Rooms, Batches, or TimeSlots to PostgreSQL/SQLite."""
    if not items:
        raise HTTPException(status_code=400, detail="No rows provided for import.")

    validated = []
    errors: list[str] = []

    if resource_type == "faculty":
        existing_by_name = {f.name.strip().lower(): f.id for f in db.list_faculty()}
        for idx, row in enumerate(items, start=1):
            name = str(row.get("name") or "").strip()
            if not name:
                errors.append(f"Row {idx}: Faculty name is required.")
                continue
            item_id = str(row.get("id") or "").strip() or existing_by_name.get(name.lower()) or f"f-{uuid.uuid4().hex[:6]}"
            email_val = str(row.get("email") or "").strip() or _default_faculty_email(name)
            try:
                max_hrs = int(float(row.get("max_hours_per_week") or 18))
                validated.append(
                    Faculty(
                        id=item_id,
                        name=name,
                        email=email_val,
                        department=str(row.get("department") or "Computer Science").strip() or "Computer Science",
                        designation=str(row.get("designation") or "Assistant Professor").strip() or "Assistant Professor",
                        is_visiting=_parse_bool(row.get("is_visiting")),
                        max_hours_per_week=max(1, min(60, max_hrs)),
                        availability=_parse_tags(row.get("availability")),
                        preferred_slots=_parse_tags(row.get("preferred_slots")),
                        expertise_tags=_parse_tags(row.get("expertise_tags")),
                    )
                )
            except Exception as exc:
                errors.append(f"Row {idx} ({name}): {exc}")
        db_kind = "faculty"

    elif resource_type == "subjects":
        existing_by_name = {s.name.strip().lower(): s.id for s in db.list_subjects()}
        faculty_by_name = {f.name.strip().lower(): f.id for f in db.list_faculty()}
        for idx, row in enumerate(items, start=1):
            name = str(row.get("name") or "").strip()
            if not name:
                errors.append(f"Row {idx}: Subject name is required.")
                continue
            item_id = str(row.get("id") or "").strip() or existing_by_name.get(name.lower()) or f"sub-{uuid.uuid4().hex[:6]}"
            raw_is_lab = row.get("is_lab")
            is_lab = (
                _parse_bool(raw_is_lab)
                if raw_is_lab is not None and str(raw_is_lab).strip() != ""
                else bool(re.search(r"\blab\b", name, re.IGNORECASE))
            )
            raw_fac = str(row.get("faculty_id") or "").strip()
            resolved_fac = faculty_by_name.get(raw_fac.lower(), raw_fac) if raw_fac else ""
            try:
                credits = int(float(row.get("credits") or (2 if is_lab else 3)))
                hours = int(float(row.get("hours_per_week") or (2 if is_lab else 3)))
                validated.append(
                    Subject(
                        id=item_id,
                        code=str(row.get("code") or "").strip() or _default_subject_code(name, idx),
                        name=name,
                        credits=max(1, credits),
                        hours_per_week=max(2 if is_lab else 1, hours),
                        is_lab=is_lab,
                        department=str(row.get("department") or "Computer Science").strip() or "Computer Science",
                        batch_ids=_parse_tags(row.get("batch_ids")),
                        faculty_id=resolved_fac,
                        color=str(row.get("color") or "").strip() or _SUBJECT_PALETTE[(idx - 1) % len(_SUBJECT_PALETTE)],
                    )
                )
            except Exception as exc:
                errors.append(f"Row {idx} ({name}): {exc}")
        db_kind = "subject"

    elif resource_type == "rooms":
        existing_by_name = {r.name.strip().lower(): r.id for r in db.list_rooms()}
        for idx, row in enumerate(items, start=1):
            name = str(row.get("name") or "").strip()
            if not name:
                errors.append(f"Row {idx}: Room name is required.")
                continue
            item_id = str(row.get("id") or "").strip() or existing_by_name.get(name.lower()) or f"r-{uuid.uuid4().hex[:6]}"
            inferred_type = _infer_room_type(name, row.get("type"))
            default_cap = 120 if inferred_type == "Seminar Hall" else 60
            default_bldg = "Innovation Wing" if inferred_type == "Lab" else "Sunstone Tech Tower"
            try:
                cap = int(float(row.get("capacity") or default_cap))
                validated.append(
                    Room(
                        id=item_id,
                        name=name,
                        capacity=max(1, cap),
                        type=inferred_type,  # type: ignore[arg-type]
                        building=str(row.get("building") or default_bldg).strip() or default_bldg,
                        equipment=_parse_tags(row.get("equipment")),
                    )
                )
            except Exception as exc:
                errors.append(f"Row {idx} ({name}): {exc}")
        db_kind = "room"

    elif resource_type == "batches":
        existing_by_name = {b.name.strip().lower(): b.id for b in db.list_batches()}
        for idx, row in enumerate(items, start=1):
            name = str(row.get("name") or "").strip()
            if not name:
                errors.append(f"Row {idx}: Batch name is required.")
                continue
            item_id = str(row.get("id") or "").strip() or existing_by_name.get(name.lower()) or f"b-{uuid.uuid4().hex[:6]}"
            inferred_prog, inferred_sem = _infer_batch_defaults(name)
            try:
                sem = int(float(row.get("semester") or inferred_sem))
                size = int(float(row.get("size") or 60))
                validated.append(
                    Batch(
                        id=item_id,
                        name=name,
                        program=str(row.get("program") or inferred_prog).strip() or inferred_prog,
                        semester=max(1, sem),
                        size=max(1, size),
                    )
                )
            except Exception as exc:
                errors.append(f"Row {idx} ({name}): {exc}")
        db_kind = "batch"

    else:  # slots
        existing_slots = db.list_slots()
        existing_by_label = {s.label.strip().lower(): s.id for s in existing_slots}
        used_ids = {s.id for s in existing_slots}
        max_order = max((s.order for s in existing_slots), default=0)
        next_num = len(existing_slots) + 1
        for idx, row in enumerate(items, start=1):
            label = str(row.get("label") or row.get("name") or "").strip()
            start_t, end_t = _infer_slot_times(label, row.get("start_time"), row.get("end_time"))
            if not label:
                label = f"{start_t} - {end_t}"
            raw_id = str(row.get("id") or "").strip()
            if raw_id:
                item_id = raw_id
            elif label.lower() in existing_by_label:
                item_id = existing_by_label[label.lower()]
            else:
                raw_is_break = row.get("is_break")
                is_brk_hint = (
                    _parse_bool(raw_is_break)
                    if raw_is_break is not None and str(raw_is_break).strip() != ""
                    else any(w in label.lower() for w in ("lunch", "break", "recess"))
                )
                if is_brk_hint and "LUNCH" not in used_ids:
                    item_id = "LUNCH"
                else:
                    while f"S{next_num}" in used_ids:
                        next_num += 1
                    item_id = f"S{next_num}"
                used_ids.add(item_id)

            raw_is_break = row.get("is_break")
            is_break = (
                _parse_bool(raw_is_break)
                if raw_is_break is not None and str(raw_is_break).strip() != ""
                else any(w in label.lower() for w in ("lunch", "break", "recess"))
            )
            try:
                order_val = int(float(row.get("order") or (max_order + idx)))
                validated.append(
                    TimeSlot(
                        id=item_id,
                        label=label,
                        start_time=start_t,
                        end_time=end_t,
                        order=max(1, order_val),
                        is_break=is_break,
                    )
                )
            except Exception as exc:
                errors.append(f"Row {idx} ({label}): {exc}")
        db_kind = "slot"

    if errors:
        raise HTTPException(status_code=422, detail={"reasons": errors})

    db.bulk_upsert_kind(db_kind, validated, replace_existing=replace_existing)
    return BulkImportResponse(
        resource_type=resource_type,
        imported_count=len(validated),
        items=[item.model_dump() for item in validated],
    )


@app.post("/api/resources/bulk-import", response_model=BulkImportResponse)
def bulk_import_resources(req: BulkImportRequest):
    """Validate and bulk-persist Faculty, Rooms, or Batches to PostgreSQL/SQLite."""
    return _validate_and_persist_bulk_items(
        resource_type=req.resource_type,
        items=req.items,
        replace_existing=req.replace_existing,
    )


@app.post("/api/resources/parse-pdf")
async def parse_pdf_resources(
    file: UploadFile = File(...),
    resource_type: Literal["faculty", "rooms", "batches"] = Form(...),
    auto_save: bool = Form(False),
):
    """Extract text from an uploaded PDF and parse rows into preview items (optionally saving directly)."""
    filename = file.filename or "upload.pdf"
    if not filename.lower().endswith(".pdf") and file.content_type not in (
        "application/pdf",
        "application/x-pdf",
    ):
        raise HTTPException(status_code=400, detail="Please upload a valid .pdf file.")

    pdf_bytes = await file.read()
    if not pdf_bytes or not pdf_bytes.lstrip().startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid PDF document.")

    try:
        (
            extracted_text,
            page_count,
            ocr_available,
            ocr_used,
            ocr_error,
        ) = extract_pdf_text_with_fallback(pdf_bytes)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to read PDF: {exc}") from exc

    parsed = parse_pdf_resource_rows(extracted_text, resource_type)
    rows = parsed["rows"]
    valid_items = [r["record"] for r in rows if r["valid"]]

    saved_count = 0
    if auto_save and valid_items:
        saved = _validate_and_persist_bulk_items(
            resource_type=resource_type,
            items=valid_items,
            replace_existing=False,
        )
        saved_count = saved.imported_count

    message = ""
    if ocr_error:
        message = (
            f"PDF has no selectable text layer and OCR failed ({ocr_error}). "
            "You can inspect raw output, switch to Quick Paste, or add rows manually."
        )
    elif not rows:
        message = (
            "No readable rows were parsed from this PDF"
            + (" after automatic OCR." if ocr_used else ".")
            + " Inspect Raw Extracted Text below, switch to Quick Paste, or add rows manually."
        )
    elif ocr_used:
        message = f"Scanned PDF detected — automatic OCR extracted {len(rows)} editable row(s)."

    return {
        "filename": filename,
        "pages": page_count,
        "resource_type": resource_type,
        "ocr_available": ocr_available,
        "ocr_used": ocr_used,
        "ocr_error": ocr_error,
        "message": message,
        "raw_text": extracted_text,
        "extracted_text": extracted_text,
        "rows": rows,
        "detected_mapping": parsed["detected_mapping"],
        "max_columns": parsed["max_columns"],
        "valid_count": len(valid_items),
        "saved_count": saved_count,
    }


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
    return _compute_bootstrap_payload()["analytics"]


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
