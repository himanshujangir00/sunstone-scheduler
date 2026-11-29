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

export default function ResourceManager({ state, onRefresh, notify }) {
  const [subTab, setSubTab] = useState("faculty");
  const [busy, setBusy] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);

  // Faculty state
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
  const [showAvailModal, setShowAvailModal] = useState(false);

  // Subject state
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

  // Batch state
  const [batchForm, setBatchForm] = useState({
    id: "",
    name: "",
    program: "B.Tech",
    semester: 3,
    size: 60,
  });

  // Room state
  const [roomForm, setRoomForm] = useState({
    id: "",
    name: "",
    capacity: 60,
    type: "Lecture Hall",
    building: "Sunstone Tech Tower",
    equipment_text: "",
  });

  // Slot state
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
      await onRefresh();
      notify("Resource deleted.", "success");
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  function toggleAvailKey(key) {
    setFacForm((prev) => {
      const exists = prev.availability.includes(key);
      return {
        ...prev,
        availability: exists
          ? prev.availability.filter((k) => k !== key)
          : [...prev.availability, key],
      };
    });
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
            Manage faculty availability matrices, theory/lab subjects, batches, rooms, and time slots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowBulkImport(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold shadow-xs transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Bulk Import
          </button>

          <div className="flex flex-wrap gap-1.5 bg-slate-200/70 p-1 rounded-xl">
            {RESOURCE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setSubTab(tab.id)}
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
          <form
            onSubmit={handleSaveFaculty}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3.5 h-fit"
          >
            <h2 className="font-bold text-sm text-slate-900">
              {facForm.id ? "Edit Faculty" : "Add Faculty Member"}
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
              placeholder="Expertise tags (comma-separated: DSA, Python, AI)"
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
              onClick={() => setShowAvailModal(true)}
              className="w-full px-3 py-2 rounded-lg border border-sunstone-navy/20 bg-sunstone-navy/5 hover:bg-sunstone-navy/10 text-sunstone-navy text-xs font-semibold transition"
            >
              Configure Availability Matrix (
              {facForm.availability.length === 0
                ? "All Slots"
                : `${facForm.availability.length} slots selected`}
              )
            </button>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                {facForm.id ? "Update" : "Add Faculty"}
              </button>
              {facForm.id && (
                <button
                  type="button"
                  onClick={() =>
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
                    })
                  }
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Faculty</th>
                    <th className="text-left px-4 py-3">Department</th>
                    <th className="text-left px-4 py-3">Availability</th>
                    <th className="text-center px-4 py-3">Max Hrs</th>
                    <th className="text-right px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(state.faculty || []).map((f) => (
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
                          {f.expertise_tags?.slice(0, 3).join(", ") || f.email}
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
                      <td className="px-4 py-3 text-right space-x-1">
                        <button
                          onClick={() =>
                            setFacForm({
                              ...f,
                              expertise_tags_text: (f.expertise_tags || []).join(", "),
                            })
                          }
                          className="p-1.5 rounded-md text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                          title="Edit"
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
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- SUBJECTS TAB ---------------- */}
      {subTab === "subjects" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSubject}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3.5 h-fit"
          >
            <h2 className="font-bold text-sm text-slate-900">
              {subjForm.id ? "Edit Subject" : "Add Subject"}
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
              required
            >
              <option value="">Select Assigned Faculty...</option>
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
              {subjForm.id ? "Update Subject" : "Add Subject"}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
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
                  {(state.subjects || []).map((s) => (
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
                        {facultyMap[s.faculty_id]?.name || s.faculty_id}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {(s.batch_ids || [])
                          .map((bid) => batchMap[bid]?.name || bid)
                          .join(", ")}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <button
                          onClick={() => setSubjForm(s)}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete("subject", s.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- BATCHES TAB ---------------- */}
      {subTab === "batches" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveBatch}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3.5 h-fit"
          >
            <h2 className="font-bold text-sm text-slate-900">
              {batchForm.id ? "Edit Student Batch" : "Add Student Batch"}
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
              {batchForm.id ? "Update Batch" : "Add Batch"}
            </button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 h-fit">
            {(state.batches || []).map((b) => (
              <div
                key={b.id}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-start justify-between"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">{b.name}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {b.program} • Semester {b.semester}
                  </div>
                  <span className="mt-2 inline-block px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                    {b.size} Students
                  </span>
                </div>
                <div className="space-x-1">
                  <button
                    onClick={() => setBatchForm(b)}
                    className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete("batch", b.id)}
                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- ROOMS TAB ---------------- */}
      {subTab === "rooms" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveRoom}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3.5 h-fit"
          >
            <h2 className="font-bold text-sm text-slate-900">
              {roomForm.id ? "Edit Room / Lab" : "Add Room / Lab"}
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
              {roomForm.id ? "Update Room" : "Add Room"}
            </button>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 h-fit">
            {(state.rooms || []).map((r) => (
              <div
                key={r.id}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-start justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">
                      {r.name}
                    </span>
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
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Capacity: <strong>{r.capacity}</strong> • {r.building}
                  </div>
                  {r.equipment?.length > 0 && (
                    <div className="text-[11px] text-slate-400 mt-1">
                      {r.equipment.join(" • ")}
                    </div>
                  )}
                </div>
                <div className="space-x-1">
                  <button
                    onClick={() =>
                      setRoomForm({
                        ...r,
                        equipment_text: (r.equipment || []).join(", "),
                      })
                    }
                    className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete("room", r.id)}
                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- TIME SLOTS TAB ---------------- */}
      {subTab === "slots" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveSlot}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3.5 h-fit"
          >
            <h2 className="font-bold text-sm text-slate-900">
              {slotForm.id ? "Edit Time Slot" : "Add Time Slot"}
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
              {slotForm.id ? "Update Slot" : "Add Slot"}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="text-left px-4 py-3">Order</th>
                  <th className="text-left px-4 py-3">Slot ID</th>
                  <th className="text-left px-4 py-3">Label</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(state.slots || []).map((sl) => (
                  <tr key={sl.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-slate-500">#{sl.order}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{sl.id}</td>
                    <td className="px-4 py-3 text-slate-700">{sl.label}</td>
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
                    <td className="px-4 py-3 text-right space-x-1">
                      <button
                        onClick={() => setSlotForm(sl)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-indigo-600"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete("slot", sl.id)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Faculty Availability Matrix Modal */}
      {showAvailModal && (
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
                onClick={() => setShowAvailModal(false)}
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
                        const active = facForm.availability.includes(key);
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
                onClick={() => setFacForm({ ...facForm, availability: [] })}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear (Allow Full Week)
              </button>
              <button
                type="button"
                onClick={() => setShowAvailModal(false)}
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
