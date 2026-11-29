import React, { useMemo, useState } from "react";
import {
  GraduationCap,
  Users,
  Building2,
  Search,
  Clock,
  MapPin,
  FlaskConical,
  FileText,
  CalendarPlus,
  QrCode,
  Coffee,
  Radio,
  ArrowRight,
  BookOpen,
} from "lucide-react";
import { exportTimetableICS, exportTimetablePDF } from "../utils/exporters";

const FULL_DAY_NAMES = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
};

function toMinutes(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function ReadOnlyClassCard({ entry, maps, isContinuation = false, isSpanned = false }) {
  const subj = maps.subjects[entry.subject_id];
  const fac = maps.faculty[entry.faculty_id];
  const batch = maps.batches[entry.batch_id];
  const room = maps.rooms[entry.room_id];
  const accent = subj?.color || "#F59E0B";

  return (
    <div
      className={`rounded-xl border p-3 transition-all h-full flex flex-col justify-between ${
        entry.is_lab
          ? "bg-teal-50/60 border-teal-200"
          : "bg-white border-slate-200"
      } ${isContinuation ? "border-dashed opacity-85" : "shadow-xs"}`}
      style={{ borderLeftWidth: "4px", borderLeftColor: accent }}
    >
      <div>
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            {subj?.code || entry.subject_id}
          </span>
          <div className="flex items-center gap-1">
            {entry.is_lab ? (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 text-[9px] font-bold">
                <FlaskConical className="w-2.5 h-2.5" />
                {isSpanned && entry.end_slot_id
                  ? `2-hr Lab (${entry.slot_id}–${entry.end_slot_id})`
                  : isContinuation
                  ? "Lab Pt 2/2"
                  : "2-hr Lab"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[9px] font-semibold">
                <BookOpen className="w-2.5 h-2.5" />
                Theory
              </span>
            )}
            {entry.is_substituted && (
              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-bold">
                Substituted
              </span>
            )}
          </div>
        </div>

        <div className="font-bold text-xs text-sunstone-navy mt-1 leading-snug">
          {subj?.name || entry.subject_id}
        </div>
      </div>

      <div className="mt-2 space-y-1 text-[11px] text-slate-600">
        <div className="font-medium text-slate-700 truncate">
          {fac?.name || entry.faculty_id}
        </div>
        <div className="flex items-center justify-between gap-1 text-[10px]">
          <span className="text-slate-500 truncate">
            {batch?.name || entry.batch_id}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-sunstone-navy text-sunstone-gold font-semibold shrink-0">
            {room?.name || entry.room_id}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function StudentPortalView({
  state,
  selectedBatchId,
  onSelectBatchId,
  onOpenQrModal,
  notify,
}) {
  const [filterType, setFilterType] = useState("batch");
  const [selectedEntityId, setSelectedEntityId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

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

  const days = useMemo(
    () => state.days || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    [state.days]
  );
  const slots = useMemo(
    () => [...(state.slots || [])].sort((a, b) => a.order - b.order),
    [state.slots]
  );

  // Determine active option list based on filterType & searchQuery
  const rawOptions = useMemo(() => {
    if (filterType === "batch") return state.batches || [];
    if (filterType === "faculty") return state.faculty || [];
    return state.rooms || [];
  }, [filterType, state]);

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rawOptions;
    return rawOptions.filter((item) =>
      `${item.name} ${item.program || ""} ${item.department || ""} ${item.type || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [rawOptions, searchQuery]);

  const effectiveId = useMemo(() => {
    if (filterType === "batch") {
      if (selectedBatchId && (state.batches || []).some((b) => b.id === selectedBatchId)) {
        return selectedBatchId;
      }
      return filteredOptions[0]?.id || state.batches?.[0]?.id || "";
    }
    if (selectedEntityId && rawOptions.some((o) => o.id === selectedEntityId)) {
      return selectedEntityId;
    }
    return filteredOptions[0]?.id || rawOptions[0]?.id || "";
  }, [filterType, selectedBatchId, selectedEntityId, filteredOptions, rawOptions, state.batches]);

  function handleSelectionChange(id) {
    if (filterType === "batch") {
      onSelectBatchId(id);
    } else {
      setSelectedEntityId(id);
    }
  }

  const visibleEntries = useMemo(() => {
    const all = state.entries || [];
    if (!effectiveId) return all;
    if (filterType === "batch") return all.filter((e) => e.batch_id === effectiveId);
    if (filterType === "faculty") return all.filter((e) => e.faculty_id === effectiveId);
    return all.filter((e) => e.room_id === effectiveId);
  }, [state.entries, filterType, effectiveId]);

  const activeEntity =
    rawOptions.find((o) => o.id === effectiveId) || filteredOptions[0];
  const filterLabel = activeEntity
    ? `${filterType.toUpperCase()} — ${activeEntity.name}`
    : "Campus Schedule";

  // Today's Live & Upcoming Classes calculation
  const todayBanner = useMemo(() => {
    const dayLookup = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const now = new Date();
    const rawDay = dayLookup[now.getDay()];
    const isSundayFallback = rawDay === "Sun" || !days.includes(rawDay);
    const activeDay = isSundayFallback ? days[0] || "Mon" : rawDay;
    const nowMins = isSundayFallback ? 8 * 60 + 45 : now.getHours() * 60 + now.getMinutes();

    const todaysClasses = visibleEntries
      .filter((e) => e.day === activeDay)
      .map((e) => {
        const startSlot = maps.slots[e.slot_id];
        const endSlot = e.end_slot_id ? maps.slots[e.end_slot_id] : startSlot;
        const startMins = toMinutes(startSlot?.start_time) ?? 0;
        const endMins = toMinutes(endSlot?.end_time) ?? startMins + 60;
        return {
          entry: e,
          startSlot,
          endSlot,
          startMins,
          endMins,
          timeLabel:
            startSlot && endSlot && startSlot.id !== endSlot.id
              ? `${startSlot.start_time} - ${endSlot.end_time}`
              : startSlot?.label || e.slot_id,
        };
      })
      .sort((a, b) => a.startMins - b.startMins);

    const liveClass =
      !isSundayFallback
        ? todaysClasses.find((c) => nowMins >= c.startMins && nowMins < c.endMins) || null
        : null;
    const nextClass =
      todaysClasses.find((c) => c.startMins > nowMins) || null;

    return {
      activeDay,
      isSundayFallback,
      todaysClasses,
      liveClass,
      nextClass,
      featured: liveClass || nextClass || todaysClasses[0] || null,
      statusType: liveClass
        ? "LIVE"
        : nextClass
        ? isSundayFallback
          ? "PREVIEW"
          : "UPCOMING"
        : "DONE",
    };
  }, [visibleEntries, days, maps.slots]);

  return (
    <div className="space-y-6">
      {/* Sunstone Branded Portal Header + Filter Controls */}
      <div className="rounded-2xl bg-gradient-to-r from-sunstone-navy via-sunstone-navy-light to-sunstone-navy p-6 text-white shadow-lg border border-sunstone-gold/30 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sunstone-gold/15 border border-sunstone-gold/40 text-amber-200 text-xs font-semibold">
              <GraduationCap className="w-3.5 h-3.5 text-sunstone-gold" />
              Sunstone Campus • Read-Only Student &amp; Faculty Portal
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              {activeEntity ? activeEntity.name : "Select Your Timetable"}
            </h1>
            <p className="text-xs text-slate-300">
              Live weekly schedule, room locations, 2-hour lab sessions, and instant calendar sync.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                exportTimetablePDF({
                  entries: visibleEntries,
                  days,
                  slots,
                  maps,
                  filterLabel,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition"
            >
              <FileText className="w-4 h-4 text-rose-300" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() =>
                exportTimetableICS({
                  filterType,
                  filterId: effectiveId,
                  filterLabel,
                })
                  .then(() => notify?.("Calendar (.ics) downloaded for Google/Apple Calendar.", "success"))
                  .catch((err) => notify?.(err.message, "error"))
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition"
            >
              <CalendarPlus className="w-4 h-4 text-sky-300" />
              Sync Calendar (.ics)
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenQrModal(filterType === "batch" ? effectiveId : selectedBatchId)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold shadow-sm transition"
            >
              <QrCode className="w-4 h-4" />
              Share Batch QR
            </button>
          </div>
        </div>

        {/* Large Batch / Faculty / Room Picker + Search */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-white/10">
          <div className="md:col-span-4 flex rounded-xl bg-sunstone-navy/80 p-1 border border-white/10">
            {[
              { id: "batch", label: "Batch", icon: GraduationCap },
              { id: "faculty", label: "Faculty", icon: Users },
              { id: "room", label: "Room / Lab", icon: Building2 },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = filterType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setFilterType(opt.id);
                    setSearchQuery("");
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-bold transition ${
                    active
                      ? "bg-sunstone-gold text-sunstone-navy shadow-xs"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="md:col-span-3 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={`Search ${filterType}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-sunstone-navy/80 border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sunstone-gold"
            />
          </div>

          <div className="md:col-span-5">
            <select
              value={effectiveId}
              onChange={(e) => handleSelectionChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white text-sunstone-navy text-sm font-bold border-2 border-sunstone-gold/70 focus:outline-none"
            >
              {filteredOptions.length === 0 ? (
                <option value="">No matching {filterType} found</option>
              ) : (
                filteredOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.size ? ` (${item.size} students)` : ""}
                    {item.department ? ` — ${item.department}` : ""}
                    {item.type ? ` (${item.type})` : ""}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Today's Live & Upcoming Classes Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-sunstone-navy">
            <Radio
              className={`w-4 h-4 ${
                todayBanner.statusType === "LIVE"
                  ? "text-emerald-500 animate-pulse"
                  : "text-sunstone-gold-hover"
              }`}
            />
            <span>
              Today&apos;s Live &amp; Upcoming Classes ({todayBanner.activeDay}
              {todayBanner.isSundayFallback ? " — Monday Preview" : ""})
            </span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            {todayBanner.todaysClasses.length} session(s) on {todayBanner.activeDay}
          </span>
        </div>

        <div className="p-5">
          {todayBanner.featured ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-7 rounded-xl bg-sunstone-navy text-white p-5 border-l-4 border-l-sunstone-gold flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                        todayBanner.statusType === "LIVE"
                          ? "bg-emerald-400 text-sunstone-navy"
                          : todayBanner.statusType === "DONE"
                          ? "bg-slate-700 text-slate-200"
                          : "bg-sunstone-gold text-sunstone-navy"
                      }`}
                    >
                      {todayBanner.statusType === "LIVE"
                        ? "Live Now"
                        : todayBanner.statusType === "PREVIEW"
                        ? "First Class Monday"
                        : todayBanner.statusType === "DONE"
                        ? "Completed Today"
                        : "Up Next"}
                    </span>
                    <span className="text-xs font-semibold text-amber-200">
                      {maps.subjects[todayBanner.featured.entry.subject_id]?.code}
                    </span>
                    {todayBanner.featured.entry.is_lab && (
                      <span className="px-2 py-0.5 rounded bg-teal-500/20 border border-teal-400/40 text-teal-200 text-[10px] font-semibold">
                        2-hr Lab
                      </span>
                    )}
                  </div>
                  <div className="text-lg font-bold">
                    {maps.subjects[todayBanner.featured.entry.subject_id]?.name ||
                      todayBanner.featured.entry.subject_id}
                  </div>
                  <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>
                      Faculty:{" "}
                      <strong className="text-white">
                        {maps.faculty[todayBanner.featured.entry.faculty_id]?.name}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-sunstone-gold" />
                      <strong className="text-sunstone-gold">
                        {maps.rooms[todayBanner.featured.entry.room_id]?.name}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-left sm:text-right bg-sunstone-navy-light px-4 py-3 rounded-xl border border-white/10">
                  <div className="text-[10px] uppercase tracking-wider text-amber-200 font-semibold flex items-center sm:justify-end gap-1">
                    <Clock className="w-3 h-3" />
                    Time Slot
                  </div>
                  <div className="text-sm font-extrabold text-white mt-0.5">
                    {todayBanner.featured.timeLabel}
                  </div>
                </div>
              </div>

              {/* Compact Today's Timeline Pills */}
              <div className="lg:col-span-5 space-y-2">
                <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                  <ArrowRight className="w-3.5 h-3.5 text-sunstone-gold-hover" />
                  Full {todayBanner.activeDay} Schedule
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {todayBanner.todaysClasses.map((c) => {
                    const isFeatured = c.entry.id === todayBanner.featured.entry.id;
                    return (
                      <div
                        key={c.entry.id}
                        className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                          isFeatured
                            ? "bg-amber-50 border-sunstone-gold text-sunstone-navy font-semibold"
                            : "bg-slate-50 border-slate-200 text-slate-700"
                        }`}
                      >
                        <span className="truncate">
                          <span className="font-bold">{c.timeLabel}</span> •{" "}
                          {maps.subjects[c.entry.subject_id]?.name}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-sunstone-navy shrink-0">
                          {maps.rooms[c.entry.room_id]?.name}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-4 text-xs text-slate-500">
              No classes scheduled on {todayBanner.activeDay} for{" "}
              <strong>{activeEntity?.name || "this selection"}</strong>.
            </div>
          )}
        </div>
      </div>

      {/* Read-Only Transposed Weekly Timetable Grid (Days = Rows, Time Slots = Columns) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-sunstone-navy text-white text-xs">
              <th className="p-3 text-left font-semibold w-32 sticky left-0 z-20 bg-sunstone-navy border-r border-sunstone-navy-light text-sunstone-gold">
                Weekday
              </th>
              {slots.map((slot) => (
                <th
                  key={slot.id}
                  className={`p-2.5 text-center font-semibold border-r border-sunstone-navy-light last:border-r-0 ${
                    slot.is_break
                      ? "bg-amber-900/80 text-amber-200 min-w-[78px]"
                      : "min-w-[168px]"
                  }`}
                >
                  <div
                    className={`text-xs font-bold whitespace-nowrap ${
                      slot.is_break ? "text-amber-200" : "text-sunstone-gold"
                    }`}
                  >
                    {slot.label || `${slot.start_time} - ${slot.end_time}`}
                  </div>
                  <div className="text-[10px] font-medium text-slate-300 mt-0.5 uppercase tracking-wider">
                    {slot.is_break ? "Break" : slot.id}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day, dayIdx) => {
              const isTodayRow =
                day === todayBanner.activeDay && !todayBanner.isSundayFallback;
              const skippedSlotIds = new Set();

              return (
                <tr
                  key={day}
                  className={isTodayRow ? "bg-amber-50/35" : "hover:bg-slate-50/40"}
                >
                  <td
                    className={`p-3 border border-slate-200 text-xs font-extrabold whitespace-nowrap align-middle sticky left-0 z-10 ${
                      isTodayRow
                        ? "bg-amber-100 text-sunstone-navy border-l-4 border-l-sunstone-gold"
                        : "bg-slate-50 text-sunstone-navy"
                    }`}
                  >
                    <div className="flex flex-col gap-0.5">
                      <span>{FULL_DAY_NAMES[day] || day}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {day}
                      </span>
                      {isTodayRow && (
                        <span className="inline-block w-fit mt-0.5 px-1.5 py-0.5 rounded bg-sunstone-navy text-sunstone-gold text-[9px] font-extrabold">
                          TODAY
                        </span>
                      )}
                    </div>
                  </td>
                  {slots.map((slot, slotIdx) => {
                    if (slot.is_break) {
                      if (dayIdx > 0) return null;
                      return (
                        <td
                          key={`${day}:${slot.id}`}
                          rowSpan={days.length}
                          className="p-2 bg-amber-50/90 border border-amber-200 text-center align-middle"
                        >
                          <div className="flex flex-col items-center justify-center gap-2 text-amber-800">
                            <Coffee className="w-4 h-4 text-sunstone-gold-hover shrink-0" />
                            <span
                              className="text-[11px] font-bold tracking-widest uppercase whitespace-nowrap"
                              style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                            >
                              Campus Lunch Break
                            </span>
                          </div>
                        </td>
                      );
                    }

                    if (skippedSlotIds.has(slot.id)) {
                      return null;
                    }

                    const starts = visibleEntries.filter(
                      (e) => e.day === day && e.slot_id === slot.id
                    );
                    const continuations = visibleEntries.filter(
                      (e) =>
                        e.day === day &&
                        e.end_slot_id === slot.id &&
                        e.slot_id !== slot.id
                    );

                    // Span 2 columns horizontally when a single 2-hour continuous Lab occupies slot and nextSlot cleanly
                    const nextSlot = slots[slotIdx + 1];
                    const canSpanLab =
                      starts.length === 1 &&
                      continuations.length === 0 &&
                      starts[0].is_lab &&
                      nextSlot &&
                      !nextSlot.is_break &&
                      starts[0].end_slot_id === nextSlot.id &&
                      visibleEntries.filter(
                        (e) =>
                          e.day === day &&
                          (e.slot_id === nextSlot.id ||
                            (e.end_slot_id === nextSlot.id && e.id !== starts[0].id))
                      ).length === 0;

                    if (canSpanLab) {
                      skippedSlotIds.add(nextSlot.id);
                    }

                    return (
                      <td
                        key={`${day}:${slot.id}`}
                        colSpan={canSpanLab ? 2 : 1}
                        className={`p-1.5 align-top border border-slate-200 min-w-[165px] h-[104px] ${
                          isTodayRow ? "bg-amber-50/25" : "bg-white"
                        }`}
                      >
                        <div className="space-y-1.5 h-full">
                          {starts.map((entry) => (
                            <ReadOnlyClassCard
                              key={entry.id}
                              entry={entry}
                              maps={maps}
                              isSpanned={canSpanLab}
                            />
                          ))}
                          {continuations.map((entry) => (
                            <ReadOnlyClassCard
                              key={`${entry.id}-cont`}
                              entry={entry}
                              maps={maps}
                              isContinuation
                            />
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
