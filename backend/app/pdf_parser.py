"""PDF text extraction and flexible row/line parser for Bulk Resource Import."""

from __future__ import annotations

import csv
import importlib.util
import io
import re
import threading
from typing import Literal, Optional

from pypdf import PdfReader

_ocr_lock = threading.Lock()
_ocr_engine = None


class OcrUnavailableError(RuntimeError):
    """Raised when OCR dependencies are missing on the current Python runtime."""


def is_ocr_available() -> tuple[bool, Optional[str]]:
    """Check whether PDF rendering and at least one OCR backend are importable."""
    if importlib.util.find_spec("pypdfium2") is None:
        return False, "pypdfium2 is not installed."
    if importlib.util.find_spec("numpy") is None:
        return False, "numpy is not installed."
    if (
        importlib.util.find_spec("rapidocr_onnxruntime") is not None
        or importlib.util.find_spec("rapidocr") is not None
    ):
        return True, None
    if importlib.util.find_spec("pytesseract") is not None:
        return True, None
    return (
        False,
        "OCR engine (rapidocr-onnxruntime) is not installed on this Python runtime (requires Python <3.12).",
    )


def _get_ocr_engine():
    """Lazy-load a singleton OCR engine (rapidocr_onnxruntime, rapidocr, or pytesseract)."""
    global _ocr_engine
    if _ocr_engine is None:
        with _ocr_lock:
            if _ocr_engine is None:
                try:
                    from rapidocr_onnxruntime import RapidOCR

                    _ocr_engine = ("rapidocr", RapidOCR())
                    return _ocr_engine
                except ImportError:
                    pass

                try:
                    from rapidocr import RapidOCR

                    _ocr_engine = ("rapidocr", RapidOCR())
                    return _ocr_engine
                except ImportError:
                    pass

                try:
                    import pytesseract

                    _ocr_engine = ("pytesseract", pytesseract)
                    return _ocr_engine
                except ImportError as exc:
                    raise OcrUnavailableError(
                        "Optional OCR engine (rapidocr-onnxruntime / rapidocr / pytesseract) is unavailable on this Python runtime."
                    ) from exc
    return _ocr_engine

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
    """Extract selectable text layer from all pages of an uploaded PDF via pypdf."""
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


