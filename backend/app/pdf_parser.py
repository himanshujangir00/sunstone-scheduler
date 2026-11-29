"""PDF text extraction and tabular row parser for Bulk Resource Import."""

from __future__ import annotations

import csv
import io
import re
from typing import Literal

from pypdf import PdfReader

RESOURCE_HEADERS: dict[str, list[str]] = {
    "faculty": [
        "name",
        "email",
        "department",
        "designation",
        "is_visiting",
        "max_hours_per_week",
        "expertise_tags",
    ],
    "rooms": ["name", "type", "capacity", "building", "equipment"],
    "batches": ["name", "program", "semester", "size"],
}

HEADER_ALIASES: dict[str, dict[str, str]] = {
    "faculty": {
        "name": "name",
        "faculty_name": "name",
        "full_name": "name",
        "professor": "name",
        "faculty": "name",
        "email": "email",
        "mail": "email",
        "email_id": "email",
        "department": "department",
        "dept": "department",
        "designation": "designation",
        "role": "designation",
        "title": "designation",
        "is_visiting": "is_visiting",
        "visiting": "is_visiting",
        "max_hours_per_week": "max_hours_per_week",
        "max_hours": "max_hours_per_week",
        "hours": "max_hours_per_week",
        "weekly_hours": "max_hours_per_week",
        "expertise_tags": "expertise_tags",
        "expertise": "expertise_tags",
        "tags": "expertise_tags",
        "skills": "expertise_tags",
        "subjects": "expertise_tags",
    },
    "rooms": {
        "name": "name",
        "room_name": "name",
        "room": "name",
        "hall": "name",
        "type": "type",
        "room_type": "type",
        "category": "type",
        "capacity": "capacity",
        "seats": "capacity",
        "cap": "capacity",
        "building": "building",
        "block": "building",
        "wing": "building",
        "location": "building",
        "equipment": "equipment",
        "facilities": "equipment",
    },
    "batches": {
        "name": "name",
        "batch_name": "name",
        "batch": "name",
        "cohort": "name",
        "program": "program",
        "course": "program",
        "degree": "program",
        "semester": "semester",
        "sem": "semester",
        "size": "size",
        "students": "size",
        "student_count": "size",
        "strength": "size",
    },
}


def _normalize_key(raw: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", raw.strip().lower()).strip("_")


def _split_pdf_line(line: str) -> list[str]:
    stripped = line.strip()
    if "\t" in stripped:
        return [c.strip() for c in stripped.split("\t")]
    if "|" in stripped:
        parts = [c.strip() for c in stripped.split("|")]
        if parts and parts[0] == "":
            parts = parts[1:]
        if parts and parts[-1] == "":
            parts = parts[:-1]
        return parts
    # Use CSV parsing only when commas look like column separators across the line
    if stripped.count(",") >= 2 and not re.search(r"\s{3,}", stripped):
        return [c.strip() for c in next(csv.reader([stripped]))]
    # Default for pypdf layout-mode tables: split on 2+ consecutive whitespace characters
    return [c.strip() for c in re.split(r"\s{2,}", stripped) if c.strip()]


def _is_noise_line(line: str) -> bool:
    s = line.strip()
    if not s:
        return True
    if re.fullmatch(r"[-=_.*•\s]+", s):
        return True
    if re.match(r"^page\s+\d+(\s+of\s+\d+)?$", s, re.IGNORECASE):
        return True
    return False


def extract_pdf_text(pdf_bytes: bytes) -> tuple[str, int]:
    """Extract readable text from all pages of an uploaded PDF."""
    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages_text: list[str] = []
    for page in reader.pages:
        try:
            txt = page.extract_text(extraction_mode="layout") or ""
        except Exception:
            txt = ""
        if not txt.strip():
            txt = page.extract_text() or ""
        if txt.strip():
            pages_text.append(txt)
    return "\n".join(pages_text), len(reader.pages)


def parse_pdf_resource_rows(
    extracted_text: str,
    resource_type: Literal["faculty", "rooms", "batches"],
) -> list[dict]:
    """Parse extracted PDF text lines into validated preview rows."""
    default_headers = RESOURCE_HEADERS[resource_type]
    aliases = HEADER_ALIASES[resource_type]

    raw_lines = [ln for ln in extracted_text.splitlines() if not _is_noise_line(ln)]
    if not raw_lines:
        return []

    tokenized = [_split_pdf_line(ln) for ln in raw_lines]

    # Locate header row (at least 2 recognized column names, or 1 if single-column)
    header_idx = None
    column_keys = default_headers
    for idx, cells in enumerate(tokenized[:8]):
        norm_cells = [_normalize_key(c) for c in cells]
        hits = sum(1 for k in norm_cells if k in aliases)
        if hits >= 2 or (len(cells) == 1 and norm_cells and norm_cells[0] in aliases):
            header_idx = idx
            column_keys = [
                aliases.get(k, default_headers[c_i] if c_i < len(default_headers) else f"col_{c_i}")
                for c_i, k in enumerate(norm_cells)
            ]
            break

    data_rows = tokenized[header_idx + 1 :] if header_idx is not None else tokenized

    preview_rows: list[dict] = []
    row_num = 0
    for cells in data_rows:
        if not cells:
            continue
        # Skip repeated header lines across multi-page PDFs
        norm_cells = [_normalize_key(c) for c in cells]
        if sum(1 for k in norm_cells if k in aliases) >= 2:
            continue
        # If no header was found, skip single-token document title lines when multiple columns exist
        if header_idx is None and len(cells) == 1 and len(default_headers) > 2:
            # Allow single-column names only if every line is single-column
            if any(len(r) >= 2 for r in data_rows):
                continue

        row_num += 1
        record: dict[str, str] = {}
        for col_idx, key in enumerate(column_keys):
            if col_idx < len(cells):
                record[key] = cells[col_idx]

        errors: list[str] = []
        if not str(record.get("name") or "").strip():
            errors.append("Missing name")

        if resource_type == "rooms" and record.get("capacity"):
            try:
                if float(record["capacity"]) <= 0:
                    errors.append("Invalid capacity")
            except ValueError:
                errors.append("Invalid capacity")
        elif resource_type == "batches":
            for num_col, label in (("semester", "Invalid semester"), ("size", "Invalid size")):
                if record.get(num_col):
                    try:
                        if float(record[num_col]) <= 0:
                            errors.append(label)
                    except ValueError:
                        errors.append(label)
        elif resource_type == "faculty" and record.get("max_hours_per_week"):
            try:
                if float(record["max_hours_per_week"]) <= 0:
                    errors.append("Invalid max hours")
            except ValueError:
                errors.append("Invalid max hours")

        preview_rows.append(
            {
                "rowNumber": row_num,
                "record": record,
                "valid": len(errors) == 0,
                "errors": errors,
            }
        )

    return preview_rows
