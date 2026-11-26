"""SQLite Persistence Layer for the Timetable & Resource Scheduling System."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Optional

from .models import Batch, Faculty, Room, ScheduledClass, SchedulerStats, Subject, TimeSlot

DB_PATH = Path(__file__).resolve().parent.parent / "timetable.db"


class Database:
    """Zero-config SQLite storage backing Faculty, Subjects, Batches, Rooms, Slots, and Schedule."""

    def __init__(self, db_path: Path = DB_PATH) -> None:
        self.db_path = db_path
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS resources (
                    kind TEXT NOT NULL,
                    id TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    PRIMARY KEY (kind, id)
                );
                CREATE TABLE IF NOT EXISTS schedule_entries (
                    id TEXT PRIMARY KEY,
                    payload TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS metadata (
                    key TEXT PRIMARY KEY,
                    payload TEXT NOT NULL
                );
                """
            )

    def _list_kind(self, kind: str, model_cls):
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT payload FROM resources WHERE kind = ? ORDER BY rowid ASC", (kind,)
            ).fetchall()
        return [model_cls.model_validate_json(r["payload"]) for r in rows]

    def _upsert_kind(self, kind: str, item_id: str, model_obj) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO resources (kind, id, payload) VALUES (?, ?, ?)",
                (kind, item_id, model_obj.model_dump_json()),
            )

    def _delete_kind(self, kind: str, item_id: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM resources WHERE kind = ? AND id = ?", (kind, item_id))

    # Faculty
    def list_faculty(self) -> list[Faculty]:
        return self._list_kind("faculty", Faculty)

    def upsert_faculty(self, f: Faculty) -> Faculty:
        self._upsert_kind("faculty", f.id, f)
        return f

    def delete_faculty(self, faculty_id: str) -> None:
        self._delete_kind("faculty", faculty_id)

    # Subjects
    def list_subjects(self) -> list[Subject]:
        return self._list_kind("subject", Subject)

    def upsert_subject(self, s: Subject) -> Subject:
        self._upsert_kind("subject", s.id, s)
        return s

    def delete_subject(self, subject_id: str) -> None:
        self._delete_kind("subject", subject_id)

    # Batches
    def list_batches(self) -> list[Batch]:
        return self._list_kind("batch", Batch)

    def upsert_batch(self, b: Batch) -> Batch:
        self._upsert_kind("batch", b.id, b)
        return b

    def delete_batch(self, batch_id: str) -> None:
        self._delete_kind("batch", batch_id)

    # Rooms
    def list_rooms(self) -> list[Room]:
        return self._list_kind("room", Room)

    def upsert_room(self, r: Room) -> Room:
        self._upsert_kind("room", r.id, r)
        return r

    def delete_room(self, room_id: str) -> None:
        self._delete_kind("room", room_id)

    # TimeSlots
    def list_slots(self) -> list[TimeSlot]:
        return sorted(self._list_kind("slot", TimeSlot), key=lambda s: s.order)

    def upsert_slot(self, s: TimeSlot) -> TimeSlot:
        self._upsert_kind("slot", s.id, s)
        return s

    def delete_slot(self, slot_id: str) -> None:
        self._delete_kind("slot", slot_id)

    # Days config
    def get_days(self) -> list[str]:
        with self._connect() as conn:
            row = conn.execute("SELECT payload FROM metadata WHERE key = 'days'").fetchone()
        if row:
            return json.loads(row["payload"])
        return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

    def set_days(self, days: list[str]) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO metadata (key, payload) VALUES ('days', ?)",
                (json.dumps(days),),
            )

    # Schedule entries
    def list_entries(self) -> list[ScheduledClass]:
        with self._connect() as conn:
            rows = conn.execute("SELECT payload FROM schedule_entries ORDER BY rowid ASC").fetchall()
        return [ScheduledClass.model_validate_json(r["payload"]) for r in rows]

    def replace_entries(self, entries: list[ScheduledClass]) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM schedule_entries")
            conn.executemany(
                "INSERT INTO schedule_entries (id, payload) VALUES (?, ?)",
                [(e.id, e.model_dump_json()) for e in entries],
            )

    def upsert_entry(self, entry: ScheduledClass) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO schedule_entries (id, payload) VALUES (?, ?)",
                (entry.id, entry.model_dump_json()),
            )

    # Last Scheduler Stats
    def get_last_stats(self) -> Optional[SchedulerStats]:
        with self._connect() as conn:
            row = conn.execute("SELECT payload FROM metadata WHERE key = 'last_stats'").fetchone()
        return SchedulerStats.model_validate_json(row["payload"]) if row else None

    def set_last_stats(self, stats: SchedulerStats) -> None:
        with self._connect() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO metadata (key, payload) VALUES ('last_stats', ?)",
                (stats.model_dump_json(),),
            )

    def clear_all_and_seed(self, preset: dict) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM resources")
            conn.execute("DELETE FROM schedule_entries")
            conn.execute("DELETE FROM metadata")
            conn.execute(
                "INSERT INTO metadata (key, payload) VALUES ('days', ?)",
                (json.dumps(preset["days"]),),
            )
            for kind, items in [
                ("slot", preset["slots"]),
                ("batch", preset["batches"]),
                ("room", preset["rooms"]),
                ("faculty", preset["faculty"]),
                ("subject", preset["subjects"]),
            ]:
                conn.executemany(
                    "INSERT INTO resources (kind, id, payload) VALUES (?, ?, ?)",
                    [(kind, item.id, item.model_dump_json()) for item in items],
                )
