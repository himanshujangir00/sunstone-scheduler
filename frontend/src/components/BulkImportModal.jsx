import React, { useMemo, useRef, useState } from "react";
import {
  X,
  Upload,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  FileText,
  Users,
  Building2,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Loader2,
  Trash2,
  Plus,
  Columns,
} from "lucide-react";
import { api } from "../api/client";

const RESOURCE_SCHEMAS = {
  faculty: {
    label: "Faculty",
    icon: Users,
    templateFilename: "sunstone-faculty-template.csv",
    headers: [
      "name",
      "email",
      "department",
      "designation",
      "is_visiting",
      "max_hours_per_week",
      "expertise_tags",
    ],
    sampleRows: [
      [
        "Dr. Kavita Iyer",
        "kavita.iyer@sunstone.edu.in",
        "Computer Science",
        "Professor",
        "false",
        "16",
        "Algorithms; Operating Systems; Python",
      ],
      [
        "Mr. Arjun Sethi",
        "arjun.sethi@sunstone.edu.in",
        "Management",
        "Visiting Industry Mentor",
        "true",
        "10",
        "Product Strategy; Corporate Communication",
      ],
    ],
    aliases: {
      name: "name",
      faculty_name: "name",
      full_name: "name",
      professor: "name",
      faculty: "name",
      email: "email",
      mail: "email",
      email_id: "email",
      department: "department",
      dept: "department",
      designation: "designation",
      role: "designation",
      title: "designation",
      is_visiting: "is_visiting",
      visiting: "is_visiting",
      max_hours_per_week: "max_hours_per_week",
      max_hours: "max_hours_per_week",
      hours: "max_hours_per_week",
      expertise_tags: "expertise_tags",
      expertise: "expertise_tags",
      tags: "expertise_tags",
      skills: "expertise_tags",
    },
  },
  rooms: {
    label: "Rooms & Labs",
    icon: Building2,
    templateFilename: "sunstone-rooms-template.csv",
    headers: ["name", "type", "capacity", "building", "equipment"],
    sampleRows: [
      [
        "LH-301",
        "Lecture Hall",
        "70",
        "Sunstone Tech Tower",
        "Smart Board; Dual Projector; AC",
      ],
      [
        "Cybersecurity Lab",
        "Lab",
        "60",
        "Innovation Wing",
        "60x Linux Workstations; Cisco Rack",
      ],
    ],
    aliases: {
      name: "name",
      room_name: "name",
      room: "name",
      hall: "name",
      type: "type",
      room_type: "type",
      category: "type",
      capacity: "capacity",
      seats: "capacity",
      cap: "capacity",
      building: "building",
      block: "building",
      wing: "building",
      equipment: "equipment",
      facilities: "equipment",
    },
  },
  batches: {
    label: "Student Batches",
    icon: GraduationCap,
    templateFilename: "sunstone-batches-template.csv",
    headers: ["name", "program", "semester", "size"],
    sampleRows: [
      ["B.Tech CSE Sem-5", "B.Tech CSE", "5", "60"],
      ["MCA Sem-1", "MCA", "1", "50"],
    ],
    aliases: {
      name: "name",
      batch_name: "name",
      batch: "name",
      cohort: "name",
      program: "program",
      course: "program",
      degree: "program",
      semester: "semester",
      sem: "semester",
      size: "size",
      students: "size",
      student_count: "size",
      strength: "size",
    },
  },
};

function validateRecord(record, resourceType) {
  const errors = [];
  if (!String(record.name || "").trim()) {
    errors.push("Missing name");
  }

  if (resourceType === "rooms") {
    if (record.capacity !== undefined && record.capacity !== "") {
      const cap = Number(record.capacity);
      if (Number.isNaN(cap) || cap <= 0) errors.push("Invalid capacity");
    }
  } else if (resourceType === "batches") {
    if (record.semester !== undefined && record.semester !== "") {
      const sem = Number(record.semester);
      if (Number.isNaN(sem) || sem <= 0) errors.push("Invalid semester");
    }
    if (record.size !== undefined && record.size !== "") {
      const sz = Number(record.size);
      if (Number.isNaN(sz) || sz <= 0) errors.push("Invalid size");
    }
  } else if (resourceType === "faculty") {
    if (record.max_hours_per_week !== undefined && record.max_hours_per_week !== "") {
      const hrs = Number(record.max_hours_per_week);
      if (Number.isNaN(hrs) || hrs <= 0) errors.push("Invalid max hours");
    }
  }
  return errors;
}

