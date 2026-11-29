import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Shield,
  GraduationCap,
  QrCode,
} from "lucide-react";
import { api } from "./api/client";
import Sidebar from "./components/Sidebar";
import SunstoneLogoMark from "./components/SunstoneLogoMark";
import DashboardView from "./components/DashboardView";
import TimetableGrid from "./components/TimetableGrid";
import ResourceManager from "./components/ResourceManager";
import SubstitutionView from "./components/SubstitutionView";
import ExportCenter from "./components/ExportCenter";
import AlgorithmDrawer from "./components/AlgorithmDrawer";
import StudentPortalView from "./components/StudentPortalView";
import BatchQrModal from "./components/BatchQrModal";

const CACHE_KEY = "sunstone_scheduler_cache_v1";

const DEFAULT_STATE = {
  days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  slots: [],
  batches: [],
  rooms: [],
  faculty: [],
  subjects: [],
  entries: [],
  conflict_score: 0,
  last_stats: null,
};

function readCachedSnapshot() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.state && Array.isArray(parsed.state.slots)) {
      return parsed;
    }
  } catch {
    // Ignore corrupted cache
  }
  return null;
}

function writeCachedSnapshot(stateData, analyticsData) {
  if (typeof window === "undefined") return;
  try {
    const existing = readCachedSnapshot();
    window.localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        state: stateData,
        analytics: analyticsData ?? existing?.analytics ?? null,
        cachedAt: Date.now(),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function getInitialUrlParams() {
  if (typeof window === "undefined") {
    return { mode: "admin", batchId: "" };
  }
  const params = new URLSearchParams(window.location.search);
  const mode = params.get("mode") === "student" ? "student" : "admin";
  const batchId = params.get("batch") || "";
  return { mode, batchId };
}

export default function App() {
  const initialParams = getInitialUrlParams();
  const initialCacheRef = useRef(readCachedSnapshot());

  const [portalMode, setPortalMode] = useState(initialParams.mode);
  const [studentBatchId, setStudentBatchId] = useState(initialParams.batchId);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [state, setState] = useState(
    () => initialCacheRef.current?.state || DEFAULT_STATE
  );
  const [analytics, setAnalytics] = useState(
    () => initialCacheRef.current?.analytics || null
  );
  const [hasCachedData, setHasCachedData] = useState(
    () => Boolean(initialCacheRef.current?.state?.batches?.length)
  );
  const [isSyncing, setIsSyncing] = useState(true);
  const [isWakingUp, setIsWakingUp] = useState(false);
  const [unscheduled, setUnscheduled] = useState([]);
  const [algoDrawerOpen, setAlgoDrawerOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrBatchId, setQrBatchId] = useState(initialParams.batchId);
  const [isBusy, setIsBusy] = useState(false);
  const [backendError, setBackendError] = useState("");
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = "info") => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3800 ? null : prev));
    }, 4000);
  }, []);

  const refreshAll = useCallback(async ({ silentColdRetry = false } = {}) => {
    setIsSyncing(true);
    setBackendError("");
    const wakeTimer = setTimeout(() => {
      setIsWakingUp(true);
    }, 2500);

    const isNotFoundError = (err) =>
      err?.status === 404 ||
      String(err?.message || "").toLowerCase().includes("not found") ||
      String(err?.message || "").includes("404");

    const isNetworkOrTimeoutError = (err) =>
      Boolean(err?.isNetworkError || err?.isTimeout || err?.name === "TypeError");

    const attemptBootstrap = async () => {
      try {
        const boot = await api.getBootstrap();
        return { fullState: boot.state, analyticsData: boot.analytics };
      } catch (bootErr) {
        if (isNotFoundError(bootErr)) {
          try {
            const [s, a] = await Promise.all([api.getState(), api.getAnalytics()]);
            return { fullState: s, analyticsData: a };
          } catch (stateErr) {
            if (isNotFoundError(stateErr)) {
              try {
                const res = await api.getResources();
                return {
                  fullState: {
                    days: res.days || [],
                    slots: res.slots || [],
                    batches: res.batches || [],
                    rooms: res.rooms || [],
                    faculty: res.faculty || [],
                    subjects: res.subjects || [],
                    entries: [],
                  },
                  analyticsData: null,
                };
              } catch (resErr) {
                if (isNotFoundError(resErr)) {
                  const faculty = await api.getFaculty();
                  return {
                    fullState: {
                      days: [],
                      slots: [],
                      batches: [],
                      rooms: [],
                      faculty: Array.isArray(faculty) ? faculty : [],
                      subjects: [],
                      entries: [],
                    },
                    analyticsData: null,
                  };
                }
                throw resErr;
              }
            }
            throw stateErr;
          }
        }
        throw bootErr;
      }
    };

    try {
      let data = null;
      const maxAttempts = silentColdRetry ? 3 : 1;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          data = await attemptBootstrap();
          break;
        } catch (err) {
          if (attempt < maxAttempts && (isNetworkOrTimeoutError(err) || err?.status >= 500)) {
            await new Promise((r) => setTimeout(r, 3500));
            continue;
          }
          throw err;
        }
      }

      if (data) {
        setState(data.fullState);
        if (data.analyticsData) {
          setAnalytics(data.analyticsData);
        }
        setHasCachedData(true);
        writeCachedSnapshot(data.fullState, data.analyticsData);
        setBackendError("");
      }
    } catch (err) {
      if (isNetworkOrTimeoutError(err) || !err?.status || err.status >= 500) {
        setBackendError(
          err?.message || "Server is still starting up or unreachable."
        );
      } else if (!isNotFoundError(err)) {
        setBackendError(err?.message || "Failed to load timetable data.");
      }
    } finally {
      clearTimeout(wakeTimer);
      setIsSyncing(false);
      setIsWakingUp(false);
    }
  }, []);

  useEffect(() => {
    refreshAll({ silentColdRetry: true });
  }, [refreshAll]);

  // Keep default studentBatchId populated once batches load
  useEffect(() => {
    if (state.batches?.length > 0) {
      const valid = state.batches.some((b) => b.id === studentBatchId);
      if (!valid) {
        setStudentBatchId(state.batches[0].id);
      }
    }
  }, [state.batches, studentBatchId]);

  // Sync URL query params cleanly so deep links & mode toggles stay shareable
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (portalMode === "student") {
      url.searchParams.set("mode", "student");
      if (studentBatchId) {
        url.searchParams.set("batch", studentBatchId);
      }
    } else {
      url.searchParams.delete("mode");
      url.searchParams.delete("batch");
    }
    window.history.replaceState({}, "", url.toString());
  }, [portalMode, studentBatchId]);

  function openQrModal(preferredBatchId) {
    setQrBatchId(preferredBatchId || studentBatchId || state.batches?.[0]?.id || "");
    setQrModalOpen(true);
  }

  async function handleLoadKLPreset() {
    setIsBusy(true);
    try {
      const res = await api.loadSunstoneKLPreset(true);
      setUnscheduled(res.unscheduled || []);
      await refreshAll();
      notify(
        `Sunstone B.Tech III Sem K & L Preset loaded & ${res.entries?.length || 0} classes scheduled (${res.stats?.conflict_score ?? 0} conflicts).`,
        "success"
      );
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleLoadPreset() {
    setIsBusy(true);
    try {
      const res = await api.loadSunstonePreset(true);
      setUnscheduled(res.unscheduled || []);
      await refreshAll();
      notify(
        `Sunstone Campus Preset loaded & ${res.entries?.length || 0} classes scheduled (${res.stats?.conflict_score ?? 0} conflicts).`,
        "success"
      );
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleGenerate(options = {}) {
    setIsBusy(true);
    try {
      const res = await api.generateTimetable({
        days: state.days,
        use_backtracking: options.use_backtracking ?? true,
        strict_theory_non_lab: options.strict_theory_non_lab ?? true,
        max_backtracks: options.max_backtracks ?? 2500,
      });
      setUnscheduled(res.unscheduled || []);
      await refreshAll();
      notify(
        `Generated ${res.stats.scheduled_count}/${res.stats.total_sessions} sessions in ${res.stats.execution_time_ms} ms (${res.stats.backtracks_performed} backtracks).`,
        "success"
      );
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setIsBusy(false);
    }
  }

  const isStudentMode = portalMode === "student";

  return (
    <div className="min-h-screen flex bg-sunstone-cream text-slate-900">
      {!isStudentMode && (
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          portalMode={portalMode}
          onChangeMode={setPortalMode}
          conflictScore={state.conflict_score ?? 0}
          onOpenAlgoDrawer={() => setAlgoDrawerOpen(true)}
          onGenerate={() => handleGenerate()}
          onLoadPreset={handleLoadKLPreset}
          isBusy={isBusy}
        />
      )}

      <main className="flex-1 min-w-0 flex flex-col">
        {/* Global Top Header Bar with Mode Switcher */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {isStudentMode && <SunstoneLogoMark sizeClass="w-9 h-9" />}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm tracking-wide text-sunstone-navy">
                  {isStudentMode ? "SUNSTONE CAMPUS" : "SUNSTONE ADMIN CONSOLE"}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isStudentMode
                      ? "bg-amber-100 text-amber-900 border border-amber-300"
                      : "bg-sunstone-navy text-sunstone-gold"
                  }`}
                >
                  {isStudentMode ? "Read-Only Portal" : "Full Control"}
                </span>
                {isSyncing && (
                  <span
                    title={
                      isWakingUp
                        ? "Waking backend server in background (cached view remains active)"
                        : "Syncing live timetable in background"
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100/90 border border-slate-200 text-slate-600 text-[10px] font-medium"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-sunstone-gold animate-pulse" />
                    {isWakingUp ? "Syncing (waking server)..." : "Syncing..."}
                  </span>
                )}
                {!isSyncing && backendError && (
                  <button
                    type="button"
                    onClick={() => refreshAll()}
                    title={backendError}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-100 text-[10px] font-semibold transition"
                  >
                    <RefreshCw className="w-3 h-3 text-sunstone-gold-hover" />
                    {hasCachedData ? "Cached view • Retry sync" : "Offline • Retry"}
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {isStudentMode
                  ? "Public student & faculty live timetable view"
                  : "Automated scheduling, resource CRUD, DnD conflict editor & leave substitution"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => openQrModal(studentBatchId)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-sunstone-navy transition"
            >
              <QrCode className="w-3.5 h-3.5 text-sunstone-gold-hover" />
              Share Batch QR
            </button>

            {/* Global Pill Mode Switcher */}
            <div className="inline-flex rounded-xl bg-sunstone-navy p-1 border border-sunstone-navy-light shadow-xs">
              <button
                type="button"
                onClick={() => setPortalMode("admin")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  !isStudentMode
                    ? "bg-sunstone-gold text-sunstone-navy shadow-xs"
                    : "text-slate-200 hover:text-white"
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Admin Console
              </button>
              <button
                type="button"
                onClick={() => setPortalMode("student")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  isStudentMode
                    ? "bg-sunstone-gold text-sunstone-navy shadow-xs"
                    : "text-slate-200 hover:text-white"
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Student Portal
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {isStudentMode ? (
            <StudentPortalView
              state={state}
              selectedBatchId={studentBatchId}
              onSelectBatchId={setStudentBatchId}
              onOpenQrModal={openQrModal}
              notify={notify}
            />
          ) : (
            <>
              {activeTab === "dashboard" && (
                <DashboardView
                  analytics={analytics}
                  days={state.days}
                  lastStats={state.last_stats}
                  onLoadKLPreset={handleLoadKLPreset}
                  onLoadPreset={handleLoadPreset}
                  onGenerate={() => handleGenerate()}
                  onOpenAlgoDrawer={() => setAlgoDrawerOpen(true)}
                  isBusy={isBusy}
                />
              )}

              {activeTab === "timetable" && (
                <TimetableGrid
                  state={state}
                  onRefresh={refreshAll}
                  onOpenQrModal={openQrModal}
                  notify={notify}
                />
              )}

              {activeTab === "resources" && (
                <ResourceManager state={state} onRefresh={refreshAll} notify={notify} />
              )}

              {activeTab === "substitute" && (
                <SubstitutionView state={state} onRefresh={refreshAll} notify={notify} />
              )}

              {activeTab === "export" && (
                <ExportCenter state={state} notify={notify} />
              )}
            </>
          )}
        </div>
      </main>

      {!isStudentMode && (
        <AlgorithmDrawer
          isOpen={algoDrawerOpen}
          onClose={() => setAlgoDrawerOpen(false)}
          stats={state.last_stats}
          unscheduled={unscheduled}
          onGenerate={handleGenerate}
          isBusy={isBusy}
        />
      )}

      <BatchQrModal
        isOpen={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        batches={state.batches || []}
        initialBatchId={qrBatchId}
        notify={notify}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 ${
            toast.type === "error"
              ? "bg-rose-950 text-rose-100 border-rose-700"
              : "bg-sunstone-navy text-white border-sunstone-gold/40"
          }`}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
