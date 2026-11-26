import React, { useMemo, useState } from "react";
import {
  UserCheck,
  Search,
  Award,
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { api } from "../api/client";

export default function SubstitutionView({ state, onRefresh, notify }) {
  const days = state.days || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const teachingSlots = useMemo(
    () => (state.slots || []).filter((s) => !s.is_break),
    [state.slots]
  );

  const [facultyId, setFacultyId] = useState(() => state.faculty?.[0]?.id || "");
  const [day, setDay] = useState(() => days[0] || "Mon");
  const [slotId, setSlotId] = useState(() => teachingSlots[0]?.id || "S1");
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  const effectiveFacultyId = useMemo(() => {
    if ((state.faculty || []).some((f) => f.id === facultyId)) return facultyId;
    return state.faculty?.[0]?.id || "";
  }, [state.faculty, facultyId]);

  const effectiveSlotId = useMemo(() => {
    if (teachingSlots.some((s) => s.id === slotId)) return slotId;
    return teachingSlots[0]?.id || "";
  }, [teachingSlots, slotId]);

  async function handleSearch(e) {
    e?.preventDefault();
    if (!effectiveFacultyId) return;
    setLoading(true);
    try {
      const res = await api.findSubstitutes({
        faculty_id: effectiveFacultyId,
        day,
        slot_id: effectiveSlotId,
      });
      setResults(res);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleAssign(entryId, substituteFacultyId) {
    setLoading(true);
    try {
      await api.assignSubstitute({
        entry_id: entryId,
        substitute_faculty_id: substituteFacultyId,
      });
      await onRefresh();
      notify("Substitute faculty assigned successfully (0 conflicts).", "success");
      await handleSearch();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleReschedule(entryId, opt) {
    setLoading(true);
    try {
      await api.applyMove({
        entry_id: entryId,
        target_day: opt.day,
        target_slot_id: opt.slot_id,
        target_room_id: opt.room_id,
      });
      await onRefresh();
      notify(
        `Class rescheduled to ${opt.day} (${opt.slot_label}) in ${opt.room_name}.`,
        "success"
      );
      await handleSearch();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  // Quick helper showing which slots the selected faculty actually teaches
  const facultyScheduledSlots = useMemo(() => {
    const slotMap = Object.fromEntries((state.slots || []).map((s) => [s.id, s]));
    const subjMap = Object.fromEntries((state.subjects || []).map((s) => [s.id, s]));
    return (state.entries || [])
      .filter((e) => e.faculty_id === effectiveFacultyId)
      .map((e) => ({
        ...e,
        slotLabel: slotMap[e.slot_id]?.label || e.slot_id,
        subjName: subjMap[e.subject_id]?.name || e.subject_id,
      }));
  }, [state, effectiveFacultyId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-sunstone-navy">
          Emergency Leave &amp; Smart Substitution Tool
        </h1>
        <p className="text-xs text-slate-500">
          Ranks free replacement faculty via Max-Heap Priority Queue (expertise, department,
          workload headroom, and consecutive streak impact) or proposes conflict-free reschedule slots.
        </p>
      </div>

      {/* Selector Form */}
      <form
        onSubmit={handleSearch}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Faculty on Leave
          </label>
          <select
            value={effectiveFacultyId}
            onChange={(e) => setFacultyId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium"
          >
            {(state.faculty || []).map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.department})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Leave Day
          </label>
          <select
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium"
          >
            {days.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Time Slot
          </label>
          <select
            value={effectiveSlotId}
            onChange={(e) => setSlotId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium"
          >
            {teachingSlots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} ({s.label})
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover disabled:opacity-60 text-sunstone-navy text-xs font-bold transition h-[34px]"
        >
          <Search className="w-4 h-4" />
          {loading ? "Analyzing..." : "Find Best Substitutes"}
        </button>
      </form>

      {/* Quick-click chips for the faculty's actual classes */}
      {facultyScheduledSlots.length > 0 && (
        <div className="bg-slate-100/80 rounded-xl p-4 border border-slate-200">
          <div className="text-xs font-semibold text-slate-600 mb-2">
            Quick-Select Scheduled Slots for Selected Faculty:
          </div>
          <div className="flex flex-wrap gap-2">
            {facultyScheduledSlots.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setDay(item.day);
                  setSlotId(item.slot_id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                  day === item.day && effectiveSlotId === item.slot_id
                    ? "bg-sunstone-navy text-sunstone-gold border-sunstone-navy"
                    : "bg-white text-slate-700 border-slate-200 hover:border-sunstone-gold"
                }`}
              >
                {item.day} {item.slot_id} • {item.subjName}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {results !== null && results.length === 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-500" />
          <div className="font-semibold text-slate-800">
            No class scheduled for this faculty on {day} ({effectiveSlotId}).
          </div>
          <p className="text-xs text-slate-500">
            Try picking one of the quick-select scheduled slots above.
          </p>
        </div>
      )}

      {results &&
        results.map((affected) => (
          <div
            key={affected.entry.id}
            className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 bg-sunstone-navy text-white flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-sunstone-gold font-semibold uppercase tracking-wider">
                  Affected Class
                </div>
                <div className="text-base font-bold mt-0.5">
                  {affected.subject_name} • {affected.batch_name}
                </div>
                <div className="text-xs text-slate-300">
                  {affected.entry.day} {affected.entry.slot_id} • Room:{" "}
                  {affected.room_name}
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-sunstone-gold/15 border border-sunstone-gold/40 text-xs font-semibold text-amber-200">
                {affected.candidates.length} Eligible Substitutes Found
              </span>
            </div>

            <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Priority Queue Ranked Substitutes */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-sunstone-navy flex items-center gap-2">
                  <Award className="w-4 h-4 text-sunstone-gold" />
                  Priority Queue Ranked Substitutes
                </h3>
                {affected.candidates.length === 0 ? (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    No free faculty available at this slot. Use an Alternative Reschedule Slot →
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {affected.candidates.map((cand, idx) => (
                      <div
                        key={cand.faculty_id}
                        className="p-3.5 rounded-xl border border-slate-200 hover:border-sunstone-gold transition flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full bg-sunstone-navy text-sunstone-gold text-[10px] font-bold">
                              #{idx + 1} • Score {cand.score}
                            </span>
                            <span className="font-bold text-xs text-slate-900">
                              {cand.faculty_name}
                            </span>
                            {cand.expertise_match && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                                Expertise Match
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {cand.reasons.join(" • ")}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            handleAssign(affected.entry.id, cand.faculty_id)
                          }
                          disabled={loading}
                          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Assign
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Alternative Reschedule Slots */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-indigo-500" />
                  Conflict-Free Reschedule Options
                </h3>
                {affected.reschedule_options.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No alternative slots available for the original faculty.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {affected.reschedule_options.map((opt) => (
                      <div
                        key={`${opt.day}-${opt.slot_id}-${opt.room_id}`}
                        className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3"
                      >
                        <div className="text-xs">
                          <div className="font-bold text-slate-900">
                            {opt.day} • {opt.slot_label}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Room: {opt.room_name} • Soft Penalty: {opt.soft_penalty}
                          </div>
                        </div>
                        <button
                          onClick={() => handleReschedule(affected.entry.id, opt)}
                          disabled={loading}
                          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          Move Slot
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
    </div>
  );
}
