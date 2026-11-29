"""Comprehensive unit & integration tests for the DSA SchedulerEngine and FastAPI API."""

from fastapi.testclient import TestClient

from app.database import Database, normalize_database_url
from app.engine.conflict_graph import ConflictGraph, SessionNode
from app.engine.priority_queue import SchedulingPriorityQueue
from app.engine.scheduler import SchedulerEngine
from app.main import app
from app.models import Batch, Faculty, Room, Subject, TimeSlot
from app.presets import get_sunstone_preset


def test_priority_queue_min_and_max_heap():
    max_pq = SchedulingPriorityQueue[str](mode="max", key_fn=lambda x: len(x))
    max_pq.heapify(["a", "abcd", "ab", "abcdef"])
    assert max_pq.pop() == "abcdef"
    assert max_pq.pop() == "abcd"
    max_pq.push("abcde")
    assert max_pq.pop() == "abcde"
    assert max_pq.pop() == "ab"
    assert max_pq.pop() == "a"

    min_pq = SchedulingPriorityQueue[int](mode="min", key_fn=lambda x: float(x))
    for val in [42, 7, 19, 3, 25]:
        min_pq.push(val)
    ordered = []
    while min_pq:
        ordered.append(min_pq.pop())
    assert ordered == [3, 7, 19, 25, 42]


def test_sunstone_preset_zero_conflicts_and_hard_constraints():
    preset = get_sunstone_preset()
    engine = SchedulerEngine(
        faculty=preset["faculty"],
        subjects=preset["subjects"],
        batches=preset["batches"],
        rooms=preset["rooms"],
        slots=preset["slots"],
        days=preset["days"],
    )
    entries, unscheduled, stats = engine.generate()

    assert len(unscheduled) == 0, f"Unexpected unscheduled sessions: {unscheduled}"
    assert stats.scheduled_count == stats.total_sessions
    assert stats.conflict_score == 0
    assert stats.constraints_satisfied.hard_constraints_satisfied == 7

    room_map = {r.id: r for r in preset["rooms"]}
    subj_map = {s.id: s for s in preset["subjects"]}
    fac_map = {f.id: f for f in preset["faculty"]}
    slot_map = {s.id: s for s in preset["slots"]}

    for entry in entries:
        subj = subj_map[entry.subject_id]
        room = room_map[entry.room_id]
        fac = fac_map[entry.faculty_id]
        if subj.is_lab:
            assert room.type == "Lab"
            assert entry.duration_slots == 2
            assert entry.end_slot_id is not None
            s1 = slot_map[entry.slot_id]
            s2 = slot_map[entry.end_slot_id]
            assert not s1.is_break and not s2.is_break
            assert s2.order == s1.order + 1
        if fac.availability:
            assert f"{entry.day}:{entry.slot_id}" in fac.availability


def test_conflict_graph_dsatur_and_edges():
    graph = ConflictGraph()
    n1 = SessionNode(
        session_id="s1", batch_id="b1", batch_name="B1", subject_id="sub1",
        subject_code="C1", subject_name="DSA", faculty_id="f1", faculty_name="Prof A",
        credits=4, duration_slots=1, is_lab=False, batch_size=50, occurrence_index=1, priority_score=20.0,
    )
    n2 = SessionNode(
        session_id="s2", batch_id="b1", batch_name="B1", subject_id="sub2",
        subject_code="C2", subject_name="Graph", faculty_id="f2", faculty_name="Prof B",
        credits=3, duration_slots=1, is_lab=False, batch_size=50, occurrence_index=1, priority_score=15.0,
    )
    n3 = SessionNode(
        session_id="s3", batch_id="b2", batch_name="B2", subject_id="sub3",
        subject_code="C3", subject_name="Cloud", faculty_id="f1", faculty_name="Prof A",
        credits=3, duration_slots=1, is_lab=False, batch_size=50, occurrence_index=1, priority_score=15.0,
    )
    for n in (n1, n2, n3):
        graph.add_node(n)
    graph.build_edges({"s1": {"r1"}, "s2": {"r1", "r2"}, "s3": {"r2"}})
    assert graph.static_degree("s1") == 2
    assert graph.edge_count == 2
    assigned = {"s1": ("Mon", ("S1",))}
    assert graph.saturation_degree("s2", assigned) == 1
    assert graph.saturation_degree("s3", assigned) == 1


