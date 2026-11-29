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

    return {
      rowNumber: rowIdx + 1,
      record,
      valid: errors.length === 0,
      errors,
    };
  });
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
  const [pdfRows, setPdfRows] = useState([]);
  const [pdfExtractedText, setPdfExtractedText] = useState("");
  const [pdfPages, setPdfPages] = useState(0);
  const [showRawPdfText, setShowRawPdfText] = useState(false);
  const [extractingPdf, setExtractingPdf] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  React.useEffect(() => {
    if (isOpen && RESOURCE_SCHEMAS[initialResourceType]) {
      setResourceType(initialResourceType);
    }
  }, [isOpen, initialResourceType]);

  const schema = RESOURCE_SCHEMAS[resourceType];

  const parsedRows = useMemo(() => {
    if (importTab === "csv") {
      return uploadedKind === "pdf"
        ? pdfRows
        : parseTabularText(csvText, resourceType);
    }
    return parseTabularText(pasteText, resourceType);
  }, [importTab, uploadedKind, pdfRows, csvText, pasteText, resourceType]);

  const validRows = useMemo(() => parsedRows.filter((r) => r.valid), [parsedRows]);
  const invalidCount = parsedRows.length - validRows.length;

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
    try {
      const res = await api.parsePdfResources(file, targetType);
      setPdfRows(res.rows || []);
      setPdfExtractedText(res.extracted_text || "");
      setPdfPages(res.pages || 1);
      if ((res.rows || []).length === 0) {
        notify?.(
          "No tabular rows detected in PDF. You can inspect the extracted text or switch to Quick Paste.",
          "error"
        );
      } else {
        notify?.(
          `Extracted ${res.valid_count} valid row(s) from ${file.name} (${res.pages} page${
            res.pages === 1 ? "" : "s"
          }).`,
          "success"
        );
      }
    } catch (err) {
      setPdfRows([]);
      setPdfExtractedText("");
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
      setPdfRows([]);
      setPdfExtractedText("");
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

  function handleMovePdfTextToPaste() {
    setPasteText(pdfExtractedText);
    setImportTab("paste");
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
      setPdfRows([]);
      setPdfExtractedText("");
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
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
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
                Upload .csv or .pdf files, or paste Excel / Google Sheets tables with live validation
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
                Expected Columns:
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
                className="w-full rounded-2xl border-2 border-dashed border-slate-300 hover:border-sunstone-gold bg-slate-50/70 hover:bg-amber-50/30 p-7 text-center transition flex flex-col items-center gap-2 disabled:opacity-60"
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
                    ? "Extracting text and parsing rows from PDF..."
                    : uploadedFilename
                    ? `Selected: ${uploadedFilename}${
                        uploadedKind === "pdf" && pdfPages
                          ? ` (${pdfPages} page${pdfPages === 1 ? "" : "s"})`
                          : ""
                      }`
                    : `Click to choose a .csv or .pdf file for ${schema.label}`}
                </div>
                <p className="text-xs text-slate-500">
                  Supports UTF-8 CSV files and tabular PDF rosters/directories (text extracted on server).
                </p>
              </button>

              {uploadedKind === "pdf" && pdfExtractedText && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setShowRawPdfText((v) => !v)}
                      className="font-semibold text-sunstone-navy hover:text-sunstone-gold-hover underline underline-offset-2"
                    >
                      {showRawPdfText
                        ? "Hide Raw Extracted PDF Text"
                        : "Inspect Raw Extracted PDF Text"}
                    </button>
                    <button
                      type="button"
                      onClick={handleMovePdfTextToPaste}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-sunstone-gold text-sunstone-navy font-semibold"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5 text-sunstone-gold-hover" />
                      Edit Extracted Text in Quick Paste
                    </button>
                  </div>
                  {showRawPdfText && (
                    <pre className="max-h-36 overflow-auto rounded-lg bg-white border border-slate-200 p-2.5 text-[11px] font-mono text-slate-700 whitespace-pre-wrap">
                      {pdfExtractedText}
                    </pre>
                  )}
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

          {/* Live Preview Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-sunstone-navy">
                Live Import Preview ({parsedRows.length} row
                {parsedRows.length === 1 ? "" : "s"})
              </h3>
              {parsedRows.length > 0 && (
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {validRows.length} Valid
                  </span>
                  {invalidCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                      {invalidCount} Invalid
                    </span>
                  )}
                </div>
              )}
            </div>

            {parsedRows.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-400">
                {importTab === "csv"
                  ? "Upload a .csv or .pdf file above to preview records before importing."
                  : "Paste tabular rows above to preview records in real time."}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 overflow-x-auto max-h-60">
                <table className="w-full text-xs">
                  <thead className="bg-sunstone-navy text-white sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold">#</th>
                      <th className="px-3 py-2 text-left font-semibold">Status</th>
                      {schema.headers.map((h) => (
                        <th key={h} className="px-3 py-2 text-left font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.map((row) => (
                      <tr
                        key={row.rowNumber}
                        className={row.valid ? "bg-white" : "bg-rose-50/70"}
                      >
                        <td className="px-3 py-2 font-mono text-slate-400">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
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
                          <td key={h} className="px-3 py-2 text-slate-700 max-w-[180px] truncate">
                            {row.record[h] || "—"}
                          </td>
                        ))}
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
            Matching names/IDs are updated cleanly; new records are appended to PostgreSQL/SQLite.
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