function parseDelimitedLine(line, delimiter) {
  const result = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseTabularText(rawText, resourceType) {
  const schema = RESOURCE_SCHEMAS[resourceType];
  const cleaned = (rawText || "").replace(/^\uFEFF/, "").trim();
  if (!cleaned) return [];

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const firstCells = parseDelimitedLine(lines[0], delimiter);
  const normalizedFirst = firstCells.map((c) =>
    c.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")
  );

  const recognizedCount = normalizedFirst.filter((k) => schema.aliases[k]).length;
  const hasHeader = recognizedCount >= 1;

  const columnKeys = hasHeader
    ? normalizedFirst.map((k, idx) => schema.aliases[k] || schema.headers[idx] || `col_${idx}`)
    : schema.headers;

  const dataLines = hasHeader ? lines.slice(1) : lines;

  return dataLines.map((line, rowIdx) => {
    const cells = parseDelimitedLine(line, delimiter);
    const record = {};
    columnKeys.forEach((key, colIdx) => {
      if (cells[colIdx] !== undefined) {
        record[key] = cells[colIdx];
      }
    });
    const errors = validateRecord(record, resourceType);
    return {
      id: `row-${rowIdx}-${Date.now()}`,
      rowNumber: rowIdx + 1,
      raw_cells: cells,
      record,
      valid: errors.length === 0,
      errors,
    };
  });
}

function splitFlexiblePdfLine(line) {
  const stripped = line
    .trim()
    .replace(/^(?:[\u2022\u2023\u25E6\-*]+|\d+[.)])\s+/, "");
  if (!stripped) return [];
  if (stripped.includes("\t")) {
    return stripped
      .split("\t")
      .map((c) => c.trim())
      .filter(Boolean);
  }
  if (stripped.includes("|")) {
    return stripped
      .split("|")
      .map((c) => c.trim())
      .filter(Boolean);
  }
  if (stripped.includes(",") && !/\s{3,}/.test(stripped)) {
    const csvCells = parseDelimitedLine(stripped, ",");
    if (csvCells.length >= 2) return csvCells;
  }
  const multiSpace = stripped
    .split(/\s{2,}/)
    .map((c) => c.trim())
    .filter(Boolean);
  if (multiSpace.length >= 2) return multiSpace;
  const dashParts = stripped
    .split(/\s+[-\u2013\u2014]\s+/)
    .map((c) => c.trim())
    .filter(Boolean);
  if (dashParts.length >= 2) return dashParts;
  return [stripped];
}

