import React, { useState } from "react";
import {
  X,
  Play,
  Cpu,
  CheckCircle2,
  RotateCcw,
  GitBranch,
  Clock,
  AlertTriangle,
} from "lucide-react";

const PHASE_STYLES = {
  PRIORITY_QUEUE: {
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    label: "Priority Queue",
  },
  DSATUR_COLOR: {
    badge: "bg-indigo-100 text-indigo-800 border-indigo-200",
    label: "DSatur Color",
  },
  BACKTRACK: {
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    label: "Backtrack",
  },
  COMPLETE: {
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    label: "Complete",
  },
};

export default function AlgorithmDrawer({
  isOpen,
  onClose,
  stats,
  unscheduled,
  onGenerate,
  isBusy,
}) {
  const [useBacktracking, setUseBacktracking] = useState(true);
  const [strictTheoryNonLab, setStrictTheoryNonLab] = useState(true);
  const [maxBacktracks, setMaxBacktracks] = useState(2500);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-sunstone-navy-light flex items-center justify-between bg-sunstone-navy text-white">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-sunstone-navy-light border border-sunstone-gold/40 text-sunstone-gold">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base">
                Auto-Scheduler &amp; DSA Algorithm Visualizer
              </h2>
              <p className="text-xs text-amber-200/90">
                Binary Max-Heap + DSatur Graph Coloring + Recursive Backtracking CSP
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-sunstone-navy-light text-slate-300 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Solver Controls */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useBacktracking}
                  onChange={(e) => setUseBacktracking(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Recursive Backtracking + Forward Checking
              </label>
              <label className="inline-flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={strictTheoryNonLab}
                  onChange={(e) => setStrictTheoryNonLab(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Reserve Lab Rooms Strictly for Labs
              </label>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Max Backtracks:</span>
              <input
                type="number"
                min={100}
                max={10000}
                step={100}
                value={maxBacktracks}
                onChange={(e) => setMaxBacktracks(Number(e.target.value) || 2500)}
                className="w-20 px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-800 font-semibold"
              />
            </div>
          </div>

          <button
            onClick={() =>
              onGenerate({
                use_backtracking: useBacktracking,
                strict_theory_non_lab: strictTheoryNonLab,
                max_backtracks: maxBacktracks,
              })
            }
            disabled={isBusy}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sunstone-gold hover:bg-sunstone-gold-hover disabled:opacity-60 text-sunstone-navy font-bold text-sm shadow-sm transition"
          >
            <Play className="w-4 h-4 fill-current" />
            {isBusy ? "Running Solver..." : "Generate Timetable Now"}
          </button>
        </div>

        {/* Telemetry & Trace Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {stats ? (
            <>
              {/* Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-indigo-500" />
                    Runtime
                  </div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {stats.execution_time_ms} ms
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                    <GitBranch className="w-3.5 h-3.5 text-violet-500" />
                    Nodes Colored
                  </div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {stats.scheduled_count}/{stats.total_sessions}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                    <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                    Backtracks
                  </div>
                  <div className="mt-1 text-lg font-bold text-slate-900">
                    {stats.backtracks_performed}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    Conflicts
                  </div>
                  <div className="mt-1 text-lg font-bold text-emerald-600">
                    {stats.conflict_score}
                  </div>
                </div>
              </div>

              {/* Graph & Constraint Breakdown */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-slate-500">Graph Vertices:</span>{" "}
                  <strong className="text-slate-900">{stats.graph_vertices}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Conflict Edges:</span>{" "}
                  <strong className="text-slate-900">{stats.graph_edges}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Nodes Visited:</span>{" "}
                  <strong className="text-slate-900">{stats.nodes_visited}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Hard CSP Passed:</span>{" "}
                  <strong className="text-emerald-700">
                    {stats.constraints_satisfied?.hard_constraints_satisfied}/
                    {stats.constraints_satisfied?.hard_constraints_total}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Soft Penalty:</span>{" "}
                  <strong className="text-slate-900">
                    {stats.constraints_satisfied?.soft_penalty_score}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Consecutive Violations:</span>{" "}
                  <strong className="text-slate-900">
                    {stats.constraints_satisfied?.consecutive_violations}
                  </strong>
                </div>
              </div>

              {unscheduled && unscheduled.length > 0 && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-rose-800 font-semibold text-xs">
                    <AlertTriangle className="w-4 h-4" />
                    {unscheduled.length} Unscheduled Session(s)
                  </div>
                  {unscheduled.map((u) => (
                    <div key={u.session_id} className="text-xs text-rose-700">
                      • {u.subject_name} ({u.batch_name} — {u.faculty_name}): {u.reason}
                    </div>
                  ))}
                </div>
              )}

              {/* Step-by-Step Trace */}
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Execution Trace ({stats.algorithm_trace?.length || 0} logged steps)
                </h3>
                <div className="space-y-2">
                  {(stats.algorithm_trace || []).map((step) => {
                    const style =
                      PHASE_STYLES[step.phase] || PHASE_STYLES.DSATUR_COLOR;
                    return (
                      <div
                        key={step.step}
                        className="p-3 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-400">
                              #{step.step}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${style.badge}`}
                            >
                              {style.label}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {step.subject_name}
                            </span>
                            <span className="text-slate-500">({step.batch_name})</span>
                          </div>
                          <p className="text-slate-600">{step.action}</p>
                        </div>
                        <div className="text-right shrink-0 text-[11px] text-slate-500 space-y-0.5">
                          {step.day && step.slot_id && (
                            <div className="font-semibold text-slate-800">
                              {step.day} • {step.slot_id}
                            </div>
                          )}
                          {step.room_name && <div>{step.room_name}</div>}
                          <div>
                            Sat: {step.saturation_degree} | Prio: {step.priority_score}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="text-center py-16 text-slate-400 text-sm">
              Click <strong>Generate Timetable Now</strong> to execute the DSA solver and
              inspect its Priority Queue, DSatur Graph Coloring, and Backtracking trace.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