def test_backtracking_tight_two_batch_puzzle():
    days = ["Mon"]
    slots = [
        TimeSlot(id="S1", label="09-10", start_time="09:00", end_time="10:00", order=1),
        TimeSlot(id="S2", label="10-11", start_time="10:00", end_time="11:00", order=2),
        TimeSlot(id="S3", label="11-12", start_time="11:00", end_time="12:00", order=3),
    ]
    rooms = [
        Room(id="r1", name="LH-1", capacity=60, type="Lecture Hall"),
        Room(id="r-lab", name="Lab-1", capacity=60, type="Lab"),
    ]
    batches = [
        Batch(id="b1", name="Batch 1", size=50),
        Batch(id="b2", name="Batch 2", size=50),
    ]
    faculty = [
        Faculty(id="f1", name="Prof One", availability=["Mon:S1", "Mon:S2", "Mon:S3"]),
        Faculty(id="f2", name="Prof Two", availability=["Mon:S1", "Mon:S2"]),
    ]
    subjects = [
        Subject(id="s1", code="C1", name="Lab Course", credits=2, hours_per_week=2, is_lab=True, batch_ids=["b1"], faculty_id="f1"),
        Subject(id="s2", code="C2", name="B2 Theory", credits=1, hours_per_week=1, is_lab=False, batch_ids=["b2"], faculty_id="f2"),
        Subject(id="s3", code="C3", name="B1 Theory", credits=1, hours_per_week=1, is_lab=False, batch_ids=["b1"], faculty_id="f2"),
    ]
    engine = SchedulerEngine(faculty=faculty, subjects=subjects, batches=batches, rooms=rooms, slots=slots, days=days)
    entries, unscheduled, stats = engine.generate(use_backtracking=True)
    assert len(unscheduled) == 0
    assert stats.conflict_score == 0
    assert len(entries) == 3


def test_dnd_validate_move_and_substitution():
    preset = get_sunstone_preset()
    engine = SchedulerEngine(
        faculty=preset["faculty"],
        subjects=preset["subjects"],
        batches=preset["batches"],
        rooms=preset["rooms"],
        slots=preset["slots"],
        days=preset["days"],
    )
    entries, _, _ = engine.generate()
    sample = entries[0]

    # Pick another entry on a different slot with the SAME faculty or batch to trigger a conflict
    conflict_target = next(
        (
            e
            for e in entries[1:]
            if (e.faculty_id == sample.faculty_id or e.batch_id == sample.batch_id)
            and e.day != sample.day
        ),
        None,
    )
    assert conflict_target is not None
    is_valid, reasons, slot_map = engine.validate_move(
        entries=entries,
        entry_id=sample.id,
        target_day=conflict_target.day,
        target_slot_id=conflict_target.slot_id,
    )
    assert is_valid is False
    assert any("Conflict:" in r for r in reasons)
    assert len(slot_map) > 0

    # Emergency Leave / Smart Substitution
    subs = engine.suggest_substitutes(
        entries=entries,
        faculty_id=sample.faculty_id,
        day=sample.day,
        slot_id=sample.slot_id,
    )
    assert len(subs) == 1
    assert len(subs[0].candidates) >= 1
    # Verify candidates are sorted descending by Priority Queue score
    scores = [c.score for c in subs[0].candidates]
    assert scores == sorted(scores, reverse=True)


