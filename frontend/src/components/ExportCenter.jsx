import React, { useMemo, useState } from "react";
import {
  FileText,
  FileSpreadsheet,
  CalendarPlus,
  Download,
  CheckCircle2,
} from "lucide-react";
import {
  exportTimetableExcel,
  exportTimetableICS,
  exportTimetablePDF,
} from "../utils/exporters";

export default function ExportCenter({ state, notify }) {
  const [filterType, setFilterType] = useState("all");
  const [filterId, setFilterId] = useState("");

  const maps = useMemo(
    () => ({
      faculty: Object.fromEntries((state.faculty || []).map((f) => [f.id, f])),
      subjects: Object.fromEntries((state.subjects || []).map((s) => [s.id, s])),
      batches: Object.fromEntries((state.batches || []).map((b) => [b.id, b])),
      rooms: Object.fromEntries((state.rooms || []).map((r) => [r.id, r])),
      slots: Object.fromEntries((state.slots || []).map((s) => [s.id, s])),
    }),
    [state]
  );

  const filterOptions = useMemo(() => {
    if (filterType === "batch") return state.batches || [];
    if (filterType === "faculty") return state.faculty || [];
    if (filterType === "room") return state.rooms || [];
    return [];
  }, [filterType, state]);

  const effectiveFilterId = useMemo(() => {
    if (filterType === "all") return "";
    return filterOptions.some((o) => o.id === filterId)
      ? filterId
      : filterOptions[0]?.id || "";
  }, [filterType, filterOptions, filterId]);

  const filteredEntries = useMemo(() => {
    const all = state.entries || [];
    if (filterType === "batch" && effectiveFilterId)
      return all.filter((e) => e.batch_id === effectiveFilterId);
    if (filterType === "faculty" && effectiveFilterId)
      return all.filter((e) => e.faculty_id === effectiveFilterId);
    if (filterType === "room" && effectiveFilterId)
      return all.filter((e) => e.room_id === effectiveFilterId);
    return all;
  }, [state.entries, filterType, effectiveFilterId]);

  const filterLabel = useMemo(() => {
    if (filterType === "all") return "Master Campus Timetable";
    const found = filterOptions.find((o) => o.id === effectiveFilterId);
    return found ? `${filterType.toUpperCase()} — ${found.name}` : "Timetable";
  }, [filterType, filterOptions, effectiveFilterId]);

  const days = state.days || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const slots = state.slots || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-sunstone-navy">Multi-Format Export Center</h1>
        <p className="text-xs text-slate-500">
          Export master or filtered timetables as print-ready PDF, multi-sheet Excel (.xlsx),
          or RFC-5545 recurring `.ics` calendar feeds.
        </p>
      </div>

      {/* Scope Selector */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Export Scope
            </label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
            >
              <option value="all">Master Campus Timetable (All Batches)</option>
              <option value="batch">Filter by Student Batch</option>
              <option value="faculty">Filter by Faculty Member</option>
              <option value="room">Filter by Classroom / Lab</option>
            </select>
          </div>

          {filterType !== "all" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Select {filterType.charAt(0).toUpperCase() + filterType.slice(1)}
              </label>
              <select
                value={effectiveFilterId}
                onChange={(e) => setFilterId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold min-w-[220px]"
              >
                {filterOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="ml-auto flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200 font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            {filteredEntries.length} classes ready to export
          </div>
        </div>
      </div>

      {/* 3 Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <h2 className="font-bold text-base text-slate-900">
              Formatted PDF Schedule
            </h2>
            <p className="text-xs text-slate-500">
              Landscape A4 campus timetable table generated with{" "}
              <code className="text-slate-700">jspdf</code> and{" "}
              <code className="text-slate-700">jspdf-autotable</code>.
            </p>
          </div>
          <button
            onClick={() => {
              exportTimetablePDF({
                entries: filteredEntries,
                days,
                slots,
                maps,
                filterLabel,
              });
              notify("PDF timetable downloaded.", "success");
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition"
          >
            <Download className="w-4 h-4" />
            Download PDF
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <h2 className="font-bold text-base text-slate-900">
              Excel Workbook (.xlsx)
            </h2>
            <p className="text-xs text-slate-500">
              Includes both a Visual Grid sheet and a structured Session List sheet
              powered by <code className="text-slate-700">xlsx</code>.
            </p>
          </div>
          <button
            onClick={() => {
              exportTimetableExcel({
                entries: filteredEntries,
                days,
                slots,
                maps,
                filterLabel,
              });
              notify("Excel workbook (.xlsx) downloaded.", "success");
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
          >
            <Download className="w-4 h-4" />
            Download .XLSX
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-2">
            <div className="w-11 h-11 rounded-xl bg-sunstone-navy text-sunstone-gold flex items-center justify-center">
              <CalendarPlus className="w-6 h-6" />
            </div>
            <h2 className="font-bold text-base text-sunstone-navy">
              Calendar Feed (.ics)
            </h2>
            <p className="text-xs text-slate-500">
              Import directly into Google Calendar, Outlook, or Apple Calendar with
              16-week recurring <code className="text-slate-700">RRULE</code> events.
            </p>
          </div>
          <button
            onClick={() =>
              exportTimetableICS({
                filterType,
                filterId: effectiveFilterId,
                filterLabel,
              })
                .then(() => notify("Calendar .ics file downloaded.", "success"))
                .catch((err) => notify(err.message, "error"))
            }
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sunstone-navy hover:bg-sunstone-navy-light text-sunstone-gold text-xs font-bold transition"
          >
            <Download className="w-4 h-4" />
            Download .ICS
          </button>
        </div>
      </div>
    </div>
  );
}
