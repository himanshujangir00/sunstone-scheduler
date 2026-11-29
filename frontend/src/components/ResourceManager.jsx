import React, { useState } from "react";
import {
  Users,
  BookOpen,
  GraduationCap,
  Building2,
  Clock,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  FileSpreadsheet,
  ClipboardList,
  Send,
} from "lucide-react";
import { api } from "../api/client";
import BulkImportModal from "./BulkImportModal";

const RESOURCE_TABS = [
  { id: "faculty", label: "Faculty", icon: Users },
  { id: "subjects", label: "Subjects", icon: BookOpen },
  { id: "batches", label: "Student Batches", icon: GraduationCap },
  { id: "rooms", label: "Rooms & Labs", icon: Building2 },
  { id: "slots", label: "Time Slots", icon: Clock },
];

const QUICK_PASTE_CONFIG = {
  faculty: {
    title: "Paste List & Submit — Teachers",
    placeholder: "Mr. Rajat\nMs. Juhi\nMr. Kratagya",
    helper:
      "Paste teacher names (one per line). Smart defaults auto-fill email, department, 18 hrs/wk, and full-week availability.",
    buttonLabel: "Submit Teachers",
    unitLabel: "teacher",
  },
  subjects: {
    title: "Paste List & Submit — Subjects",
    placeholder: "DSA\nDMS\nLLM\nCSA\nGFCA\nDS Lab",
    helper:
      "Paste subject names (one per line). Names ending in 'Lab' auto-configure as 2-hr continuous Labs; assign faculty & batches inline afterward.",
    buttonLabel: "Submit Subjects",
    unitLabel: "subject",
  },
  batches: {
    title: "Paste List & Submit — Student Batches",
    placeholder: "B.Tech CSE Sem-3\nBCA Sem-3\nMBA Sem-1",
    helper:
      "Paste student batch names (one per line). Program & semester are inferred automatically with default size 60.",
    buttonLabel: "Submit Batches",
    unitLabel: "batch",
  },
  rooms: {
    title: "Paste List & Submit — Rooms & Labs",
    placeholder: "LH-101\nLH-102\nApple Mac Lab\nSeminar Hall",
    helper:
      "Paste room/lab names (one per line). 'Lab' and 'Seminar' rooms auto-configure their type and default capacity.",
    buttonLabel: "Submit Rooms",
    unitLabel: "room",
  },
  slots: {
    title: "Paste List & Submit — Time Slots",
    placeholder: "09:00 - 10:00\n10:00 - 11:00\n01:00 - 02:00 (Lunch)",
    helper:
      "Paste time slot ranges (one per line, e.g. 09:00 - 10:00 or 01:00 - 02:00 (Lunch)). Break/Lunch keywords are detected automatically.",
    buttonLabel: "Submit Time Slots",
    unitLabel: "time slot",
  },
};

function parseQuickPasteItems(rawText, resourceType) {
  const lines = (rawText || "")
    .split(/\r?\n/)
    .map((ln) =>
      ln
        .trim()
        .replace(/^(?:[\u2022\u2023\u25E6\-*]+|\d+[.)])\s+/, "")
        .trim()
    )
    .filter(Boolean);

  return lines.map((line) => {
    const delimiter = line.includes("\t")
      ? "\t"
      : line.includes("|")
      ? "|"
      : line.includes(",")
      ? ","
      : null;

    if (!delimiter) {
      return { name: line };
    }

    const parts = line
      .split(delimiter)
      .map((p) => p.trim())
      .filter((p, idx) => idx === 0 || p !== "");

    if (resourceType === "faculty") {
      return {
        name: parts[0] || "",
        ...(parts[1] ? { email: parts[1] } : {}),
        ...(parts[2] ? { department: parts[2] } : {}),
        ...(parts[3] ? { max_hours_per_week: parts[3] } : {}),
      };
    }
    if (resourceType === "subjects") {
      return {
        name: parts[0] || "",
        ...(parts[1] ? { code: parts[1] } : {}),
        ...(parts[2] ? { faculty_id: parts[2] } : {}),
        ...(parts[3] ? { hours_per_week: parts[3] } : {}),
      };
    }
    if (resourceType === "batches") {
      return {
        name: parts[0] || "",
        ...(parts[1] ? { program: parts[1] } : {}),
        ...(parts[2] ? { semester: parts[2] } : {}),
        ...(parts[3] ? { size: parts[3] } : {}),
      };
    }
    if (resourceType === "slots") {
      // Accepts either "09:00 - 10:00, Break" OR "S1, 09:00 - 10:00"
      const firstLooksLikeId = /^s\d+$/i.test(parts[0] || "") || /^lunch$/i.test(parts[0] || "");
      if (firstLooksLikeId && parts[1]) {
        return {
          id: parts[0],
          label: parts[1],
          ...(parts[2] !== undefined ? { is_break: parts[2] } : {}),
        };
      }
      return {
        label: parts[0] || "",
        ...(parts[1] !== undefined ? { is_break: parts[1] } : {}),
      };
    }
    return {
      name: parts[0] || "",
      ...(parts[1] ? { type: parts[1] } : {}),
      ...(parts[2] ? { capacity: parts[2] } : {}),
      ...(parts[3] ? { building: parts[3] } : {}),
    };
  });
}