function parseFlexibleRawText(rawText, resourceType) {
  const schema = RESOURCE_SCHEMAS[resourceType];
  const lines = (rawText || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { rows: [], detected_mapping: [], max_columns: 0 };
  }

  const tokenized = lines
    .map(splitFlexiblePdfLine)
    .filter((cells) => cells.length > 0);
  if (tokenized.length === 0) {
    return { rows: [], detected_mapping: [], max_columns: 0 };
  }

  let headerIdx = null;
  let columnKeys = [...schema.headers];
  for (let i = 0; i < Math.min(8, tokenized.length); i++) {
    const norm = tokenized[i].map((c) =>
      c.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")
    );
    const hits = norm.filter((k) => schema.aliases[k]).length;
    if (hits >= 2 || (tokenized[i].length === 1 && schema.aliases[norm[0]])) {
      headerIdx = i;
      const usedKeys = new Set();
      columnKeys = norm.map((k, idx) => {
        const candidate = schema.aliases[k] || "";
        if (candidate && !usedKeys.has(candidate)) {
          usedKeys.add(candidate);
          return candidate;
        }
        const fallback = schema.headers[idx] || "";
        if (fallback && !usedKeys.has(fallback)) {
          usedKeys.add(fallback);
          return fallback;
        }
        return "";
      });
      break;
    }
  }

  let dataRows = headerIdx !== null ? tokenized.slice(headerIdx + 1) : tokenized;
  if (dataRows.length === 0) {
    dataRows = tokenized;
    columnKeys = [...schema.headers];
  }

  const maxColumns = Math.max(...dataRows.map((r) => r.length), 1);
  while (columnKeys.length < maxColumns) {
    const nextIdx = columnKeys.length;
    columnKeys.push(schema.headers[nextIdx] || "");
  }

  const rows = dataRows.map((cells, idx) => {
    const record = {};
    columnKeys.forEach((key, colIdx) => {
      if (key && cells[colIdx] !== undefined) {
        record[key] = cells[colIdx];
      }
    });
    if (!String(record.name || "").trim() && cells[0]) {
      record.name = cells[0];
    }
    const errors = validateRecord(record, resourceType);
    return {
      id: `raw-${idx}-${Date.now()}`,
      rowNumber: idx + 1,
      raw_cells: cells,
      record,
      valid: errors.length === 0,
      errors,
    };
  });

  return {
    rows,
    detected_mapping: columnKeys.slice(0, maxColumns),
    max_columns: maxColumns,
  };
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function BulkImportModal({
  isOpen,
  onClose,
  initialResourceType = "faculty",
  onSuccess,
  notify,
}) {
  const [resourceType, setResourceType] = useState(
    RESOURCE_SCHEMAS[initialResourceType] ? initialResourceType : "faculty"
  );
  const [importTab, setImportTab] = useState("csv");
  const [csvText, setCsvText] = useState("");
  const [uploadedFilename, setUploadedFilename] = useState("");
  const [uploadedKind, setUploadedKind] = useState(""); // "csv" | "pdf"
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfExtractedText, setPdfExtractedText] = useState("");
  const [pdfPages, setPdfPages] = useState(0);
  const [ocrAvailable, setOcrAvailable] = useState(true);
  const [ocrUsed, setOcrUsed] = useState(false);
  const [ocrError, setOcrError] = useState("");
  const [pdfMessage, setPdfMessage] = useState("");
  const [columnMapping, setColumnMapping] = useState([]);
  const [maxPdfColumns, setMaxPdfColumns] = useState(0);
  const [showRawPdfText, setShowRawPdfText] = useState(false);
  const [extractingPdf, setExtractingPdf] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [editableRows, setEditableRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  React.useEffect(() => {
    if (isOpen && RESOURCE_SCHEMAS[initialResourceType]) {
      setResourceType(initialResourceType);
    }
  }, [isOpen, initialResourceType]);

  // Keep editableRows synchronized when CSV or Quick Paste text changes
  React.useEffect(() => {
    if (importTab === "csv" && uploadedKind !== "pdf") {
      setEditableRows(parseTabularText(csvText, resourceType));
    } else if (importTab === "paste") {
      setEditableRows(parseTabularText(pasteText, resourceType));
    }
  }, [importTab, uploadedKind, csvText, pasteText, resourceType]);

  const schema = RESOURCE_SCHEMAS[resourceType];

  const validRows = useMemo(
    () => editableRows.filter((r) => r.valid),
    [editableRows]
  );
  const invalidCount = editableRows.length - validRows.length;

  if (!isOpen) return null;

  function handleDownloadTemplate() {
    const lines = [
      schema.headers.join(","),
      ...schema.sampleRows.map((row) => row.map(escapeCsvCell).join(",")),
    ];
    const blob = new Blob([lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = schema.templateFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify?.(`Downloaded ${schema.templateFilename}`, "success");
  }

  async function extractPdfForType(file, targetType) {
    setExtractingPdf(true);
    setPdfMessage("");
    setOcrError("");
    setOcrUsed(false);
    setOcrAvailable(true);
    try {
      const res = await api.parsePdfResources(file, targetType);
      const rawText = res.raw_text ?? res.extracted_text ?? "";
      let rows = (res.rows || []).map((r, idx) => ({
        ...r,
        id: `pdf-${idx}-${Date.now()}`,
      }));
      let detectedMapping = res.detected_mapping || [];
      let maxCols = res.max_columns || 0;

      // Client-side guarantee: if raw_text has readable lines, never drop to 0 preview rows
      if (rows.length === 0 && rawText.trim()) {
        const fallbackParsed = parseFlexibleRawText(rawText, targetType);
        rows = fallbackParsed.rows;
        detectedMapping = fallbackParsed.detected_mapping;
        maxCols = fallbackParsed.max_columns;
      }

      setEditableRows(rows);
      setPdfExtractedText(rawText);
      setPdfPages(res.pages || 1);
      setOcrAvailable(res.ocr_available !== false);
      setOcrUsed(Boolean(res.ocr_used));
      setOcrError(res.ocr_error || "");
      setPdfMessage(res.message || "");
      setColumnMapping(detectedMapping);
      setMaxPdfColumns(maxCols);

      if (res.ocr_error) {
        setShowRawPdfText(true);
        notify?.(res.ocr_error, "error");
      } else if (rows.length === 0) {
        setShowRawPdfText(true);
        notify?.(
          res.message ||
            "No readable rows parsed from this PDF. Edit Raw Extracted Text below or add rows manually.",
          "error"
        );
      } else {
        notify?.(
          res.ocr_used
            ? `Scanned PDF OCR extracted ${rows.length} editable row(s) from ${file.name}.`
            : `Extracted ${rows.length} editable row(s) from ${file.name} (${res.pages} page${
                res.pages === 1 ? "" : "s"
              }).`,
          "success"
        );
      }
    } catch (err) {
      setEditableRows([]);
      setPdfExtractedText("");
      setOcrUsed(false);
      setOcrError(err.message || "Failed to parse PDF.");
      setPdfMessage(err.message || "Failed to parse PDF.");
      setShowRawPdfText(true);
      setColumnMapping([]);
      setMaxPdfColumns(0);
      notify?.(err.message, "error");
    } finally {
      setExtractingPdf(false);
    }
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFilename(file.name);
    setShowRawPdfText(false);

    const isPdf =
      file.name.toLowerCase().endsWith(".pdf") ||
      file.type === "application/pdf";

    if (isPdf) {
      setUploadedKind("pdf");
      setCsvText("");
      setPdfFile(file);
      await extractPdfForType(file, resourceType);
    } else {
      setUploadedKind("csv");
      setPdfFile(null);
      setPdfExtractedText("");
      setOcrAvailable(true);
      setOcrUsed(false);
      setOcrError("");
      setPdfMessage("");
      setColumnMapping([]);
      setMaxPdfColumns(0);
      const reader = new FileReader();
      reader.onload = () => {
        setCsvText(String(reader.result || ""));
      };
      reader.readAsText(file);
    }
  }

  async function handleResourceTypeSwitch(nextType) {
    setResourceType(nextType);
    if (importTab === "csv" && uploadedKind === "pdf" && pdfFile) {
      await extractPdfForType(pdfFile, nextType);
    }
  }

  function handleColumnMappingChange(colIdx, targetField) {
    const nextMapping = [...columnMapping];
    nextMapping[colIdx] = targetField;
    setColumnMapping(nextMapping);

    setEditableRows((prev) =>
      prev.map((row) => {
        const rawCells = row.raw_cells || [];
        if (rawCells.length === 0) return row;
        const remapped = {};
        nextMapping.forEach((fieldKey, idx) => {
          if (fieldKey && rawCells[idx] !== undefined) {
            remapped[fieldKey] = rawCells[idx];
          }
        });
        const errors = validateRecord(remapped, resourceType);
        return {
          ...row,
          record: remapped,
          valid: errors.length === 0,
          errors,
        };
      })
    );
  }

  function handleCellEdit(rowId, fieldKey, newValue) {
    setEditableRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const updatedRecord = { ...row.record, [fieldKey]: newValue };
        const errors = validateRecord(updatedRecord, resourceType);
        return {
          ...row,
          record: updatedRecord,
          valid: errors.length === 0,
          errors,
        };
      })
    );
  }

  function handleRemoveRow(rowId) {
    setEditableRows((prev) =>
      prev
        .filter((r) => r.id !== rowId)
        .map((r, idx) => ({ ...r, rowNumber: idx + 1 }))
    );
  }

  function handleAddEmptyRow() {
    const emptyRec = {};
    schema.headers.forEach((h) => {
      emptyRec[h] = "";
    });
    const errors = validateRecord(emptyRec, resourceType);
    setEditableRows((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        rowNumber: prev.length + 1,
        raw_cells: [],
        record: emptyRec,
        valid: errors.length === 0,
        errors,
      },
    ]);
  }

  function handleMovePdfTextToPaste() {
    setPasteText(pdfExtractedText);
    setImportTab("paste");
  }

  function handleApplyRawTextToPreview() {
    if (!pdfExtractedText.trim()) {
      notify?.("Enter or paste raw text lines first before parsing.", "error");
      return;
    }
    const parsed = parseFlexibleRawText(pdfExtractedText, resourceType);
    setEditableRows(parsed.rows);
    setColumnMapping(parsed.detected_mapping);
    setMaxPdfColumns(parsed.max_columns);
    notify?.(
      `Parsed ${parsed.rows.length} editable preview row(s) from raw text.`,
      "success"
    );
  }

  function handleLoadSamplePaste() {
    const tsv = [
      schema.headers.join("\t"),
      ...schema.sampleRows.map((r) => r.join("\t")),
    ].join("\n");
    setPasteText(tsv);
  }

  async function handleSaveImport() {
    if (validRows.length === 0) {
      notify?.("No valid rows found to import.", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await api.bulkImportResources({
        resource_type: resourceType,
        items: validRows.map((r) => r.record),
        replace_existing: false,
      });
      await onSuccess?.();
      notify?.(
        `Imported ${res.imported_count} ${schema.label} record(s) to database.`,
        "success"
      );
      setCsvText("");
      setUploadedFilename("");
      setUploadedKind("");
      setPdfFile(null);
      setEditableRows([]);
      setPdfExtractedText("");
      setOcrAvailable(true);
      setOcrUsed(false);
      setOcrError("");
      setPdfMessage("");
      setColumnMapping([]);
      setMaxPdfColumns(0);
      setPasteText("");
      onClose();
    } catch (err) {
      notify?.(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-sunstone-navy/70 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Sunstone Navy Modal Header */}
        <div className="px-6 py-4 bg-sunstone-navy text-white flex items-center justify-between border-b border-sunstone-navy-light shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-sunstone-navy-light border border-sunstone-gold/40 text-sunstone-gold">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base">
                Bulk Import Campus Resources
              </h2>
              <p className="text-xs text-amber-200/90">
                Upload .csv or .pdf files, remap columns, edit extracted rows inline, or paste from Excel/Sheets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-sunstone-navy-light text-slate-300 hover:text-white transition"
            aria-label="Close Bulk Import Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Resource Type + Mode Switchers */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl">
              {Object.entries(RESOURCE_SCHEMAS).map(([key, cfg]) => {
                const Icon = cfg.icon;
                const active = resourceType === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleResourceTypeSwitch(key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      active
                        ? "bg-sunstone-navy text-sunstone-gold shadow-xs"
                        : "text-slate-600 hover:text-sunstone-navy"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {cfg.label}
                  </button>
                );
              })}
            </div>

            <div className="flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setImportTab("csv")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  importTab === "csv"
                    ? "bg-sunstone-gold text-sunstone-navy shadow-xs"
                    : "text-slate-600 hover:text-sunstone-navy"
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                CSV / PDF Upload
              </button>
              <button
                type="button"
                onClick={() => setImportTab("paste")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  importTab === "paste"
                    ? "bg-sunstone-gold text-sunstone-navy shadow-xs"
                    : "text-slate-600 hover:text-sunstone-navy"
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Quick Paste
              </button>
            </div>
          </div>

          {/* Expected Columns Info */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-semibold text-sunstone-navy">
                Target Fields:
              </span>{" "}
              <code className="text-[11px] text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                {schema.headers.join(", ")}
              </code>
            </div>
            {importTab === "csv" ? (
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-sunstone-gold text-sunstone-navy font-semibold text-xs transition"
              >
                <Download className="w-3.5 h-3.5 text-sunstone-gold-hover" />
                Download Sample CSV Template
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLoadSamplePaste}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-sunstone-gold text-sunstone-navy font-semibold text-xs transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-sunstone-gold-hover" />
                Load Sample Paste
              </button>
            )}
          </div>

          {/* Tab 1: CSV / PDF Upload */}
          {importTab === "csv" && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.pdf,text/csv,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={extractingPdf}
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-2xl border-2 border-dashed border-slate-300 hover:border-sunstone-gold bg-slate-50/70 hover:bg-amber-50/30 p-6 text-center transition flex flex-col items-center gap-2 disabled:opacity-60"
              >
                <div className="p-3 rounded-xl bg-sunstone-navy text-sunstone-gold">
                  {extractingPdf ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : uploadedKind === "pdf" ? (
                    <FileText className="w-6 h-6" />
                  ) : (
                    <Upload className="w-6 h-6" />
                  )}
                </div>
                <div className="text-sm font-bold text-sunstone-navy">
                  {extractingPdf
                    ? "Extracting text (with automatic OCR for scanned PDFs)..."
                    : uploadedFilename
                    ? `Selected: ${uploadedFilename}${
                        uploadedKind === "pdf" && pdfPages
                          ? ` (${pdfPages} page${pdfPages === 1 ? "" : "s"})`
                          : ""
                      }`
                    : `Click to choose a .csv or .pdf file for ${schema.label}`}
                </div>
                <p className="text-xs text-slate-500">
                  Extracts selectable text, tables, and scanned/image PDFs via automatic OCR into editable preview rows.
                </p>
              </button>

              {uploadedKind === "pdf" &&
                (ocrError || pdfMessage || pdfExtractedText || ocrUsed) && (
                  <div
                    className={`rounded-xl border p-3.5 space-y-2.5 ${
                      ocrError
                        ? "border-rose-300 bg-rose-50"
                        : editableRows.length === 0 && pdfMessage
                        ? "border-amber-300 bg-amber-50"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    {(ocrError || pdfMessage) && (
                      <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                        <div className="space-y-1">
                          {pdfMessage && (
                            <div
                              className={`font-semibold ${
                                ocrError
                                  ? "text-rose-900"
                                  : editableRows.length === 0
                                  ? "text-amber-900"
                                  : "text-sunstone-navy"
                              }`}
                            >
                              {pdfMessage}
                            </div>
                          )}
                          {ocrError && (
                            <div className="text-[11px] font-mono text-rose-800 bg-white/80 border border-rose-200 rounded px-2 py-1">
                              OCR Detail: {ocrError}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {ocrUsed && !ocrError && (
                            <span className="px-2 py-0.5 rounded-full bg-sunstone-navy text-sunstone-gold text-[10px] font-bold">
                              OCR Applied
                            </span>
                          )}
                          {!ocrAvailable && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-700 text-white text-[10px] font-bold">
                              OCR Unavailable
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setShowRawPdfText((v) => !v)}
                        className="font-semibold text-sunstone-navy hover:text-sunstone-gold-hover underline underline-offset-2"
                      >
                        {showRawPdfText
                          ? "Hide Raw Extracted Text"
                          : `Show Raw Extracted Text${
                              pdfExtractedText
                                ? ` (${pdfExtractedText.split(/\r?\n/).length} lines)`
                                : ""
                            }`}
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        {editableRows.length === 0 && (
                          <button
                            type="button"
                            onClick={handleAddEmptyRow}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy font-bold"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Row Manually
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleMovePdfTextToPaste}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-sunstone-gold text-sunstone-navy font-semibold"
                        >
                          <ClipboardPaste className="w-3.5 h-3.5 text-sunstone-gold-hover" />
                          {pdfExtractedText
                            ? "Edit Raw Text in Quick Paste"
                            : "Switch to Quick Paste"}
                        </button>
                      </div>
                    </div>

                    {(showRawPdfText ||
                      Boolean(ocrError) ||
                      (pdfExtractedText && editableRows.length === 0)) && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                            Raw Extracted Text (Editable — paste or edit lines directly here if OCR is unavailable)
                          </div>
                          <button
                            type="button"
                            onClick={handleApplyRawTextToPreview}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sunstone-navy hover:bg-sunstone-navy-light text-sunstone-gold text-[11px] font-bold transition"
                          >
                            <Sparkles className="w-3 h-3" />
                            Parse Raw Text into Preview
                          </button>
                        </div>
                        <textarea
                          rows={5}
                          value={pdfExtractedText}
                          onChange={(e) => setPdfExtractedText(e.target.value)}
                          placeholder={`Raw PDF text appears here. If OCR failed on server, paste lines directly here (comma, tab, pipe, or multi-space separated) and click "Parse Raw Text into Preview":\n${schema.sampleRows
                            .map((r) => r.join("  "))
                            .join("\n")}`}
                          className="w-full rounded-lg bg-white border border-slate-300 focus:border-sunstone-gold focus:outline-none p-2.5 text-[11px] font-mono text-slate-800"
                        />
                      </div>
                    )}
                  </div>
                )}

              {/* Interactive Column Mapper for PDF uploads */}
              {uploadedKind === "pdf" && maxPdfColumns > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-sunstone-navy">
                    <Columns className="w-4 h-4 text-sunstone-gold-hover" />
                    Map Extracted PDF Columns to {schema.label} Fields:
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {Array.from({ length: maxPdfColumns }).map((_, colIdx) => (
                      <div
                        key={colIdx}
                        className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-amber-200 text-xs"
                      >
                        <span className="font-semibold text-slate-500">
                          Col {colIdx + 1}:
                        </span>
                        <select
                          value={columnMapping[colIdx] || ""}
                          onChange={(e) =>
                            handleColumnMappingChange(colIdx, e.target.value)
                          }
                          className="font-bold text-sunstone-navy bg-transparent focus:outline-none"
                        >
                          <option value="">(Ignore)</option>
                          {schema.headers.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Quick Paste */}
          {importTab === "paste" && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-sunstone-navy">
                Paste cells directly from Excel or Google Sheets (Tab-separated or CSV):
              </label>
              <textarea
                rows={6}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`Paste rows with or without headers...\nExample:\n${schema.sampleRows
                  .map((r) => r.join("\t"))
                  .join("\n")}`}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-sunstone-gold focus:outline-none text-xs font-mono text-slate-800 bg-slate-50"
              />
            </div>
          )}

          {/* Editable Live Preview Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-sunstone-navy">
                Live Editable Preview ({editableRows.length} row
                {editableRows.length === 1 ? "" : "s"})
              </h3>
              <div className="flex items-center gap-2 text-xs font-semibold">
                {editableRows.length > 0 && (
                  <>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      {validRows.length} Valid
                    </span>
                    {invalidCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        {invalidCount} Invalid
                      </span>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={handleAddEmptyRow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:border-sunstone-gold text-sunstone-navy text-[11px] font-bold"
                >
                  <Plus className="w-3 h-3" />
                  Add Row
                </button>
              </div>
            </div>

            {editableRows.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-400">
                {importTab === "csv"
                  ? "Upload a .csv or .pdf file above to preview and edit records before importing."
                  : "Paste tabular rows above to preview and edit records in real time."}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 overflow-x-auto max-h-64">
                <table className="w-full text-xs">
                  <thead className="bg-sunstone-navy text-white sticky top-0 z-10">
                    <tr>
                      <th className="px-2.5 py-2 text-left font-semibold">#</th>
                      <th className="px-2.5 py-2 text-left font-semibold">Status</th>
                      {schema.headers.map((h) => (
                        <th key={h} className="px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                      <th className="px-2.5 py-2 text-right font-semibold">Drop</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {editableRows.map((row) => (
                      <tr
                        key={row.id}
                        className={row.valid ? "bg-white" : "bg-rose-50/70"}
                      >
                        <td className="px-2.5 py-1.5 font-mono text-slate-400">
                          {row.rowNumber}
                        </td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap">
                          {row.valid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Ready
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                              <AlertCircle className="w-3.5 h-3.5" />
                              {row.errors.join(", ")}
                            </span>
                          )}
                        </td>
                        {schema.headers.map((h) => (
                          <td key={h} className="px-1.5 py-1 min-w-[115px]">
                            <input
                              type="text"
                              value={row.record[h] ?? ""}
                              onChange={(e) =>
                                handleCellEdit(row.id, h, e.target.value)
                              }
                              placeholder={h}
                              className="w-full px-2 py-1 rounded border border-slate-200 focus:border-sunstone-gold focus:outline-none text-xs text-slate-800 bg-white/90"
                            />
                          </td>
                        ))}
                        <td className="px-2.5 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.id)}
                            title="Remove row"
                            className="p-1 rounded text-slate-400 hover:bg-rose-100 hover:text-rose-600 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-500">
            Click any cell to edit extracted values or remove unwanted header/footer lines before saving.
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || extractingPdf || validRows.length === 0}
              onClick={handleSaveImport}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-sunstone-gold hover:bg-sunstone-gold-hover disabled:opacity-50 text-sunstone-navy text-xs font-bold shadow-sm transition"
            >
              <Upload className="w-3.5 h-3.5" />
              {saving
                ? "Importing..."
                : `Import ${validRows.length} ${schema.label} Record${
                    validRows.length === 1 ? "" : "s"
                  }`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
