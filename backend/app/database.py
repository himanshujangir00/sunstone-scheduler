"""
PostgreSQL (Neon/Render) & SQLite Persistence Layer via SQLAlchemy.

Uses the `DATABASE_URL` environment variable when provided (normalizing
`postgres://` -> `postgresql://` and enforcing `sslmode=require` for remote
PostgreSQL hosts such as Neon), and falls back cleanly to local SQLite
(`timetable.db`) when `DATABASE_URL` is unset.
"""

from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Optional
from urllib.parse import parse_qsl, urlsplit

from sqlalchemy import (
    BigInteger,
    Column,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    delete,
    inspect,
    select,
    text,
)
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.engine import Engine

from .models import Batch, Faculty, Room, ScheduledClass, SchedulerStats, Subject, TimeSlot

DB_PATH = Path(__file__).resolve().parent.parent / "timetable.db"

_metadata = MetaData()

resources_table = Table(
    "resources",
    _metadata,
    Column("kind", String(32), primary_key=True),
    Column("id", String(128), primary_key=True),
    Column("payload", Text, nullable=False),
    Column("seq", BigInteger, nullable=False, default=0),
)

schedule_entries_table = Table(
    "schedule_entries",
    _metadata,
    Column("id", String(128), primary_key=True),
    Column("payload", Text, nullable=False),
    Column("seq", BigInteger, nullable=False, default=0),
)

app_metadata_table = Table(
    "metadata",
    _metadata,
    Column("key", String(128), primary_key=True),
    Column("payload", Text, nullable=False),
)


def normalize_database_url(
    raw_url: Optional[str], fallback_db_path: Path = DB_PATH
) -> tuple[str, dict, str]:
    """
    Normalize a database connection URL and build SQLAlchemy connect_args.

    Returns `(sqlalchemy_url, connect_args, backend_name)`:
    - Empty/None -> local SQLite at `fallback_db_path`
    - `postgres://...` / `postgresql://...` -> normalized to `postgresql+psycopg://...`
      (uses `psycopg` v3 driver, compatible with Python 3.14 on Render)
    - Remote PostgreSQL hosts (e.g. Neon) without an explicit `sslmode` query
      parameter automatically receive `sslmode="require"` in `connect_args`.
    """
    cleaned = (raw_url or "").strip()
    if not cleaned:
        sqlite_url = f"sqlite:///{fallback_db_path.resolve().as_posix()}"
        return sqlite_url, {"check_same_thread": False}, "sqlite"

    if cleaned.startswith("sqlite"):
        return cleaned, {"check_same_thread": False}, "sqlite"

    if cleaned.startswith("postgres://"):
        cleaned = "postgresql+psycopg://" + cleaned[len("postgres://") :]
    elif cleaned.startswith("postgresql://"):
        cleaned = "postgresql+psycopg://" + cleaned[len("postgresql://") :]
    elif cleaned.startswith("postgresql+psycopg2://"):
        cleaned = "postgresql+psycopg://" + cleaned[len("postgresql+psycopg2://") :]

    parsed = urlsplit(cleaned)
    query_params = dict(parse_qsl(parsed.query, keep_blank_values=True))
    host = (parsed.hostname or "").lower()
    connect_args: dict = {}

    is_local_host = host in ("", "localhost", "127.0.0.1", "::1")
    if not is_local_host and "sslmode" not in query_params:
        connect_args["sslmode"] = "require"

    return cleaned, connect_args, "postgresql"


