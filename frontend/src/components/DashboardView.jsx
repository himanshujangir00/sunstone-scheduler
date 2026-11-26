import React from "react";
import {
  Users,
  GraduationCap,
  Building2,
  ShieldCheck,
  AlertCircle,
  Sparkles,
  Play,
  Cpu,
  Clock,
  Layers,
} from "lucide-react";

function getHeatColor(pct) {
  if (pct >= 75) return "bg-sunstone-navy text-sunstone-gold border border-sunstone-navy";
  if (pct >= 50) return "bg-sunstone-navy-light text-white";
  if (pct >= 25) return "bg-amber-200 text-sunstone-navy";
  if (pct > 0) return "bg-amber-50 text-amber-900 border border-amber-200";
  return "bg-slate-100 text-slate-400";
}

export default function DashboardView({
  analytics,
  days,
  lastStats,
  onLoadPreset,
  onGenerate,
  onOpenAlgoDrawer,
  isBusy,
}) {
  const kpis = analytics?.kpis || {
    total_batches: 0,
    active_faculty: 0,
    total_rooms: 0,
    total_scheduled_hours: 0,
    room_utilization_pct: 0,
    conflict_score: 0,
  };

  const workload = analytics?.faculty_workload || [];
  const heatmap = analytics?.room_heatmap || [];
  const summary = analytics?.constraint_summary;
  const zeroConflicts = kpis.conflict_score === 0;

  return (
    <div className="space-y-6">
      {/* Sunstone Campus Hero Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-sunstone-navy via-sunstone-navy-light to-sunstone-navy p-6 text-white shadow-lg border border-sunstone-gold/25 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sunstone-gold/15 border border-sunstone-gold/40 text-amber-200 text-xs font-semibold">
            <Cpu className="w-3.5 h-3.5 text-sunstone-gold" />
            DSatur Graph Coloring + Max-Heap Priority Queue + Backtracking CSP
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Sunstone Campus Timetable &amp; Resource Command Center
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl">
            Zero-conflict automated scheduling across B.Tech CSE, BCA, BBA &amp; MBA cohorts,
            2-hour continuous Labs, and visiting industry faculty availability windows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            onClick={onLoadPreset}
            disabled={isBusy}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sunstone-gold hover:bg-sunstone-gold-hover disabled:opacity-60 text-sunstone-navy font-bold text-sm shadow-md transition"
          >
            <Sparkles className="w-4 h-4" />
            Load Sunstone Campus Preset
          </button>
          <button
            onClick={onGenerate}
            disabled={isBusy}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-60 text-white border border-sunstone-gold/40 font-semibold text-sm shadow-md transition"
          >
            <Play className="w-4 h-4 text-sunstone-gold fill-current" />
            Generate Timetable
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-sunstone-navy p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Batches
            </span>
            <div className="p-2 rounded-lg bg-sunstone-navy text-sunstone-gold">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold text-sunstone-navy">
            {kpis.total_batches}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.total_scheduled_hours} total lecture/lab hrs scheduled
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-sunstone-gold p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Faculty
            </span>
            <div className="p-2 rounded-lg bg-amber-50 text-sunstone-gold-hover border border-amber-200">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold text-sunstone-navy">
            {kpis.active_faculty}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Includes full-time &amp; visiting industry mentors
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 border-t-4 border-t-sunstone-navy p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Room Utilization
            </span>
            <div className="p-2 rounded-lg bg-sunstone-navy-light text-amber-300">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold text-sunstone-navy">
            {kpis.room_utilization_pct}%
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Across {kpis.total_rooms} lecture halls, labs &amp; seminar hall
          </p>
        </div>

        <div
          className={`bg-white rounded-xl border border-slate-200 border-t-4 p-5 shadow-sm ${
            zeroConflicts ? "border-t-emerald-500" : "border-t-rose-500"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Conflict Score
            </span>
            <div
              className={`p-2 rounded-lg ${
                zeroConflicts
                  ? "bg-emerald-50 text-emerald-600"
                  : "bg-rose-50 text-rose-600"
              }`}
            >
              {zeroConflicts ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <AlertCircle className="w-5 h-5" />
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="text-3xl font-bold text-sunstone-navy">
              {kpis.conflict_score}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                zeroConflicts
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              {zeroConflicts ? "0 Conflicts Verified" : "Action Required"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {summary
              ? `${summary.hard_constraints_satisfied}/${summary.hard_constraints_total} Hard CSP constraints passed`
              : "Hard CSP constraint audit"}
          </p>
        </div>
      </div>

      {/* Last Solver Execution Strip */}
      {lastStats && (
        <div className="bg-white rounded-xl border border-slate-200 px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
              <Clock className="w-4 h-4 text-sunstone-gold-hover" />
              Solve Time:{" "}
              <span className="text-sunstone-navy font-bold">
                {lastStats.execution_time_ms} ms
              </span>
            </span>
            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
              <Layers className="w-4 h-4 text-sunstone-navy" />
              Graph: {lastStats.graph_vertices} vertices / {lastStats.graph_edges} edges
            </span>
            <span className="font-semibold text-slate-700">
              Scheduled:{" "}
              <span className="text-emerald-600 font-bold">
                {lastStats.scheduled_count}/{lastStats.total_sessions}
              </span>
            </span>
            <span className="font-semibold text-slate-700">
              Backtracks:{" "}
              <span className="text-sunstone-gold-hover font-bold">
                {lastStats.backtracks_performed}
              </span>
            </span>
            <span className="font-semibold text-slate-700">
              Soft Penalty:{" "}
              <span className="text-sunstone-navy font-bold">
                {lastStats.constraints_satisfied?.soft_penalty_score ?? 0}
              </span>
            </span>
          </div>
          <button
            onClick={onOpenAlgoDrawer}
            className="text-xs font-bold text-sunstone-navy hover:text-sunstone-gold-hover underline decoration-sunstone-gold underline-offset-4 transition"
          >
            Inspect Algorithm Trace →
          </button>
        </div>
      )}

      {/* Charts Row: Faculty Workload + Room Occupancy Heatmap */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Faculty Workload Distribution */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-sunstone-navy">
                Faculty Workload Distribution
              </h2>
              <p className="text-xs text-slate-500">
                Weekly assigned teaching hours vs. maximum contract load
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
            {workload.map((f) => {
              const barPct = Math.min(100, f.utilization_pct);
              const overloaded = f.assigned_hours > f.max_hours;
              return (
                <div key={f.faculty_id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 font-medium text-slate-800">
                      <span>{f.name}</span>
                      {f.is_visiting && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-semibold">
                          Visiting
                        </span>
                      )}
                      <span className="text-slate-400 font-normal">
                        ({f.department})
                      </span>
                    </div>
                    <span
                      className={`font-semibold ${
                        overloaded ? "text-rose-600" : "text-sunstone-navy"
                      }`}
                    >
                      {f.assigned_hours} / {f.max_hours} hrs ({f.utilization_pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        overloaded
                          ? "bg-rose-500"
                          : barPct >= 75
                          ? "bg-sunstone-navy"
                          : "bg-sunstone-gold"
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {workload.length === 0 && (
              <p className="text-sm text-slate-400 py-8 text-center">
                No faculty workload data available.
              </p>
            )}
          </div>
        </div>

        {/* Classroom Occupancy Heatmap */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-sunstone-navy">
                Classroom &amp; Lab Occupancy Heatmap
              </h2>
              <p className="text-xs text-slate-500">
                Hourly utilization intensity per room across Mon–Sat
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-separate border-spacing-1">
              <thead>
                <tr className="text-slate-500">
                  <th className="text-left font-semibold pb-1 pr-2">Room</th>
                  {days.map((d) => (
                    <th key={d} className="text-center font-semibold pb-1 w-12">
                      {d}
                    </th>
                  ))}
                  <th className="text-right font-semibold pb-1 pl-2">Total</th>
                </tr>
              </thead>
              <tbody>
                {heatmap.map((rm) => (
                  <tr key={rm.room_id}>
                    <td className="py-1 pr-2">
                      <div className="font-semibold text-sunstone-navy whitespace-nowrap">
                        {rm.room_name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {rm.room_type} • Cap {rm.capacity}
                      </div>
                    </td>
                    {days.map((d) => {
                      const cell = rm.by_day?.[d] || { hours: 0, pct: 0 };
                      return (
                        <td key={d} className="text-center">
                          <div
                            title={`${rm.room_name} on ${d}: ${cell.hours} hrs (${cell.pct}%)`}
                            className={`rounded-md py-1.5 font-semibold text-[11px] ${getHeatColor(
                              cell.pct
                            )}`}
                          >
                            {cell.hours}h
                          </div>
                        </td>
                      );
                    })}
                    <td className="text-right pl-2 font-bold text-sunstone-navy whitespace-nowrap">
                      {rm.utilization_pct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
