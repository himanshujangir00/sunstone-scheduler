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
  onLoadKLPreset,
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
      {/* Sleek SaaS Hero Header */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B1F3A] via-[#122B4E] to-[#0B1F3A] p-6 lg:p-8 text-white shadow-xl border border-sunstone-gold/25">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-sunstone-gold/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-amber-400/10 blur-3xl"
        />

        <div className="relative flex flex-col xl:flex-row xl:items-center xl:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sunstone-gold/15 border border-sunstone-gold/40 text-amber-200 text-xs font-semibold">
                <Cpu className="w-3.5 h-3.5 text-sunstone-gold" />
                DSatur Graph Coloring + Max-Heap PQ + Backtracking CSP
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Zero-Conflict Ready
              </span>
            </div>

            <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight text-white">
              Sunstone Campus Timetable &amp; Resource Command Center
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Instant conflict-free scheduling for{" "}
              <span className="text-amber-200 font-semibold">B.Tech III Sem Sections K &amp; L</span>,
              multi-room labs (<span className="text-white font-medium">105, 106, 505–512</span>),
              and 50-minute daily slots (<span className="text-white font-medium">08:00 – 03:30</span>).
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-200">
              <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                Faculty: Mr. Rajat • Ms. Juhi • Mr. Kratagya
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                Subjects: DSA • DMS • LLM • CSA • GFCA • Labs
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row xl:flex-col items-stretch sm:items-center xl:items-end gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onLoadKLPreset || onLoadPreset}
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sunstone-gold hover:bg-sunstone-gold-hover disabled:opacity-60 text-[#0B1F3A] font-extrabold text-sm shadow-lg shadow-amber-500/20 transition"
              >
                <Sparkles className="w-4 h-4" />
                Load Sunstone K &amp; L Section Preset
              </button>
              <button
                type="button"
                onClick={onGenerate}
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-60 text-white border border-sunstone-gold/40 font-semibold text-sm backdrop-blur-xs transition"
              >
                <Play className="w-4 h-4 text-sunstone-gold fill-current" />
                Generate Timetable
              </button>
            </div>
            {onLoadPreset && onLoadKLPreset && (
              <button
                type="button"
                onClick={onLoadPreset}
                disabled={isBusy}
                className="text-[11px] text-slate-300 hover:text-amber-200 underline underline-offset-4 transition self-start sm:self-center xl:self-end"
              >
                Or load All-Campus 4-Program Demo (CSE / BCA / BBA / MBA)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4 Crisp SaaS Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-4 border-t-sunstone-navy p-5 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Batches
            </span>
            <div className="p-2.5 rounded-xl bg-sunstone-navy text-sunstone-gold shadow-xs">
              <GraduationCap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums text-sunstone-navy">
            {kpis.total_batches}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.total_scheduled_hours} weekly lecture &amp; lab hours
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-4 border-t-sunstone-gold p-5 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Active Faculty
            </span>
            <div className="p-2.5 rounded-xl bg-amber-50 text-sunstone-gold-hover border border-amber-200">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums text-sunstone-navy">
            {kpis.active_faculty}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Core professors &amp; visiting industry mentors
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 border-t-4 border-t-sunstone-navy p-5 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Room Utilization
            </span>
            <div className="p-2.5 rounded-xl bg-sunstone-navy-light text-amber-300 shadow-xs">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums text-sunstone-navy">
            {kpis.room_utilization_pct}%
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Across {kpis.total_rooms} lecture halls &amp; labs
          </p>
        </div>

        <div
          className={`bg-white rounded-2xl border border-slate-200/90 border-t-4 p-5 shadow-xs hover:shadow-md transition-shadow ${
            zeroConflicts ? "border-t-emerald-500" : "border-t-rose-500"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Conflict Score
            </span>
            <div
              className={`p-2.5 rounded-xl ${
                zeroConflicts
                  ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                  : "bg-rose-50 text-rose-600 border border-rose-200"
              }`}
            >
              {zeroConflicts ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <AlertCircle className="w-4 h-4" />
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="text-3xl font-extrabold tracking-tight tabular-nums text-sunstone-navy">
              {kpis.conflict_score}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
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