def _reconstruct_ocr_lines(ocr_result: list) -> list[str]:
    """
    Group RapidOCR bounding boxes by vertical row band and sort left-to-right so
    scanned table rows reconstruct cleanly into multi-column text lines.
    """
    boxes = []
    heights = []
    for item in ocr_result:
        if not item or len(item) < 2:
            continue
        pts, text = item[0], str(item[1] or "").strip()
        if not text:
            continue
        xs = [float(p[0]) for p in pts]
        ys = [float(p[1]) for p in pts]
        x_min, x_max = min(xs), max(xs)
        y_min, y_max = min(ys), max(ys)
        h = max(1.0, y_max - y_min)
        heights.append(h)
        boxes.append(
            {
                "x_min": x_min,
                "x_max": x_max,
                "y_center": (y_min + y_max) / 2.0,
                "height": h,
                "text": text,
            }
        )

    if not boxes:
        return []

    heights.sort()
    median_h = heights[len(heights) // 2]
    row_tol = max(10.0, median_h * 0.6)

    boxes.sort(key=lambda b: (b["y_center"], b["x_min"]))
    row_bands: list[list[dict]] = []
    for box in boxes:
        if not row_bands:
            row_bands.append([box])
            continue
        band_y = sum(b["y_center"] for b in row_bands[-1]) / len(row_bands[-1])
        if abs(box["y_center"] - band_y) <= row_tol:
            row_bands[-1].append(box)
        else:
            row_bands.append([box])

    lines: list[str] = []
    for band in row_bands:
        band.sort(key=lambda b: b["x_min"])
        parts: list[str] = [band[0]["text"]]
        prev = band[0]
        for cur in band[1:]:
            gap = cur["x_min"] - prev["x_max"]
            # Wide horizontal gap indicates separate table column -> double space
            sep = "  " if gap > median_h * 0.75 else " "
            parts.append(sep + cur["text"])
            prev = cur
        line = "".join(parts).strip()
        if line:
            lines.append(line)
    return lines


def _normalize_ocr_output(raw_out) -> list:
    """Normalize outputs from rapidocr_onnxruntime (tuple/list) or rapidocr v2+ objects."""
    if raw_out is None:
        return []
    if isinstance(raw_out, tuple):
        raw_out = raw_out[0]
    if raw_out is None:
        return []
    if hasattr(raw_out, "boxes") and hasattr(raw_out, "txts"):
        boxes = getattr(raw_out, "boxes") or []
        txts = getattr(raw_out, "txts") or []
        scores = getattr(raw_out, "scores") or [1.0] * len(txts)
        return [[b, t, s] for b, t, s in zip(boxes, txts, scores)]
    if isinstance(raw_out, list):
        return raw_out
    return []


def ocr_pdf_bytes(pdf_bytes: bytes, scale: float = 3.0) -> tuple[str, int]:
    """Render PDF pages at high resolution via pypdfium2 and run OCR."""
    try:
        import numpy as np
        import pypdfium2 as pdfium
        from PIL import ImageOps
    except ImportError as exc:
        raise OcrUnavailableError(
            "PDF OCR dependencies (pypdfium2 / numpy / pillow) are not installed."
        ) from exc

    kind, engine = _get_ocr_engine()
    doc = pdfium.PdfDocument(pdf_bytes)
    all_lines: list[str] = []
    page_count = len(doc)

    try:
        for idx in range(page_count):
            page = doc[idx]
            try:
                bitmap = page.render(scale=scale)
                pil_img = bitmap.to_pil().convert("RGB")
                if kind == "pytesseract":
                    txt = engine.image_to_string(pil_img) or ""
                    all_lines.extend([ln.strip() for ln in txt.splitlines() if ln.strip()])
                else:
                    img_np = np.asarray(pil_img)
                    result = _normalize_ocr_output(engine(img_np))
                    if not result:
                        # Retry with autocontrast for faint spreadsheet scans
                        enhanced = ImageOps.autocontrast(pil_img.convert("L")).convert("RGB")
                        result = _normalize_ocr_output(engine(np.asarray(enhanced)))
                    if result:
                        all_lines.extend(_reconstruct_ocr_lines(result))
            finally:
                page.close()
    finally:
        doc.close()

    return "\n".join(all_lines), page_count


def extract_pdf_text_with_fallback(
    pdf_bytes: bytes,
) -> tuple[str, int, bool, bool, Optional[str]]:
    """
    Extract text from PDF via pypdf first; if no selectable text layer exists,
    automatically fall back to high-res pypdfium2 + OCR.

    Returns `(extracted_text, page_count, ocr_available, ocr_used, ocr_error)`.
    """
    extracted_text, page_count = extract_pdf_text(pdf_bytes)
    ocr_available, avail_reason = is_ocr_available()
    if extracted_text.strip():
        return extracted_text, page_count, ocr_available, False, None

    try:
        ocr_text, ocr_pages = ocr_pdf_bytes(pdf_bytes, scale=3.0)
        return ocr_text, ocr_pages or page_count, True, True, None
    except OcrUnavailableError as exc:
        return "", page_count, False, True, str(exc) or avail_reason
    except Exception as exc:
        return "", page_count, ocr_available, True, f"{type(exc).__name__}: {exc}"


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
        # Even if lines only contained punctuation/short text, keep non-empty lines if any exist
        raw_lines = [ln.strip() for ln in extracted_text.splitlines() if ln.strip()]
    if not raw_lines:
        return {"rows": [], "detected_mapping": list(default_headers), "max_columns": 0}

    tokenized = [c for c in (_split_pdf_line(ln) for ln in raw_lines) if c]
    if not tokenized:
        tokenized = [[ln.strip()] for ln in raw_lines if ln.strip()]

    # Locate header row (at least 2 recognized column names, or 1 if single-column)
    header_idx = None
    column_keys = list(default_headers)
    for idx, cells in enumerate(tokenized[:10]):
        norm_cells = [_normalize_key(c) for c in cells]
        hits = sum(1 for k in norm_cells if k in aliases)
        if hits >= 2 or (len(cells) == 1 and norm_cells and norm_cells[0] in aliases):
            header_idx = idx
            used_keys: set[str] = set()
            mapped_cols: list[str] = []
            for c_i, k in enumerate(norm_cells):
                candidate = aliases.get(k, "")
                if candidate and candidate not in used_keys:
                    used_keys.add(candidate)
                    mapped_cols.append(candidate)
                else:
                    fallback = default_headers[c_i] if c_i < len(default_headers) else ""
                    if fallback and fallback not in used_keys:
                        used_keys.add(fallback)
                        mapped_cols.append(fallback)
                    else:
                        mapped_cols.append("")
            column_keys = mapped_cols
            break

    data_rows = tokenized[header_idx + 1 :] if header_idx is not None else tokenized

    # Guarantee: if header detection consumed all rows, keep all tokenized lines
    if not data_rows and tokenized:
        header_idx = None
        data_rows = tokenized
        column_keys = list(default_headers)

    max_columns = max((len(r) for r in data_rows), default=0)
    while len(column_keys) < max_columns:
        next_idx = len(column_keys)
        column_keys.append(default_headers[next_idx] if next_idx < len(default_headers) else "")

    def _build_rows(rows_to_convert: list[list[str]], skip_repeated_headers: bool) -> list[dict]:
        built: list[dict] = []
        row_num = 0
        for cells in rows_to_convert:
            if not cells:
                continue
            if skip_repeated_headers and header_idx is not None:
                norm_cells = [_normalize_key(c) for c in cells]
                # Only skip an exact repeated header row (most cells match alias keys)
                if len(norm_cells) >= 2 and all(k in aliases for k in norm_cells):
                    continue

            row_num += 1
            record: dict[str, str] = {}
            for col_idx, key in enumerate(column_keys):
                if key and col_idx < len(cells):
                    record[key] = cells[col_idx]

            # Ensure at least the raw first cell populates `name` if mapping left `name` blank
            if not str(record.get("name") or "").strip() and cells:
                record["name"] = cells[0]

            record = _apply_unstructured_heuristics(cells, record, resource_type)
            errors = _validate_record(record, resource_type)

            built.append(
                {
                    "rowNumber": row_num,
                    "raw_cells": cells,
                    "record": record,
                    "valid": len(errors) == 0,
                    "errors": errors,
                }
            )
        return built

    preview_rows = _build_rows(data_rows, skip_repeated_headers=True)

    # Safety net: if non-empty text somehow filtered down to 0 rows, convert all tokenized lines
    if not preview_rows and tokenized:
        column_keys = list(default_headers)
        max_columns = max((len(r) for r in tokenized), default=1)
        preview_rows = _build_rows(tokenized, skip_repeated_headers=False)

    return {
        "rows": preview_rows,
        "detected_mapping": column_keys[:max_columns],
        "max_columns": max_columns,
    }