function QuickPasteCard({ resourceType, value, onChange, onSubmit, busy }) {
  const cfg = QUICK_PASTE_CONFIG[resourceType];
  const parsedCount = parseQuickPasteItems(value, resourceType).length;

  return (
    <div className="bg-white rounded-xl border-2 border-sunstone-gold/50 p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-xs uppercase tracking-wider text-sunstone-navy flex items-center gap-1.5">
          <ClipboardList className="w-4 h-4 text-sunstone-gold-hover" />
          {cfg.title}
        </h2>
        {parsedCount > 0 && (
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
            {parsedCount} {cfg.unitLabel}
            {parsedCount === 1 ? "" : resourceType === "batches" ? "es" : "s"}
          </span>
        )}
      </div>

      <p className="text-[11px] text-slate-500 leading-relaxed">{cfg.helper}</p>

      <textarea
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={cfg.placeholder}
        className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-sunstone-gold focus:outline-none text-xs font-mono text-slate-800 bg-slate-50"
      />

      <button
        type="button"
        disabled={busy || parsedCount === 0}
        onClick={onSubmit}
        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-sunstone-navy hover:bg-sunstone-navy-light disabled:opacity-50 text-sunstone-gold text-xs font-bold transition shadow-xs"
      >
        <Send className="w-3.5 h-3.5" />
        {cfg.buttonLabel}
        {parsedCount > 0 ? ` (${parsedCount})` : ""}
      </button>
    </div>
  );
}