class Database:
    """PostgreSQL + SQLite persistence backing Faculty, Subjects, Batches, Rooms, Slots, and Schedule."""

    def __init__(
        self,
        db_path: Path = DB_PATH,
        database_url: Optional[str] = None,
    ) -> None:
        self.db_path = db_path
        if database_url is not None:
            effective_raw_url: Optional[str] = database_url
        elif db_path != DB_PATH:
            effective_raw_url = None
        else:
            effective_raw_url = os.getenv("DATABASE_URL")

        self.url, connect_args, self.backend = normalize_database_url(
            effective_raw_url, fallback_db_path=self.db_path
        )

        engine_kwargs: dict = {
            "connect_args": connect_args,
            "pool_pre_ping": True,
        }
        if self.backend == "postgresql":
            # Keep Neon/Render pooled connections healthy across serverless idle sleeps
            engine_kwargs.update(
                {
                    "pool_recycle": 300,
                    "pool_size": 5,
                    "max_overflow": 10,
                }
            )

        self.engine: Engine = create_engine(self.url, **engine_kwargs)
        self._seq_lock = threading.Lock()
        self._last_seq = 0
        self._init_schema()

    def _next_seq(self) -> int:
        with self._seq_lock:
            now = time.time_ns() // 1000
            self._last_seq = max(self._last_seq + 1, now)
            return self._last_seq

    def _dialect_insert(self, table: Table):
        if self.backend == "postgresql":
            return pg_insert(table)
        return sqlite_insert(table)

    def _init_schema(self) -> None:
        _metadata.create_all(self.engine)
        # Migrate legacy local SQLite tables created without `seq` column if needed
        inspector = inspect(self.engine)
        with self.engine.begin() as conn:
            for tbl_name in ("resources", "schedule_entries"):
                cols = {c["name"] for c in inspector.get_columns(tbl_name)}
                if "seq" not in cols:
                    conn.execute(
                        text(f"ALTER TABLE {tbl_name} ADD COLUMN seq BIGINT NOT NULL DEFAULT 0")
                    )

    def _list_kind(self, kind: str, model_cls):
        stmt = (
            select(resources_table.c.payload)
            .where(resources_table.c.kind == kind)
            .order_by(resources_table.c.seq.asc(), resources_table.c.id.asc())
        )
        with self.engine.connect() as conn:
            rows = conn.execute(stmt).fetchall()
        return [model_cls.model_validate_json(r[0]) for r in rows]

    def _upsert_kind(self, kind: str, item_id: str, model_obj) -> None:
        payload = model_obj.model_dump_json()
        ins = self._dialect_insert(resources_table).values(
            kind=kind, id=item_id, payload=payload, seq=self._next_seq()
        )
        stmt = ins.on_conflict_do_update(
            index_elements=["kind", "id"],
            set_={"payload": ins.excluded.payload},
        )
        with self.engine.begin() as conn:
            conn.execute(stmt)

    def bulk_upsert_kind(
        self, kind: str, items: list, replace_existing: bool = False
    ) -> list:
        """Atomically persist a batch of resources in one SQLAlchemy transaction."""
        base_seq = self._next_seq()
        with self.engine.begin() as conn:
            if replace_existing:
                conn.execute(delete(resources_table).where(resources_table.c.kind == kind))
            for idx, model_obj in enumerate(items):
                ins = self._dialect_insert(resources_table).values(
                    kind=kind,
                    id=model_obj.id,
                    payload=model_obj.model_dump_json(),
                    seq=base_seq + idx,
                )
                stmt = ins.on_conflict_do_update(
                    index_elements=["kind", "id"],
                    set_={"payload": ins.excluded.payload},
                )
                conn.execute(stmt)
        return items

    def _delete_kind(self, kind: str, item_id: str) -> None:
        stmt = delete(resources_table).where(
            resources_table.c.kind == kind,
            resources_table.c.id == item_id,
        )
        with self.engine.begin() as conn:
            conn.execute(stmt)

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

    # Metadata helpers
    def _get_metadata(self, key: str) -> Optional[str]:
        stmt = select(app_metadata_table.c.payload).where(app_metadata_table.c.key == key)
        with self.engine.connect() as conn:
            row = conn.execute(stmt).fetchone()
        return row[0] if row else None

    def _set_metadata(self, key: str, payload: str) -> None:
        ins = self._dialect_insert(app_metadata_table).values(key=key, payload=payload)
        stmt = ins.on_conflict_do_update(
            index_elements=["key"],
            set_={"payload": ins.excluded.payload},
        )
        with self.engine.begin() as conn:
            conn.execute(stmt)

    # Days config
    def get_days(self) -> list[str]:
        raw = self._get_metadata("days")
        if raw:
            return json.loads(raw)
        return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

    def set_days(self, days: list[str]) -> None:
        self._set_metadata("days", json.dumps(days))

    # Schedule entries
    def list_entries(self) -> list[ScheduledClass]:
        stmt = select(schedule_entries_table.c.payload).order_by(
            schedule_entries_table.c.seq.asc(),
            schedule_entries_table.c.id.asc(),
        )
        with self.engine.connect() as conn:
            rows = conn.execute(stmt).fetchall()
        return [ScheduledClass.model_validate_json(r[0]) for r in rows]

    def replace_entries(self, entries: list[ScheduledClass]) -> None:
        base_seq = self._next_seq()
        rows = [
            {"id": e.id, "payload": e.model_dump_json(), "seq": base_seq + idx}
            for idx, e in enumerate(entries)
        ]
        with self.engine.begin() as conn:
            conn.execute(delete(schedule_entries_table))
            if rows:
                conn.execute(schedule_entries_table.insert(), rows)

    def upsert_entry(self, entry: ScheduledClass) -> None:
        ins = self._dialect_insert(schedule_entries_table).values(
            id=entry.id, payload=entry.model_dump_json(), seq=self._next_seq()
        )
        stmt = ins.on_conflict_do_update(
            index_elements=["id"],
            set_={"payload": ins.excluded.payload},
        )
        with self.engine.begin() as conn:
            conn.execute(stmt)

    # Last Scheduler Stats
    def get_last_stats(self) -> Optional[SchedulerStats]:
        raw = self._get_metadata("last_stats")
        return SchedulerStats.model_validate_json(raw) if raw else None

    def set_last_stats(self, stats: SchedulerStats) -> None:
        self._set_metadata("last_stats", stats.model_dump_json())

    def clear_all_and_seed(self, preset: dict) -> None:
        base_seq = self._next_seq()
        resource_rows = []
        offset = 0
        for kind, items in [
            ("slot", preset["slots"]),
            ("batch", preset["batches"]),
            ("room", preset["rooms"]),
            ("faculty", preset["faculty"]),
            ("subject", preset["subjects"]),
        ]:
            for item in items:
                resource_rows.append(
                    {
                        "kind": kind,
                        "id": item.id,
                        "payload": item.model_dump_json(),
                        "seq": base_seq + offset,
                    }
                )
                offset += 1

        with self.engine.begin() as conn:
            conn.execute(delete(resources_table))
            conn.execute(delete(schedule_entries_table))
            conn.execute(delete(app_metadata_table))
            conn.execute(
                app_metadata_table.insert(),
                {"key": "days", "payload": json.dumps(preset["days"])},
            )
            if resource_rows:
                conn.execute(resources_table.insert(), resource_rows)