def test_fastapi_endpoints_end_to_end():
    client = TestClient(app)
    res_seed = client.post("/api/preset/sunstone?auto_generate=true")
    assert res_seed.status_code == 200
    data = res_seed.json()
    assert data["seeded"] is True
    assert data["stats"]["conflict_score"] == 0
    assert len(data["entries"]) > 20

    res_root_health = client.get("/health")
    assert res_root_health.status_code == 200
    assert res_root_health.json()["status"] == "ok"

    res_health = client.get("/api/health")
    assert res_health.status_code == 200
    assert res_health.json()["status"] == "ok"

    res_resources = client.get("/api/resources")
    assert res_resources.status_code == 200
    resources_payload = res_resources.json()
    assert len(resources_payload["batches"]) == 4
    assert len(resources_payload["faculty"]) >= 1

    res_faculty = client.get("/api/faculty")
    assert res_faculty.status_code == 200
    assert len(res_faculty.json()) == len(resources_payload["faculty"])

    res_boot = client.get("/api/bootstrap")
    assert res_boot.status_code == 200
    boot = res_boot.json()
    assert len(boot["state"]["entries"]) == len(data["entries"])
    assert boot["analytics"]["kpis"]["conflict_score"] == 0
    assert boot["analytics"]["kpis"]["total_batches"] == 4

    res_analytics = client.get("/api/analytics")
    assert res_analytics.status_code == 200
    akpis = res_analytics.json()["kpis"]
    assert akpis["conflict_score"] == 0
    assert akpis["total_batches"] == 4
    assert akpis["active_faculty"] == 8

    res_ics = client.get("/api/export/ics")
    assert res_ics.status_code == 200
    assert "BEGIN:VCALENDAR" in res_ics.text
    assert "BEGIN:VEVENT" in res_ics.text


def test_database_url_normalization_and_sqlite_persistence(tmp_path):
    # 1. Empty DATABASE_URL falls back to SQLite
    url, args, backend = normalize_database_url(None, fallback_db_path=tmp_path / "local.db")
    assert url.startswith("sqlite:///")
    assert args == {"check_same_thread": False}
    assert backend == "sqlite"

    # 2. postgres:// is normalized to postgresql+psycopg:// and Neon remote host gets sslmode=require
    pg_url, pg_args, pg_backend = normalize_database_url(
        "postgres://user:pass@ep-cool-rain-123.us-east-2.aws.neon.tech/neondb"
    )
    assert pg_url.startswith("postgresql+psycopg://")
    assert pg_args.get("sslmode") == "require"
    assert pg_backend == "postgresql"

    # 3. Existing sslmode in Neon URL is preserved without overriding
    neon_url, neon_args, neon_backend = normalize_database_url(
        "postgresql://user:pass@ep-cool-rain-123.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    )
    assert neon_url.startswith("postgresql+psycopg://")
    assert "sslmode=require" in neon_url
    assert "sslmode" not in neon_args
    assert neon_backend == "postgresql"

    # 4. SQLAlchemy PostgreSQL dialect & URL parse cleanly for psycopg v3 driver
    from sqlalchemy.engine import make_url

    parsed_sa_url = make_url(pg_url)
    assert parsed_sa_url.drivername == "postgresql+psycopg"
    assert parsed_sa_url.get_dialect().name == "postgresql"
    assert parsed_sa_url.get_dialect().driver == "psycopg"

    # 5. Full CRUD persistence in SQLite fallback
    local_db = Database(db_path=tmp_path / "test_timetable.db")
    assert local_db.backend == "sqlite"
    local_db.clear_all_and_seed(get_sunstone_preset())
    assert len(local_db.list_batches()) == 4
    assert len(local_db.list_faculty()) == 8
    assert len(local_db.list_rooms()) == 6
    local_db.upsert_batch(Batch(id="b-test", name="MCA Sem-1", program="MCA", semester=1, size=40))
    assert any(b.id == "b-test" for b in local_db.list_batches())
    local_db.delete_batch("b-test")
    assert all(b.id != "b-test" for b in local_db.list_batches())


def test_bulk_import_resources_endpoint():
    client = TestClient(app)
    client.post("/api/preset/sunstone?auto_generate=false")

    # Bulk import 2 faculty
    res_fac = client.post(
        "/api/resources/bulk-import",
        json={
            "resource_type": "faculty",
            "items": [
                {
                    "name": "Dr. Kavita Iyer",
                    "email": "kavita@sunstone.edu.in",
                    "department": "Computer Science",
                    "is_visiting": "false",
                    "max_hours_per_week": "16",
                    "expertise_tags": "Algorithms; Python",
                }
            ],
        },
    )
    assert res_fac.status_code == 200
    assert res_fac.json()["imported_count"] == 1

    # Bulk import 1 room & 1 batch
    res_room = client.post(
        "/api/resources/bulk-import",
        json={
            "resource_type": "rooms",
            "items": [
                {
                    "name": "Cyber Lab",
                    "type": "lab",
                    "capacity": "60",
                    "building": "Innovation Wing",
                    "equipment": "60x Linux; Cisco",
                }
            ],
        },
    )
    assert res_room.status_code == 200
    assert res_room.json()["items"][0]["type"] == "Lab"

    res_batch = client.post(
        "/api/resources/bulk-import",
        json={
            "resource_type": "batches",
            "items": [
                {"name": "MCA Sem-1", "program": "MCA", "semester": "1", "size": "50"}
            ],
        },
    )
    assert res_batch.status_code == 200
    assert res_batch.json()["imported_count"] == 1

    # Restore clean preset after test
    client.post("/api/preset/sunstone?auto_generate=true")


def _build_minimal_pdf(lines: list[str]) -> bytes:
    """Create a valid single-page PDF containing text lines for pypdf extraction tests."""
    text_ops = ["BT", "/F1 10 Tf", "36 740 Td", "14 TL"]
    for idx, line in enumerate(lines):
        escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        if idx == 0:
            text_ops.append(f"({escaped}) Tj")
        else:
            text_ops.append(f"T* ({escaped}) Tj")
    text_ops.append("ET")
    stream_bytes = "\n".join(text_ops).encode("latin-1")

    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream_bytes)} >> stream\n".encode("latin-1")
        + stream_bytes
        + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objs:
        offsets.append(len(pdf))
        pdf.extend(obj)
    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    pdf.extend(
        f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1")
    )
    return bytes(pdf)


