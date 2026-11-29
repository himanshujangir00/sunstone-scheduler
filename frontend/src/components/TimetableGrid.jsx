import React, { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  GripVertical,
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  FileText,
  FileSpreadsheet,
  CalendarPlus,
  Coffee,
  Filter,
  QrCode,
} from "lucide-react";
import { api } from "../api/client";
import {
  exportTimetableExcel,
  exportTimetableICS,
  exportTimetablePDF,
} from "../utils/exporters";

const FULL_DAY_NAMES = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
};

function ClassCard({ entry, maps, isDragging = false, isContinuation = false }) {
  const subj = maps.subjects[entry.subject_id];
  const fac = maps.faculty[entry.faculty_id];
  const batch = maps.batches[entry.batch_id];
  const room = maps.rooms[entry.room_id];
  const accent = subj?.color || "#4f46e5";

  return (
    <div
      className={`rounded-xl border bg-white p-2.5 shadow-sm transition-all select-none ${
        isDragging ? "shadow-xl ring-2 ring-sunstone-gold opacity-95" : "border-slate-200 hover:border-sunstone-gold/70"
      } ${isContinuation ? "border-dashed opacity-85 bg-slate-50" : ""}`}
      style={{ borderLeftWidth: "4px", borderLeftColor: accent }}
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {subj?.code || entry.subject_id}
            </span>
            {entry.is_lab && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[9px] font-bold">
                <FlaskConical className="w-2.5 h-2.5" />
                {isContinuation
                  ? "Lab Pt 2/2"
                  : entry.end_slot_id
                  ? `2-hr Lab (${entry.slot_id}–${entry.end_slot_id})`
                  : "2-hr Lab"}
              </span>
            )}
            {entry.is_substituted && (
              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                Substituted
              </span>
            )}
          </div>
          <div className="font-bold text-xs text-slate-900 truncate mt-0.5">
            {subj?.name || entry.subject_id}
          </div>
        </div>
        {!isContinuation && (
          <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
        )}
      </div>

      <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-600">
        <div className="truncate font-medium text-slate-700">
          {fac?.name || entry.faculty_id}
        </div>
        <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500">
          <span className="truncate">{batch?.name || entry.batch_id}</span>
          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold shrink-0">
            {room?.name || entry.room_id}
          </span>
        </div>
      </div>
    </div>
  );
}

function DraggableClassCard({ entry, maps }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: entry.id,
      data: { entry },
    });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className="cursor-grab active:cursor-grabbing"
    >
      <ClassCard entry={entry} maps={maps} />
    </div>
  );
}

function DroppableSlotCell({ day, slotId, slotStatus, isDraggingActive, children }) {
  const cellId = `${day}:${slotId}`;
  const { isOver, setNodeRef } = useDroppable({
    id: cellId,
    data: { day, slotId },
  });

  let cellTheme = "bg-white border-slate-200";
  if (isDraggingActive && slotStatus) {
    if (slotStatus.valid) {
      cellTheme = isOver
        ? "bg-emerald-100 border-emerald-500 ring-2 ring-emerald-400"
        : "bg-emerald-50/70 border-emerald-300";
    } else {
      cellTheme = isOver
        ? "bg-rose-100 border-rose-500 ring-2 ring-rose-400"
        : "bg-rose-50/60 border-rose-200";
    }
  } else if (isOver) {
    cellTheme = "bg-indigo-50 border-indigo-400";
  }

  return (
    <td
      ref={setNodeRef}
      className={`p-1.5 align-top border transition-colors min-w-[165px] h-[108px] ${cellTheme}`}
    >
      <div className="space-y-1.5 h-full">{children}</div>
    </td>
  );
}

