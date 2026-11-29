import React from "react";
import {
  LayoutDashboard,
  CalendarRange,
  Database,
  UserCheck,
  Download,
  Cpu,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Play,
  Shield,
  GraduationCap,
} from "lucide-react";
import SunstoneLogoMark from "./SunstoneLogoMark";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard & Analytics", icon: LayoutDashboard },
  { id: "timetable", label: "Timetable Grid (DnD)", icon: CalendarRange },
  { id: "resources", label: "Campus Resources", icon: Database },
  { id: "substitute", label: "Leave & Substitution", icon: UserCheck },
  { id: "export", label: "Export Center", icon: Download },
];

export default function Sidebar({
  activeTab,
  onSelectTab,
  portalMode,
  onChangeMode,
  conflictScore,
  onOpenAlgoDrawer,
  onGenerate,
  onLoadPreset,
  isBusy,
}) {
  const zeroConflicts = conflictScore === 0;

  return (
    <aside className="w-64 shrink-0 bg-sunstone-navy text-slate-100 flex flex-col border-r border-sunstone-navy-light">
      {/* Custom Sunstone Brand Header */}
      <div className="px-5 py-5 border-b border-sunstone-navy-light">
        <div className="flex items-center gap-3">
          <SunstoneLogoMark />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-base tracking-[0.14em] text-white">
                SUNSTONE
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-sunstone-gold" />
            </div>
            <div className="text-[11px] text-amber-300/90 font-medium leading-tight mt-0.5">
              Campus Resource &amp; Timetable Engine
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switcher Pill in Sidebar */}
      <div className="px-4 pt-4">
        <div className="grid grid-cols-2 rounded-xl bg-sunstone-navy-light p-1 border border-white/10 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => onChangeMode("admin")}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg transition ${
              portalMode === "admin"
                ? "bg-sunstone-gold text-sunstone-navy shadow-xs"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Shield className="w-3 h-3" />
            Admin
          </button>
          <button
            type="button"
            onClick={() => onChangeMode("student")}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-lg transition ${
              portalMode === "student"
                ? "bg-sunstone-gold text-sunstone-navy shadow-xs"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <GraduationCap className="w-3 h-3" />
            Student
          </button>
        </div>
      </div>

      {/* Conflict Status Pill */}
      <div className="px-4 pt-3">
        <div
          className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold border ${
            zeroConflicts
              ? "bg-emerald-950/60 border-emerald-700/60 text-emerald-300"
              : "bg-rose-950/60 border-rose-700/60 text-rose-300"
          }`}
        >
          <span className="flex items-center gap-1.5">
            {zeroConflicts ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            )}
            Conflict Score
          </span>
          <span className="px-2 py-0.5 rounded-full bg-sunstone-navy/90 border border-white/10">
            {conflictScore} {conflictScore === 1 ? "Conflict" : "Conflicts"}
          </span>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all border-l-[3px] ${
                active
                  ? "bg-sunstone-navy-light text-white border-sunstone-gold shadow-md shadow-black/20"
                  : "text-slate-300 border-transparent hover:bg-sunstone-navy-light/70 hover:text-white"
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? "text-sunstone-gold" : "text-slate-400"
                }`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Engine Actions */}
      <div className="p-4 border-t border-sunstone-navy-light space-y-2.5">
        <button
          onClick={onGenerate}
          disabled={isBusy}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-sunstone-gold hover:bg-sunstone-gold-hover disabled:opacity-60 text-sunstone-navy text-xs font-bold transition shadow-sm"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Generate Timetable
        </button>

        <button
          onClick={onLoadPreset}
          disabled={isBusy}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-sunstone-navy-light hover:bg-slate-800 disabled:opacity-60 text-amber-200 text-xs font-semibold transition border border-sunstone-gold/30"
        >
          <Sparkles className="w-3.5 h-3.5 text-sunstone-gold" />
          Load Sunstone K &amp; L Demo
        </button>

        <button
          onClick={onOpenAlgoDrawer}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-sunstone-navy hover:bg-sunstone-navy-light text-slate-300 hover:text-sunstone-gold text-xs font-medium transition border border-sunstone-navy-light"
        >
          <Cpu className="w-3.5 h-3.5 text-sunstone-gold" />
          Algorithm Logs &amp; Trace
        </button>
      </div>
    </aside>
  );
}