def test_pdf_upload_parse_and_import():
    client = TestClient(app)
    client.post("/api/preset/sunstone?auto_generate=false")

    pdf_bytes = _build_minimal_pdf(
        [
            "name  type  capacity  building  equipment",
            "LH-401  Lecture Hall  75  Tech Tower  Smart Board",
            "Robotics Lab  Lab  50  Innovation Wing  ROS Bots",
        ]
    )

    res = client.post(
        "/api/resources/parse-pdf",
        data={"resource_type": "rooms", "auto_save": "false"},
        files={"file": ("rooms.pdf", pdf_bytes, "application/pdf")},
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["pages"] == 1
    assert payload["valid_count"] == 2
    assert payload["rows"][0]["record"]["name"] == "LH-401"
    assert payload["rows"][1]["record"]["type"] == "Lab"
    assert len(payload["rows"][0]["raw_cells"]) == 5
    assert payload["max_columns"] == 5

    # Also test unstructured PDF lines (no strict tabular header)
    unstructured_pdf = _build_minimal_pdf(
        [
            "1. Dr. Neha Kulkarni (neha@sunstone.edu.in)",
            "- Prof. Arjun Nair - Management - Visiting",
        ]
    )
    res_unstructured = client.post(
        "/api/resources/parse-pdf",
        data={"resource_type": "faculty", "auto_save": "false"},
        files={"file": ("roster.pdf", unstructured_pdf, "application/pdf")},
    )
    assert res_unstructured.status_code == 200
    u_payload = res_unstructured.json()
    assert u_payload["valid_count"] == 2
    assert u_payload["rows"][0]["record"]["email"] == "neha@sunstone.edu.in"
    assert u_payload["rows"][0]["record"]["name"] == "Dr. Neha Kulkarni"

    # Save parsed preview rows via bulk-import
    save_res = client.post(
        "/api/resources/bulk-import",
        json={
            "resource_type": "rooms",
            "items": [r["record"] for r in payload["rows"] if r["valid"]],
        },
    )
    assert save_res.status_code == 200
    assert save_res.json()["imported_count"] == 2

    # Restore clean preset after test
    client.post("/api/preset/sunstone?auto_generate=true")


def test_scanned_image_pdf_ocr_fallback():
    import io
    from PIL import Image, ImageDraw, ImageFont

    client = TestClient(app)

    # 1. Blank image-only PDF (no selectable text layer, no readable OCR text)
    blank_buf = io.BytesIO()
    Image.new("RGB", (600, 200), color="white").save(blank_buf, format="PDF")
    res_blank = client.post(
        "/api/resources/parse-pdf",
        data={"resource_type": "rooms", "auto_save": "false"},
        files={"file": ("blank.pdf", blank_buf.getvalue(), "application/pdf")},
    )
    assert res_blank.status_code == 200
    blank_data = res_blank.json()
    assert blank_data["ocr_used"] is True
    assert blank_data["rows"] == []
    assert "raw_text" in blank_data
    assert blank_data["message"]

    # 2. Scanned image-only PDF containing rendered text (tests pypdfium2 + rapidocr)
    img = Image.new("RGB", (900, 260), color="white")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("arial.ttf", 28)
    except Exception:
        font = ImageFont.load_default()
    draw.text((40, 50), "LH-501   Lecture Hall   70", fill="black", font=font)
    draw.text((40, 120), "AI Robotics Lab   Lab   60", fill="black", font=font)

    scanned_buf = io.BytesIO()
    img.save(scanned_buf, format="PDF")
    res_ocr = client.post(
        "/api/resources/parse-pdf",
        data={"resource_type": "rooms", "auto_save": "false"},
        files={"file": ("scanned_rooms.pdf", scanned_buf.getvalue(), "application/pdf")},
    )
    assert res_ocr.status_code == 200
    ocr_data = res_ocr.json()
    assert ocr_data["ocr_available"] is True
    assert ocr_data["ocr_used"] is True
    assert ocr_data["ocr_error"] is None
    assert len(ocr_data["rows"]) >= 1
    assert ocr_data["valid_count"] >= 1
    assert ocr_data["max_columns"] >= 1
    assert len(ocr_data["detected_mapping"]) == ocr_data["max_columns"]
    assert "LH-501" in ocr_data["raw_text"] or "Robotics" in ocr_data["raw_text"]


def test_scanned_pdf_when_optional_ocr_missing(monkeypatch):
    import io
    from PIL import Image
    import app.pdf_parser as pdf_parser

    def _missing_ocr(_pdf_bytes, scale=3.0):
        raise pdf_parser.OcrUnavailableError(
            "Optional OCR engine (rapidocr-onnxruntime) is unavailable on this Python runtime."
        )

    monkeypatch.setattr(pdf_parser, "ocr_pdf_bytes", _missing_ocr)

    buf = io.BytesIO()
    Image.new("RGB", (400, 120), color="white").save(buf, format="PDF")
    client = TestClient(app)
    res = client.post(
        "/api/resources/parse-pdf",
        data={"resource_type": "faculty", "auto_save": "false"},
        files={"file": ("scan.pdf", buf.getvalue(), "application/pdf")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["ocr_available"] is False
    assert data["ocr_used"] is True
    assert data["ocr_error"] and "unavailable" in data["ocr_error"].lower()
    assert data["rows"] == []
    assert "raw_text" in data
    assert "unavailable" in data["message"].lower()


def test_non_empty_pdf_text_never_drops_to_zero_rows():
    from app.pdf_parser import parse_pdf_resource_rows

    # Even if lines contain header/alias words or single-line items, non-empty text yields rows
    res1 = parse_pdf_resource_rows("Name  Department  Email", "faculty")
    assert len(res1["rows"]) == 1
    assert res1["rows"][0]["record"]["name"] == "Name"

    res2 = parse_pdf_resource_rows(
        "Name  Room  Capacity\nLH-101  Room  60\nApple Mac Lab  Lab  60",
        "rooms",
    )
    assert len(res2["rows"]) == 2
    assert res2["rows"][0]["record"]["name"] == "LH-101"
    assert res2["rows"][1]["record"]["name"] == "Apple Mac Lab"


def test_independent_quick_paste_bulk_import_all_tabs():
    client = TestClient(app)
    client.post("/api/preset/sunstone?auto_generate=false")

    # 1. Faculty: names only
    res_fac = client.post(
        "/api/resources/bulk-import",
        json={
            "resource_type": "faculty",
            "items": [{"name": "Mr. Rajat"}, {"name": "Ms. Juhi"}, {"name": "Mr. Kratagya"}],
        },
    )
    assert res_fac.status_code == 200
    fac_items = res_fac.json()["items"]
    assert len(fac_items) == 3
    assert fac_items[0]["email"] == "mr.rajat@sunstone.edu.in"
    assert fac_items[0]["max_hours_per_week"] == 18

    # 2. Subjects: names only (auto-detects Lab vs Theory)
    res_subj = client.post(
        "/api/resources/bulk-import",
        json={
            "resource_type": "subjects",
            "items": [
                {"name": "DSA"},
                {"name": "DMS"},
                {"name": "LLM"},
                {"name": "CSA"},
                {"name": "GFCA"},
                {"name": "DS Lab"},
            ],
        },
    )
    assert res_subj.status_code == 200
    subj_items = res_subj.json()["items"]
    assert len(subj_items) == 6
    ds_lab = next(s for s in subj_items if s["name"] == "DS Lab")
    dsa = next(s for s in subj_items if s["name"] == "DSA")
    assert ds_lab["is_lab"] is True and ds_lab["hours_per_week"] == 2
    assert dsa["is_lab"] is False and dsa["hours_per_week"] == 3

    # 3. Batches & Rooms: names only
    res_batch = client.post(
        "/api/resources/bulk-import",
        json={
            "resource_type": "batches",
            "items": [{"name": "B.Tech CSE Sem-5"}, {"name": "MCA Sem-2"}],
        },
    )
    assert res_batch.status_code == 200
    assert res_batch.json()["items"][0]["semester"] == 5
    assert res_batch.json()["items"][1]["program"] == "MCA"

    res_room = client.post(
        "/api/resources/bulk-import",
        json={
            "resource_type": "rooms",
            "items": [{"name": "LH-301"}, {"name": "Robotics Lab"}],
        },
    )
    assert res_room.status_code == 200
    assert res_room.json()["items"][0]["type"] == "Lecture Hall"
    assert res_room.json()["items"][1]["type"] == "Lab"

    # 4. Time Slots: bulk paste & inline update
    res_slots = client.post(
        "/api/resources/bulk-import",
        json={
            "resource_type": "slots",
            "items": [
                {"label": "08:00 - 09:00"},
                {"label": "05:00 - 06:00 (Evening Break)"},
            ],
        },
    )
    assert res_slots.status_code == 200
    slot_items = res_slots.json()["items"]
    assert len(slot_items) == 2
    assert slot_items[0]["start_time"] == "08:00" and slot_items[0]["end_time"] == "09:00"
    assert slot_items[0]["is_break"] is False
    assert slot_items[1]["is_break"] is True

    # Edit existing slot S1 via POST /api/slots
    res_slot_edit = client.post(
        "/api/slots",
        json={
            "id": "S1",
            "label": "09:15 - 10:15",
            "start_time": "09:15",
            "end_time": "10:15",
            "order": 1,
            "is_break": False,
        },
    )
    assert res_slot_edit.status_code == 200
    assert res_slot_edit.json()["label"] == "09:15 - 10:15"

    # Restore clean preset
    client.post("/api/preset/sunstone?auto_generate=true")


def test_sunstone_kl_section_preset_and_schedule():
    client = TestClient(app)
    res_kl = client.post("/api/preset/sunstone-kl?auto_generate=true")
    assert res_kl.status_code == 200
    payload = res_kl.json()
    assert payload["seeded"] is True
    assert payload["preset"] == "sunstone-kl"
    assert payload["stats"]["conflict_score"] == 0
    assert payload["stats"]["scheduled_count"] == payload["stats"]["total_sessions"]
    assert len(payload["unscheduled"]) == 0

    res_state = client.get("/api/state")
    assert res_state.status_code == 200
    state = res_state.json()
    room_names = {r["name"] for r in state["rooms"]}
    assert {"105", "106", "505", "506", "509", "511", "512"}.issubset(room_names)

    slot_labels = [s["label"] for s in sorted(state["slots"], key=lambda x: x["order"])]
    assert slot_labels[0] == "08:00 - 08:50"
    assert slot_labels[-1] == "02:40 - 03:30"

    batch_names = {b["name"] for b in state["batches"]}
    assert "B.Tech III Sem - Section K" in batch_names
    assert "B.Tech III Sem - Section L" in batch_names

    # Restore default preset afterward so local DB stays clean
    client.post("/api/preset/sunstone?auto_generate=true")