export default function TimetableGrid({ state, onRefresh, onOpenQrModal, notify }) {
  const [filterType, setFilterType] = useState("batch");
  const [filterId, setFilterId] = useState(() => state.batches?.[0]?.id || "");
  const [activeEntry, setActiveEntry] = useState(null);
  const [slotValidationMap, setSlotValidationMap] = useState({});
  const [hoveredCellId, setHoveredCellId] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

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
    const exists = filterOptions.some((o) => o.id === filterId);
    return exists ? filterId : filterOptions[0]?.id || "";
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
    return found ? `${filterType.toUpperCase()}: ${found.name}` : "Timetable";
  }, [filterType, filterOptions, effectiveFilterId]);

  const days = state.days || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const slots = useMemo(
    () => [...(state.slots || [])].sort((a, b) => a.order - b.order),
    [state.slots]
  );

  async function handleDragStart(event) {
    const entry = event.active.data.current?.entry;
    if (!entry) return;
    setActiveEntry(entry);
    setHoveredCellId(null);
    try {
      const res = await api.validateMove({
        entry_id: entry.id,
        target_room_id: filterType === "room" ? effectiveFilterId : null,
      });
      setSlotValidationMap(res.slot_map || {});
    } catch (err) {
      notify(err.message, "error");
    }
  }

  function handleDragOver(event) {
    setHoveredCellId(event.over?.id ? String(event.over.id) : null);
  }

  async function handleDragEnd(event) {
    const entry = activeEntry;
    const overId = event.over?.id ? String(event.over.id) : null;
    const currentMap = slotValidationMap;

    setActiveEntry(null);
    setHoveredCellId(null);
    setSlotValidationMap({});

    if (!entry || !overId) return;
    const [targetDay, targetSlotId] = overId.split(":");
    if (entry.day === targetDay && entry.slot_id === targetSlotId) return;

    const status = currentMap[overId];
    if (status && !status.valid) {
      notify(status.reasons?.[0] || "Target slot has a scheduling conflict.", "error");
      return;
    }

    try {
      await api.applyMove({
        entry_id: entry.id,
        target_day: targetDay,
        target_slot_id: targetSlotId,
        target_room_id:
          filterType === "room"
            ? effectiveFilterId
            : status?.suggested_room_id || null,
      });
      await onRefresh();
      notify(
        `Moved class to ${targetDay} (${maps.slots[targetSlotId]?.label || targetSlotId}).`,
        "success"
      );
    } catch (err) {
      notify(err.message, "error");
    }
  }

  const hoveredStatus = hoveredCellId ? slotValidationMap[hoveredCellId] : null;

  return (
    <div className="space-y-4">
      {/* Controls & Export Strip */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sunstone-navy">
            <Filter className="w-4 h-4 text-sunstone-gold-hover" />
            View By:
          </div>
          <div className="flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
            {[
              { id: "batch", label: "Batch" },
              { id: "faculty", label: "Faculty" },
              { id: "room", label: "Classroom" },
              { id: "all", label: "Master" },
            ].map((opt) => (
              <button
                key={opt.id}
                onClick={() => setFilterType(opt.id)}
                className={`px-3 py-1 rounded-md transition ${
                  filterType === opt.id
                    ? "bg-sunstone-navy text-sunstone-gold shadow-xs"
                    : "text-slate-600 hover:text-sunstone-navy"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {filterType !== "all" && (
            <select
              value={effectiveFilterId}
              onChange={(e) => setFilterId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
            >
              {filterOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() =>
              exportTimetablePDF({
                entries: filteredEntries,
                days,
                slots,
                maps,
                filterLabel,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <FileText className="w-3.5 h-3.5 text-rose-500" />
            PDF
          </button>
          <button
            onClick={() =>
              exportTimetableExcel({
                entries: filteredEntries,
                days,
                slots,
                maps,
                filterLabel,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            Excel
          </button>
          <button
            onClick={() =>
              exportTimetableICS({
                filterType,
                filterId: effectiveFilterId,
                filterLabel,
              }).catch((e) => notify(e.message, "error"))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-indigo-600" />
            .ICS
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenQrModal?.(
                filterType === "batch" ? effectiveFilterId : state.batches?.[0]?.id
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover text-sunstone-navy text-xs font-bold shadow-xs transition"
          >
            <QrCode className="w-3.5 h-3.5" />
            Share Batch QR
          </button>
        </div>
      </div>

      {/* Real-time Drag Conflict Banner */}
      {activeEntry && (
        <div
          className={`rounded-xl px-4 py-3 border text-xs font-medium flex items-center justify-between gap-3 transition ${
            hoveredStatus
              ? hoveredStatus.valid
                ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                : "bg-rose-50 border-rose-300 text-rose-900"
              : "bg-indigo-50 border-indigo-200 text-indigo-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {hoveredStatus ? (
              hoveredStatus.valid ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )
            ) : (
              <GripVertical className="w-4 h-4 text-indigo-600 shrink-0" />
            )}
            <span>
              {hoveredStatus
                ? hoveredStatus.valid
                  ? `Valid Slot (${hoveredStatus.day} ${hoveredStatus.slot_id}) — Assigned Room: ${hoveredStatus.suggested_room_name}${
                      hoveredStatus.soft_warnings?.length
                        ? ` | Note: ${hoveredStatus.soft_warnings[0]}`
                        : ""
                    }`
                  : hoveredStatus.reasons?.join(" • ")
                : `Dragging "${maps.subjects[activeEntry.subject_id]?.name}" — Green slots are conflict-free, Red slots have CSP conflicts.`}
            </span>
          </div>
          <span className="text-[11px] opacity-75 shrink-0">
            Drop to reschedule
          </span>
        </div>
      )}

      {/* Interactive Transposed DnD Timetable Grid (Days = Rows, Time Slots = Columns) */}
      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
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
              {days.map((day, dayIdx) => (
                <tr key={day} className="hover:bg-slate-50/40">
                  <td className="p-3 bg-slate-50 border border-slate-200 text-xs font-extrabold text-sunstone-navy whitespace-nowrap align-middle sticky left-0 z-10">
                    <div>{FULL_DAY_NAMES[day] || day}</div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {day}
                    </div>
                  </td>
                  {slots.map((slot) => {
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

                    const cellKey = `${day}:${slot.id}`;
                    const cellStarts = filteredEntries.filter(
                      (e) => e.day === day && e.slot_id === slot.id
                    );
                    const cellContinuations = filteredEntries.filter(
                      (e) =>
                        e.day === day &&
                        e.end_slot_id === slot.id &&
                        e.slot_id !== slot.id
                    );

                    return (
                      <DroppableSlotCell
                        key={cellKey}
                        day={day}
                        slotId={slot.id}
                        slotStatus={slotValidationMap[cellKey]}
                        isDraggingActive={Boolean(activeEntry)}
                      >
                        {cellStarts.map((entry) => (
                          <DraggableClassCard
                            key={entry.id}
                            entry={entry}
                            maps={maps}
                          />
                        ))}
                        {cellContinuations.map((entry) => (
                          <ClassCard
                            key={`${entry.id}-cont`}
                            entry={entry}
                            maps={maps}
                            isContinuation
                          />
                        ))}
                      </DroppableSlotCell>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <DragOverlay>
          {activeEntry ? (
            <div className="w-48">
              <ClassCard entry={activeEntry} maps={maps} isDragging />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
