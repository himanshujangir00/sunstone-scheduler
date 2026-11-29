"""PDF text extraction and flexible row/line parser for Bulk Resource Import."""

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

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


def _normalize_key(raw: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", raw.strip().lower()).strip("_")


def _strip_list_prefix(line: str) -> str:
    # Remove leading bullet or list numbers such as "1. ", "2) ", "• ", "- "
    return re.sub(r"^(?:[\u2022\u2023\u25E6\-\*]+|\d+[.)])\s+", "", line.strip())


def _split_pdf_line(line: str) -> list[str]:
    stripped = _strip_list_prefix(line)
    if not stripped:
        return []
    if "\t" in stripped:
        return [c.strip() for c in stripped.split("\t") if c.strip() != ""]
    if "|" in stripped:
        parts = [c.strip() for c in stripped.split("|")]
        if parts and parts[0] == "":
            parts = parts[1:]
        if parts and parts[-1] == "":
            parts = parts[:-1]
        return [p for p in parts if p != ""]
    # Comma-delimited line when wide multi-space table layout is not present
    if "," in stripped and not re.search(r"\s{3,}", stripped):
        cells = [c.strip() for c in next(csv.reader([stripped]))]
        if len(cells) >= 2:
            return cells
    # Layout-mode PDF columns separated by 2+ spaces
    multi_space = [c.strip() for c in re.split(r"\s{2,}", stripped) if c.strip()]
    if len(multi_space) >= 2:
        return multi_space
    # Dash-delimited entries such as "Apple Mac Lab - Lab - 60"
    dash_parts = [c.strip() for c in re.split(r"\s+[-\u2013\u2014]\s+", stripped) if c.strip()]
    if len(dash_parts) >= 2:
        return dash_parts
    return [stripped]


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


def _apply_unstructured_heuristics(
    raw_line_cells: list[str],
    record: dict[str, str],
    resource_type: Literal["faculty", "rooms", "batches"],
) -> dict[str, str]:
    """Enrich single-column or semi-structured PDF lines with smart field extraction."""
    if len(raw_line_cells) != 1:
        return record

    line = raw_line_cells[0]
    enriched = dict(record)

    if resource_type == "faculty":
        email_match = EMAIL_RE.search(line)
        if email_match and not enriched.get("email"):
            enriched["email"] = email_match.group(0)
            cleaned_name = line.replace(email_match.group(0), "").strip(" ()[]<>,;-")
            if cleaned_name:
                enriched["name"] = cleaned_name
        if "visiting" in line.lower() and not enriched.get("is_visiting"):
            enriched["is_visiting"] = "true"
    elif resource_type == "rooms":
        lower = line.lower()
        if not enriched.get("type"):
            if "lab" in lower:
                enriched["type"] = "Lab"
            elif "seminar" in lower or "auditorium" in lower:
                enriched["type"] = "Seminar Hall"
            else:
                enriched["type"] = "Lecture Hall"
        cap_match = re.search(r"\b(\d{2,3})\s*(?:seats?|cap(?:acity)?|students?)?\b", lower)
        if cap_match and not enriched.get("capacity"):
            enriched["capacity"] = cap_match.group(1)
    elif resource_type == "batches":
        sem_match = re.search(r"sem(?:ester)?[\s\-:]*(\d+)", line, re.IGNORECASE)
        if sem_match and not enriched.get("semester"):
            enriched["semester"] = sem_match.group(1)
        size_match = re.search(r"\((\d{2,3})(?:\s*students?)?\)", line, re.IGNORECASE)
        if size_match and not enriched.get("size"):
            enriched["size"] = size_match.group(1)

    return enriched


def _validate_record(
    record: dict[str, str],
    resource_type: Literal["faculty", "rooms", "batches"],
) -> list[str]:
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
    return errors


def parse_pdf_resource_rows(
    extracted_text: str,
    resource_type: Literal["faculty", "rooms", "batches"],
) -> dict:
    """
    Parse extracted PDF text lines into editable preview rows plus column mapping metadata.

    Even if a timetable or roster PDF lacks strict tabular columns, every readable line
    is preserved as an editable preview row with `raw_cells` so users can remap columns
    or adjust values before saving.
    """
    default_headers = RESOURCE_HEADERS[resource_type]
    aliases = HEADER_ALIASES[resource_type]

    raw_lines = [ln for ln in extracted_text.splitlines() if not _is_noise_line(ln)]
    if not raw_lines:
        return {"rows": [], "detected_mapping": list(default_headers), "max_columns": 0}

    tokenized = [c for c in (_split_pdf_line(ln) for ln in raw_lines) if c]

    # Locate header row (at least 2 recognized column names, or 1 if single-column)
    header_idx = None
    column_keys = list(default_headers)
    for idx, cells in enumerate(tokenized[:10]):
        norm_cells = [_normalize_key(c) for c in cells]
        hits = sum(1 for k in norm_cells if k in aliases)
        if hits >= 2 or (len(cells) == 1 and norm_cells and norm_cells[0] in aliases):
            header_idx = idx
            column_keys = [
                aliases.get(k, default_headers[c_i] if c_i < len(default_headers) else "")
                for c_i, k in enumerate(norm_cells)
            ]
            break

    data_rows = tokenized[header_idx + 1 :] if header_idx is not None else tokenized

    # Fallback: if header row was found at the very end leaving 0 data rows, keep all lines
    if not data_rows and tokenized:
        data_rows = tokenized
        column_keys = list(default_headers)

    max_columns = max((len(r) for r in data_rows), default=0)
    while len(column_keys) < max_columns:
        next_idx = len(column_keys)
        column_keys.append(default_headers[next_idx] if next_idx < len(default_headers) else "")

    preview_rows: list[dict] = []
    row_num = 0
    for cells in data_rows:
        if not cells:
            continue
        # Skip repeated header lines across multi-page PDFs
        norm_cells = [_normalize_key(c) for c in cells]
        if header_idx is not None and sum(1 for k in norm_cells if k in aliases) >= 2:
            continue

        row_num += 1
        record: dict[str, str] = {}
        for col_idx, key in enumerate(column_keys):
            if key and col_idx < len(cells):
                record[key] = cells[col_idx]

        record = _apply_unstructured_heuristics(cells, record, resource_type)
        errors = _validate_record(record, resource_type)

        preview_rows.append(
            {
                "rowNumber": row_num,
                "raw_cells": cells,
                "record": record,
                "valid": len(errors) == 0,
                "errors": errors,
            }
        )

    return {
        "rows": preview_rows,
        "detected_mapping": column_keys[:max_columns],
        "max_columns": max_columns,
    }