export default function ResourceManager({ state, onRefresh, notify }) {
  const [subTab, setSubTab] = useState("faculty");
  const [busy, setBusy] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);

  // Independent quick-paste buffers per resource tab
  const [pasteTexts, setPasteTexts] = useState({
    faculty: "",
    subjects: "",
    batches: "",
    rooms: "",
    slots: "",
  });

  // Inline table row editing state: { kind: "faculty"|"subject"|"batch"|"room", data: {...} } | null
  const [inlineEdit, setInlineEdit] = useState(null);

  // Single-item Add forms
  const [facForm, setFacForm] = useState({
    id: "",
    name: "",
    email: "",
    department: "Computer Science",
    designation: "Assistant Professor",
    is_visiting: false,
    max_hours_per_week: 18,
    availability: [],
    expertise_tags_text: "",
  });
  const [availTarget, setAvailTarget] = useState(null); // "form" | "inline" | null

  const [subjForm, setSubjForm] = useState({
    id: "",
    code: "",
    name: "",
    credits: 3,
    hours_per_week: 3,
    is_lab: false,
    department: "Computer Science",
    batch_ids: [],
    faculty_id: "",
    color: "#4f46e5",
  });

  const [batchForm, setBatchForm] = useState({
    id: "",
    name: "",
    program: "B.Tech",
    semester: 3,
    size: 60,
  });

  const [roomForm, setRoomForm] = useState({
    id: "",
    name: "",
    capacity: 60,
    type: "Lecture Hall",
    building: "Sunstone Tech Tower",
    equipment_text: "",
  });

  const [slotForm, setSlotForm] = useState({
    id: "",
    label: "",
    start_time: "09:00",
    end_time: "10:00",
    order: (state.slots?.length || 0) + 1,
    is_break: false,
  });

  const teachingSlots = (state.slots || []).filter((s) => !s.is_break);
  const days = state.days || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  async function handleQuickPasteSubmit(resourceType) {
    const items = parseQuickPasteItems(pasteTexts[resourceType], resourceType);
    if (items.length === 0) return;

    setBusy(true);
    try {
      const res = await api.bulkImportResources({
        resource_type: resourceType,
        items,
        replace_existing: false,
      });
      setPasteTexts((prev) => ({ ...prev, [resourceType]: "" }));
      await onRefresh();
      notify(
        `Saved ${res.imported_count} ${QUICK_PASTE_CONFIG[resourceType].unitLabel}(s) independently.`,
        "success"
      );
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveInlineRow() {
    if (!inlineEdit) return;
    const { kind, data } = inlineEdit;
    setBusy(true);
    try {
      if (kind === "faculty") {
        await api.saveFaculty({
          ...data,
          name: data.name.trim(),
          max_hours_per_week: Number(data.max_hours_per_week) || 18,
          expertise_tags: Array.isArray(data.expertise_tags)
            ? data.expertise_tags
            : String(data.expertise_tags_text || "")
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
        });
      } else if (kind === "subject") {
        await api.saveSubject({
          ...data,
          code: data.code.trim(),
          name: data.name.trim(),
          credits: Number(data.credits) || 3,
          hours_per_week: data.is_lab
            ? Math.max(2, Number(data.hours_per_week) || 2)
            : Number(data.hours_per_week) || 3,
        });
      } else if (kind === "batch") {
        await api.saveBatch({
          ...data,
          name: data.name.trim(),
          program: data.program.trim() || "B.Tech",
          semester: Number(data.semester) || 1,
          size: Number(data.size) || 60,
        });
      } else if (kind === "room") {
        await api.saveRoom({
          ...data,
          name: data.name.trim(),
          capacity: Number(data.capacity) || 60,
          building: data.building.trim() || "Sunstone Tech Tower",
          equipment: String(data.equipment_text || "")
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
        });
      } else if (kind === "slot") {
        const startT = String(data.start_time || "09:00").trim();
        const endT = String(data.end_time || "10:00").trim();
        const label = String(data.label || "").trim() || `${startT} - ${endT}`;
        await api.saveSlot({
          ...data,
          label,
          start_time: startT,
          end_time: endT,
          order: Number(data.order) || 1,
          is_break: Boolean(data.is_break),
        });
      }
      setInlineEdit(null);
      await onRefresh();
      notify("Row updated in database.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveFaculty(e) {
    e.preventDefault();
    if (!facForm.name.trim()) return;
    setBusy(true);
    try {
      const payload = {
        id: facForm.id,
        name: facForm.name.trim(),
        email: facForm.email.trim(),
        department: facForm.department.trim(),
        designation: facForm.designation.trim(),
        is_visiting: facForm.is_visiting,
        max_hours_per_week: Number(facForm.max_hours_per_week) || 18,
        availability: facForm.availability,
        preferred_slots: [],
        expertise_tags: facForm.expertise_tags_text
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      };
      await api.saveFaculty(payload);
      setFacForm({
        id: "",
        name: "",
        email: "",
        department: "Computer Science",
        designation: "Assistant Professor",
        is_visiting: false,
        max_hours_per_week: 18,
        availability: [],
        expertise_tags_text: "",
      });
      await onRefresh();
      notify("Faculty saved successfully.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSubject(e) {
    e.preventDefault();
    if (!subjForm.name.trim() || !subjForm.code.trim()) return;
    setBusy(true);
    try {
      await api.saveSubject({
        ...subjForm,
        credits: Number(subjForm.credits) || 3,
        hours_per_week: subjForm.is_lab
          ? Math.max(2, Number(subjForm.hours_per_week) || 2)
          : Number(subjForm.hours_per_week) || 3,
      });
      setSubjForm({
        id: "",
        code: "",
        name: "",
        credits: 3,
        hours_per_week: 3,
        is_lab: false,
        department: "Computer Science",
        batch_ids: [],
        faculty_id: "",
        color: "#4f46e5",
      });
      await onRefresh();
      notify("Subject saved successfully.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBatch(e) {
    e.preventDefault();
    if (!batchForm.name.trim()) return;
    setBusy(true);
    try {
      await api.saveBatch({
        ...batchForm,
        semester: Number(batchForm.semester) || 1,
        size: Number(batchForm.size) || 60,
      });
      setBatchForm({ id: "", name: "", program: "B.Tech", semester: 3, size: 60 });
      await onRefresh();
      notify("Student batch saved.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveRoom(e) {
    e.preventDefault();
    if (!roomForm.name.trim()) return;
    setBusy(true);
    try {
      await api.saveRoom({
        id: roomForm.id,
        name: roomForm.name.trim(),
        capacity: Number(roomForm.capacity) || 60,
        type: roomForm.type,
        building: roomForm.building.trim(),
        equipment: roomForm.equipment_text
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      });
      setRoomForm({
        id: "",
        name: "",
        capacity: 60,
        type: "Lecture Hall",
        building: "Sunstone Tech Tower",
        equipment_text: "",
      });
      await onRefresh();
      notify("Room saved successfully.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSlot(e) {
    e.preventDefault();
    if (!slotForm.label.trim()) return;
    setBusy(true);
    try {
      await api.saveSlot({
        ...slotForm,
        order: Number(slotForm.order) || 1,
      });
      setSlotForm({
        id: "",
        label: "",
        start_time: "09:00",
        end_time: "10:00",
        order: (state.slots?.length || 0) + 2,
        is_break: false,
      });
      await onRefresh();
      notify("Time slot saved.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(type, id) {
    setBusy(true);
    try {
      if (type === "faculty") await api.deleteFaculty(id);
      if (type === "subject") await api.deleteSubject(id);
      if (type === "batch") await api.deleteBatch(id);
      if (type === "room") await api.deleteRoom(id);
      if (type === "slot") await api.deleteSlot(id);
      if (inlineEdit?.data?.id === id) setInlineEdit(null);
      await onRefresh();
      notify("Resource deleted.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  function getActiveAvailability() {
    if (availTarget === "inline" && inlineEdit?.kind === "faculty") {
      return inlineEdit.data.availability || [];
    }
    return facForm.availability || [];
  }

  function setActiveAvailability(nextAvail) {
    if (availTarget === "inline" && inlineEdit?.kind === "faculty") {
      setInlineEdit((prev) => ({
        ...prev,
        data: { ...prev.data, availability: nextAvail },
      }));
    } else {
      setFacForm((prev) => ({ ...prev, availability: nextAvail }));
    }
  }

  function toggleAvailKey(key) {
    const current = getActiveAvailability();
    const exists = current.includes(key);
    setActiveAvailability(
      exists ? current.filter((k) => k !== key) : [...current, key]
    );
  }

  function toggleSubjectBatch(batchId) {
    setSubjForm((prev) => {
      const exists = prev.batch_ids.includes(batchId);
      return {
        ...prev,
        batch_ids: exists
          ? prev.batch_ids.filter((b) => b !== batchId)
          : [...prev.batch_ids, batchId],
      };
    });
  }

  function toggleInlineSubjectBatch(batchId) {
    if (inlineEdit?.kind !== "subject") return;
    const current = inlineEdit.data.batch_ids || [];
    const exists = current.includes(batchId);
    setInlineEdit((prev) => ({
      ...prev,
      data: {
        ...prev.data,
        batch_ids: exists
          ? current.filter((b) => b !== batchId)
          : [...current, batchId],
      },
    }));
  }

  const facultyMap = Object.fromEntries((state.faculty || []).map((f) => [f.id, f]));
  const batchMap = Object.fromEntries((state.batches || []).map((b) => [b.id, b]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-sunstone-navy">
            Campus Resource Management
          </h1>
          <p className="text-xs text-slate-500">
            Each tab saves independently — paste a list of names to create records fast, or edit any row inline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowBulkImport(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold shadow-xs transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Bulk Import (CSV / PDF)
          </button>

          <div className="flex flex-wrap gap-1.5 bg-slate-200/70 p-1 rounded-xl">
            {RESOURCE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setSubTab(tab.id);
                    setInlineEdit(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    active
                      ? "bg-sunstone-navy text-sunstone-gold shadow-sm"
                      : "text-slate-600 hover:text-sunstone-navy"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ---------------- FACULTY TAB ---------------- */}
      {subTab === "faculty" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4 h-fit">
            <QuickPasteCard
              resourceType="faculty"
              value={pasteTexts.faculty}
              onChange={(val) =>
                setPasteTexts((prev) => ({ ...prev, faculty: val }))
              }
              onSubmit={() => handleQuickPasteSubmit("faculty")}
              busy={busy}
            />

            <form
              onSubmit={handleSaveFaculty}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <h2 className="font-bold text-sm text-slate-900">
                Add Single Faculty Member
              </h2>
              <input
                type="text"
                placeholder="Full Name (e.g. Prof. Aarav Sharma)"
                value={facForm.name}
                onChange={(e) => setFacForm({ ...facForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                required
              />
              <input
                type="email"
                placeholder="Email (e.g. aarav@sunstone.edu.in)"
                value={facForm.email}
                onChange={(e) => setFacForm({ ...facForm, email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Department"
                  value={facForm.department}
                  onChange={(e) =>
                    setFacForm({ ...facForm, department: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  max={40}
                  placeholder="Max Hrs/Wk"
                  value={facForm.max_hours_per_week}
                  onChange={(e) =>
                    setFacForm({ ...facForm, max_hours_per_week: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <input
                type="text"
                placeholder="Expertise tags (comma-separated: DSA, Python)"
                value={facForm.expertise_tags_text}
                onChange={(e) =>
                  setFacForm({ ...facForm, expertise_tags_text: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={facForm.is_visiting}
                  onChange={(e) =>
                    setFacForm({ ...facForm, is_visiting: e.target.checked })
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                Visiting / Constrained-Window Faculty
              </label>

              <button
                type="button"
                onClick={() => setAvailTarget("form")}
                className="w-full px-3 py-2 rounded-lg border border-sunstone-navy/20 bg-sunstone-navy/5 hover:bg-sunstone-navy/10 text-sunstone-navy text-xs font-semibold transition"
              >
                Configure Availability Matrix (
                {facForm.availability.length === 0
                  ? "All Slots"
                  : `${facForm.availability.length} slots`}
                )
              </button>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Faculty
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden h-fit">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Faculty &amp; Email</th>
                    <th className="text-left px-4 py-3">Department</th>
                    <th className="text-left px-4 py-3">Availability</th>
                    <th className="text-center px-4 py-3">Max Hrs</th>
                    <th className="text-right px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(state.faculty || []).map((f) => {
                    const isEditing =
                      inlineEdit?.kind === "faculty" && inlineEdit.data.id === f.id;

                    if (isEditing) {
                      const d = inlineEdit.data;
                      return (
                        <tr key={f.id} className="bg-amber-50/40">
                          <td className="px-3 py-2.5 space-y-1.5">
                            <input
                              type="text"
                              value={d.name}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, name: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-semibold bg-white"
                            />
                            <input
                              type="email"
                              value={d.email}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, email: e.target.value },
                                })
                              }
                              placeholder="Email"
                              className="w-full px-2 py-1 rounded border border-slate-300 text-[11px] bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5 space-y-1.5">
                            <input
                              type="text"
                              value={d.department}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, department: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                            />
                            <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                              <input
                                type="checkbox"
                                checked={Boolean(d.is_visiting)}
                                onChange={(e) =>
                                  setInlineEdit({
                                    ...inlineEdit,
                                    data: { ...d, is_visiting: e.target.checked },
                                  })
                                }
                              />
                              Visiting
                            </label>
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => setAvailTarget("inline")}
                              className="px-2.5 py-1 rounded border border-sunstone-navy/30 bg-white text-[11px] font-semibold text-sunstone-navy"
                            >
                              {d.availability?.length
                                ? `${d.availability.length} slots`
                                : "Full Week"}
                            </button>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <input
                              type="number"
                              min={1}
                              max={60}
                              value={d.max_hours_per_week}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: {
                                    ...d,
                                    max_hours_per_week: e.target.value,
                                  },
                                })
                              }
                              className="w-16 px-2 py-1 rounded border border-slate-300 text-xs text-center bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleSaveInlineRow}
                              className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-500"
                              title="Save row"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEdit(null)}
                              className="p-1.5 rounded-md bg-slate-200 text-slate-700 hover:bg-slate-300"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={f.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            {f.name}
                            {f.is_visiting && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                                Visiting
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {f.email || f.expertise_tags?.slice(0, 3).join(", ")}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{f.department}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {f.availability?.length
                            ? `${f.availability.length} slots`
                            : "Full Week"}
                        </td>
                        <td className="px-4 py-3 text-center font-semibold">
                          {f.max_hours_per_week}h
                        </td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          <button
                            onClick={() =>
                              setInlineEdit({
                                kind: "faculty",
                                data: {
                                  ...f,
                                  expertise_tags_text: (f.expertise_tags || []).join(", "),
                                },
                              })
                            }
                            className="p-1.5 rounded-md text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                            title="Edit inline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete("faculty", f.id)}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- SUBJECTS TAB ---------------- */}
      {subTab === "subjects" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4 h-fit">
            <QuickPasteCard
              resourceType="subjects"
              value={pasteTexts.subjects}
              onChange={(val) =>
                setPasteTexts((prev) => ({ ...prev, subjects: val }))
              }
              onSubmit={() => handleQuickPasteSubmit("subjects")}
              busy={busy}
            />

            <form
              onSubmit={handleSaveSubject}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <h2 className="font-bold text-sm text-slate-900">
                Add Single Subject
              </h2>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Code (CS301)"
                  value={subjForm.code}
                  onChange={(e) => setSubjForm({ ...subjForm, code: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  required
                />
                <input
                  type="text"
                  placeholder="Subject Name"
                  value={subjForm.name}
                  onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })}
                  className="col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2 items-center">
                <div>
                  <label className="text-[10px] font-semibold text-slate-500 block">
                    Credits
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={subjForm.credits}
                    onChange={(e) =>
                      setSubjForm({ ...subjForm, credits: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-500 block">
                    Hrs / Week
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={subjForm.hours_per_week}
                    onChange={(e) =>
                      setSubjForm({ ...subjForm, hours_per_week: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-500 block">
                    Card Color
                  </label>
                  <input
                    type="color"
                    value={subjForm.color}
                    onChange={(e) => setSubjForm({ ...subjForm, color: e.target.value })}
                    className="w-full h-8 rounded-lg border border-slate-300 cursor-pointer"
                  />
                </div>
              </div>

              <select
                value={subjForm.faculty_id}
                onChange={(e) =>
                  setSubjForm({ ...subjForm, faculty_id: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="">Assign Faculty (Optional)...</option>
                {(state.faculty || []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.department})
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subjForm.is_lab}
                  onChange={(e) =>
                    setSubjForm({
                      ...subjForm,
                      is_lab: e.target.checked,
                      hours_per_week: e.target.checked ? 2 : 3,
                    })
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                2-Hour Continuous Lab Session (Requires Lab Room)
              </label>

              <div>
                <div className="text-[11px] font-semibold text-slate-600 mb-1.5">
                  Target Student Batches:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(state.batches || []).map((b) => {
                    const selected = subjForm.batch_ids.includes(b.id);
                    return (
                      <button
                        type="button"
                        key={b.id}
                        onClick={() => toggleSubjectBatch(b.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                          selected
                            ? "bg-sunstone-navy text-sunstone-gold border-sunstone-navy"
                            : "bg-slate-50 text-slate-600 border-slate-300"
                        }`}
                      >
                        {b.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Subject
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden h-fit">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Subject</th>
                    <th className="text-left px-4 py-3">Type</th>
                    <th className="text-left px-4 py-3">Faculty</th>
                    <th className="text-left px-4 py-3">Batches</th>
                    <th className="text-right px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(state.subjects || []).map((s) => {
                    const isEditing =
                      inlineEdit?.kind === "subject" && inlineEdit.data.id === s.id;

                    if (isEditing) {
                      const d = inlineEdit.data;
                      return (
                        <tr key={s.id} className="bg-amber-50/40">
                          <td className="px-3 py-2.5 space-y-1.5">
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={d.code}
                                onChange={(e) =>
                                  setInlineEdit({
                                    ...inlineEdit,
                                    data: { ...d, code: e.target.value },
                                  })
                                }
                                placeholder="Code"
                                className="w-20 px-2 py-1 rounded border border-slate-300 text-xs bg-white font-mono"
                              />
                              <input
                                type="text"
                                value={d.name}
                                onChange={(e) =>
                                  setInlineEdit({
                                    ...inlineEdit,
                                    data: { ...d, name: e.target.value },
                                  })
                                }
                                placeholder="Subject Name"
                                className="flex-1 px-2 py-1 rounded border border-slate-300 text-xs font-semibold bg-white"
                              />
                            </div>
                            <div className="flex items-center gap-2 text-[11px]">
                              <label className="text-slate-500">Hrs/wk:</label>
                              <input
                                type="number"
                                min={1}
                                max={8}
                                value={d.hours_per_week}
                                onChange={(e) =>
                                  setInlineEdit({
                                    ...inlineEdit,
                                    data: { ...d, hours_per_week: e.target.value },
                                  })
                                }
                                className="w-14 px-1.5 py-0.5 rounded border border-slate-300 bg-white"
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                              <input
                                type="checkbox"
                                checked={Boolean(d.is_lab)}
                                onChange={(e) =>
                                  setInlineEdit({
                                    ...inlineEdit,
                                    data: {
                                      ...d,
                                      is_lab: e.target.checked,
                                      hours_per_week: e.target.checked ? 2 : 3,
                                    },
                                  })
                                }
                              />
                              2-hr Lab
                            </label>
                          </td>
                          <td className="px-3 py-2.5">
                            <select
                              value={d.faculty_id || ""}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, faculty_id: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                            >
                              <option value="">Unassigned</option>
                              {(state.faculty || []).map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap gap-1">
                              {(state.batches || []).map((b) => {
                                const selected = (d.batch_ids || []).includes(b.id);
                                return (
                                  <button
                                    type="button"
                                    key={b.id}
                                    onClick={() => toggleInlineSubjectBatch(b.id)}
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                      selected
                                        ? "bg-sunstone-navy text-sunstone-gold border-sunstone-navy"
                                        : "bg-white text-slate-500 border-slate-300"
                                    }`}
                                  >
                                    {b.name}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleSaveInlineRow}
                              className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-500"
                              title="Save row"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEdit(null)}
                              className="p-1.5 rounded-md bg-slate-200 text-slate-700 hover:bg-slate-300"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={s.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: s.color }}
                            />
                            <div>
                              <div className="font-semibold text-slate-900">
                                {s.code} • {s.name}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {s.credits} credits • {s.hours_per_week} hrs/wk
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              s.is_lab
                                ? "bg-teal-100 text-teal-800"
                                : "bg-indigo-50 text-indigo-700"
                            }`}
                          >
                            {s.is_lab ? "2-hr Lab" : "Theory"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {facultyMap[s.faculty_id]?.name || (
                            <span className="text-amber-600 italic">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {(s.batch_ids || []).length > 0
                            ? s.batch_ids
                                .map((bid) => batchMap[bid]?.name || bid)
                                .join(", ")
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          <button
                            onClick={() => setInlineEdit({ kind: "subject", data: { ...s } })}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                            title="Edit inline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete("subject", s.id)}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- BATCHES TAB ---------------- */}
      {subTab === "batches" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4 h-fit">
            <QuickPasteCard
              resourceType="batches"
              value={pasteTexts.batches}
              onChange={(val) =>
                setPasteTexts((prev) => ({ ...prev, batches: val }))
              }
              onSubmit={() => handleQuickPasteSubmit("batches")}
              busy={busy}
            />

            <form
              onSubmit={handleSaveBatch}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <h2 className="font-bold text-sm text-slate-900">
                Add Single Student Batch
              </h2>
              <input
                type="text"
                placeholder="Batch Name (e.g. B.Tech CSE Sem-3)"
                value={batchForm.name}
                onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                required
              />
              <input
                type="text"
                placeholder="Program (e.g. B.Tech CSE)"
                value={batchForm.program}
                onChange={(e) =>
                  setBatchForm({ ...batchForm, program: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  min={1}
                  max={10}
                  placeholder="Semester"
                  value={batchForm.semester}
                  onChange={(e) =>
                    setBatchForm({ ...batchForm, semester: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="number"
                  min={5}
                  max={200}
                  placeholder="Student Count"
                  value={batchForm.size}
                  onChange={(e) => setBatchForm({ ...batchForm, size: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Batch
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden h-fit">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Batch Name</th>
                    <th className="text-left px-4 py-3">Program</th>
                    <th className="text-center px-4 py-3">Semester</th>
                    <th className="text-center px-4 py-3">Students</th>
                    <th className="text-right px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(state.batches || []).map((b) => {
                    const isEditing =
                      inlineEdit?.kind === "batch" && inlineEdit.data.id === b.id;

                    if (isEditing) {
                      const d = inlineEdit.data;
                      return (
                        <tr key={b.id} className="bg-amber-50/40">
                          <td className="px-3 py-2.5">
                            <input
                              type="text"
                              value={d.name}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, name: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-semibold bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="text"
                              value={d.program}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, program: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={d.semester}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, semester: e.target.value },
                                })
                              }
                              className="w-16 px-2 py-1 rounded border border-slate-300 text-xs text-center bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <input
                              type="number"
                              min={1}
                              max={300}
                              value={d.size}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, size: e.target.value },
                                })
                              }
                              className="w-16 px-2 py-1 rounded border border-slate-300 text-xs text-center bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleSaveInlineRow}
                              className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-500"
                              title="Save row"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEdit(null)}
                              className="p-1.5 rounded-md bg-slate-200 text-slate-700 hover:bg-slate-300"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={b.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {b.name}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{b.program}</td>
                        <td className="px-4 py-3 text-center text-slate-700">
                          Sem {b.semester}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">
                            {b.size}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          <button
                            onClick={() => setInlineEdit({ kind: "batch", data: { ...b } })}
                            className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600"
                            title="Edit inline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete("batch", b.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- ROOMS TAB ---------------- */}
      {subTab === "rooms" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4 h-fit">
            <QuickPasteCard
              resourceType="rooms"
              value={pasteTexts.rooms}
              onChange={(val) =>
                setPasteTexts((prev) => ({ ...prev, rooms: val }))
              }
              onSubmit={() => handleQuickPasteSubmit("rooms")}
              busy={busy}
            />

            <form
              onSubmit={handleSaveRoom}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <h2 className="font-bold text-sm text-slate-900">
                Add Single Room / Lab
              </h2>
              <input
                type="text"
                placeholder="Room Name (e.g. LH-101, Cloud & AI Lab)"
                value={roomForm.name}
                onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                required
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={roomForm.type}
                  onChange={(e) => setRoomForm({ ...roomForm, type: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="Lecture Hall">Lecture Hall</option>
                  <option value="Lab">Lab</option>
                  <option value="Seminar Hall">Seminar Hall</option>
                </select>
                <input
                  type="number"
                  min={10}
                  max={300}
                  placeholder="Capacity"
                  value={roomForm.capacity}
                  onChange={(e) =>
                    setRoomForm({ ...roomForm, capacity: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <input
                type="text"
                placeholder="Building / Wing"
                value={roomForm.building}
                onChange={(e) =>
                  setRoomForm({ ...roomForm, building: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="text"
                placeholder="Equipment (comma-separated)"
                value={roomForm.equipment_text}
                onChange={(e) =>
                  setRoomForm({ ...roomForm, equipment_text: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Room
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden h-fit">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Room / Lab</th>
                    <th className="text-left px-4 py-3">Type</th>
                    <th className="text-center px-4 py-3">Capacity</th>
                    <th className="text-left px-4 py-3">Building</th>
                    <th className="text-right px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(state.rooms || []).map((r) => {
                    const isEditing =
                      inlineEdit?.kind === "room" && inlineEdit.data.id === r.id;

                    if (isEditing) {
                      const d = inlineEdit.data;
                      return (
                        <tr key={r.id} className="bg-amber-50/40">
                          <td className="px-3 py-2.5 space-y-1.5">
                            <input
                              type="text"
                              value={d.name}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, name: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-semibold bg-white"
                            />
                            <input
                              type="text"
                              value={d.equipment_text}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, equipment_text: e.target.value },
                                })
                              }
                              placeholder="Equipment"
                              className="w-full px-2 py-1 rounded border border-slate-300 text-[11px] bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <select
                              value={d.type}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, type: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                            >
                              <option value="Lecture Hall">Lecture Hall</option>
                              <option value="Lab">Lab</option>
                              <option value="Seminar Hall">Seminar Hall</option>
                            </select>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <input
                              type="number"
                              min={1}
                              max={500}
                              value={d.capacity}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, capacity: e.target.value },
                                })
                              }
                              className="w-16 px-2 py-1 rounded border border-slate-300 text-xs text-center bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="text"
                              value={d.building}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, building: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 rounded border border-slate-300 text-xs bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleSaveInlineRow}
                              className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-500"
                              title="Save row"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEdit(null)}
                              className="p-1.5 rounded-md bg-slate-200 text-slate-700 hover:bg-slate-300"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{r.name}</div>
                          {r.equipment?.length > 0 && (
                            <div className="text-[11px] text-slate-400">
                              {r.equipment.join(" • ")}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              r.type === "Lab"
                                ? "bg-teal-100 text-teal-800"
                                : r.type === "Seminar Hall"
                                ? "bg-purple-100 text-purple-800"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {r.type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center font-semibold">
                          {r.capacity}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{r.building}</td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          <button
                            onClick={() =>
                              setInlineEdit({
                                kind: "room",
                                data: {
                                  ...r,
                                  equipment_text: (r.equipment || []).join(", "),
                                },
                              })
                            }
                            className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600"
                            title="Edit inline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete("room", r.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- TIME SLOTS TAB ---------------- */}
      {subTab === "slots" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4 h-fit">
            <QuickPasteCard
              resourceType="slots"
              value={pasteTexts.slots}
              onChange={(val) =>
                setPasteTexts((prev) => ({ ...prev, slots: val }))
              }
              onSubmit={() => handleQuickPasteSubmit("slots")}
              busy={busy}
            />

            <form
              onSubmit={handleSaveSlot}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <h2 className="font-bold text-sm text-slate-900">
                Add Single Time Slot
              </h2>
              <input
                type="text"
                placeholder="Label (e.g. 09:00 - 10:00)"
                value={slotForm.label}
                onChange={(e) => setSlotForm({ ...slotForm, label: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                required
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Start (09:00)"
                  value={slotForm.start_time}
                  onChange={(e) =>
                    setSlotForm({ ...slotForm, start_time: e.target.value })
                  }
                  className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="text"
                  placeholder="End (10:00)"
                  value={slotForm.end_time}
                  onChange={(e) =>
                    setSlotForm({ ...slotForm, end_time: e.target.value })
                  }
                  className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Order"
                  value={slotForm.order}
                  onChange={(e) =>
                    setSlotForm({ ...slotForm, order: e.target.value })
                  }
                  className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={slotForm.is_break}
                  onChange={(e) =>
                    setSlotForm({ ...slotForm, is_break: e.target.checked })
                  }
                  className="rounded border-slate-300 text-indigo-600"
                />
                Mark as Break / Lunch Period (Blocked from scheduling)
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Slot
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden h-fit">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Order</th>
                    <th className="text-left px-4 py-3">Slot ID</th>
                    <th className="text-left px-4 py-3">Label &amp; Timings</th>
                    <th className="text-left px-4 py-3">Type</th>
                    <th className="text-right px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(state.slots || []).map((sl) => {
                    const isEditing =
                      inlineEdit?.kind === "slot" && inlineEdit.data.id === sl.id;

                    if (isEditing) {
                      const d = inlineEdit.data;
                      return (
                        <tr key={sl.id} className="bg-amber-50/40">
                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min={1}
                              value={d.order}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, order: e.target.value },
                                })
                              }
                              className="w-14 px-2 py-1 rounded border border-slate-300 text-xs font-mono bg-white"
                            />
                          </td>
                          <td className="px-3 py-2.5 font-bold text-sunstone-navy">
                            {sl.id}
                          </td>
                          <td className="px-3 py-2.5 space-y-1.5">
                            <input
                              type="text"
                              value={d.label}
                              onChange={(e) =>
                                setInlineEdit({
                                  ...inlineEdit,
                                  data: { ...d, label: e.target.value },
                                })
                              }
                              placeholder="Label (e.g. 09:00 - 10:00)"
                              className="w-full px-2 py-1 rounded border border-slate-300 text-xs font-semibold bg-white"
                            />
                            <div className="flex items-center gap-1.5 text-[11px]">
                              <input
                                type="text"
                                value={d.start_time}
                                onChange={(e) => {
                                  const nextStart = e.target.value;
                                  const prevAuto = `${d.start_time} - ${d.end_time}`;
                                  setInlineEdit({
                                    ...inlineEdit,
                                    data: {
                                      ...d,
                                      start_time: nextStart,
                                      label:
                                        d.label === prevAuto
                                          ? `${nextStart} - ${d.end_time}`
                                          : d.label,
                                    },
                                  });
                                }}
                                placeholder="Start (09:00)"
                                className="w-20 px-2 py-0.5 rounded border border-slate-300 bg-white font-mono"
                              />
                              <span className="text-slate-400">to</span>
                              <input
                                type="text"
                                value={d.end_time}
                                onChange={(e) => {
                                  const nextEnd = e.target.value;
                                  const prevAuto = `${d.start_time} - ${d.end_time}`;
                                  setInlineEdit({
                                    ...inlineEdit,
                                    data: {
                                      ...d,
                                      end_time: nextEnd,
                                      label:
                                        d.label === prevAuto
                                          ? `${d.start_time} - ${nextEnd}`
                                          : d.label,
                                    },
                                  });
                                }}
                                placeholder="End (10:00)"
                                className="w-20 px-2 py-0.5 rounded border border-slate-300 bg-white font-mono"
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(d.is_break)}
                                onChange={(e) =>
                                  setInlineEdit({
                                    ...inlineEdit,
                                    data: { ...d, is_break: e.target.checked },
                                  })
                                }
                              />
                              Lunch / Break
                            </label>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={handleSaveInlineRow}
                              className="p-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-500"
                              title="Save row"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInlineEdit(null)}
                              className="p-1.5 rounded-md bg-slate-200 text-slate-700 hover:bg-slate-300"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={sl.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 font-mono text-slate-500">#{sl.order}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{sl.id}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{sl.label}</div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {sl.start_time} – {sl.end_time}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              sl.is_break
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {sl.is_break ? "Lunch / Break" : "Teaching Slot"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                          <button
                            onClick={() => setInlineEdit({ kind: "slot", data: { ...sl } })}
                            className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600"
                            title="Edit inline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete("slot", sl.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Faculty Availability Matrix Modal */}
      {availTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Faculty Availability Matrix
                </h3>
                <p className="text-xs text-slate-500">
                  Click cells to mark available slots. Leave empty to allow all teaching slots.
                </p>
              </div>
              <button
                onClick={() => setAvailTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-separate border-spacing-1">
                <thead>
                  <tr>
                    <th className="text-left p-2 text-slate-500">Time Slot</th>
                    {days.map((d) => (
                      <th key={d} className="text-center p-2 text-slate-700">
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {teachingSlots.map((sl) => (
                    <tr key={sl.id}>
                      <td className="p-2 font-medium text-slate-700 whitespace-nowrap">
                        {sl.label}
                      </td>
                      {days.map((d) => {
                        const key = `${d}:${sl.id}`;
                        const active = getActiveAvailability().includes(key);
                        return (
                          <td key={key} className="text-center">
                            <button
                              type="button"
                              onClick={() => toggleAvailKey(key)}
                              className={`w-full py-2 rounded-lg font-semibold border transition flex items-center justify-center ${
                                active
                                  ? "bg-emerald-500 text-white border-emerald-600"
                                  : "bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100"
                              }`}
                            >
                              {active ? <Check className="w-3.5 h-3.5" /> : "—"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveAvailability([])}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear (Allow Full Week)
              </button>
              <button
                type="button"
                onClick={() => setAvailTarget(null)}
                className="px-4 py-2 rounded-lg bg-sunstone-navy hover:bg-sunstone-navy-light text-sunstone-gold text-xs font-bold transition"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <BulkImportModal
        isOpen={showBulkImport}
        onClose={() => setShowBulkImport(false)}
        initialResourceType={
          subTab === "rooms" || subTab === "batches" ? subTab : "faculty"
        }
        onSuccess={onRefresh}
        notify={notify}
      />
    </div>
  );
}
