import React, { Suspense, lazy, useEffect, useState } from "react";
import { apiFetch } from "./api/client.js";
import { ALL_NAV_ITEMS, Sidebar } from "./components/Sidebar.jsx";
import { TopBar } from "./components/TopBar.jsx";
import OptimizerTab from "./tabs/OptimizerTab.jsx";

function lazyWithReload(importer) {
  return lazy(() =>
    importer().catch((err) => {
      const msg = String(err?.message || err);
      const isChunkError = /dynamically imported module|Loading chunk|ChunkLoadError/i.test(msg);
      if (isChunkError && typeof window !== "undefined") {
        const key = "qf_chunk_reloaded";
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, "1");
          window.location.reload();
          return new Promise(() => {});
        }
        sessionStorage.removeItem(key);
      }
      throw err;
    })
  );
}

const TimelineTab = lazyWithReload(() => import("./tabs/TimelineTab.jsx"));
const TraceTab = lazyWithReload(() => import("./tabs/TraceTab.jsx"));
const BenchmarksTab = lazyWithReload(() => import("./tabs/BenchmarksTab.jsx"));
const EdgeCasesTab = lazyWithReload(() => import("./tabs/EdgeCasesTab.jsx"));
const DatasetStudioTab = lazyWithReload(() => import("./tabs/DatasetStudioTab.jsx"));
const RunComparisonTab = lazyWithReload(() => import("./tabs/RunComparisonTab.jsx"));
const HistoryAnalyticsTab = lazyWithReload(() => import("./tabs/HistoryAnalyticsTab.jsx"));
const DocsTab = lazyWithReload(() => import("./tabs/DocsTab.jsx"));

class TabErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="card p-6 space-y-2 border-rose-500/40 text-xs">
          <div className="font-bold text-sm text-rose-600 dark:text-rose-400">Something went wrong rendering this tab</div>
          <div className="font-mono text-[var(--text-secondary)]">{this.state.error.message}</div>
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="px-3 py-1.5 rounded-lg qf-gradient text-white font-bold"
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [dark, setDark] = useState(() => localStorage.getItem("queuefit_theme") !== "light");
  const [collapsed, setCollapsed] = useState(() => typeof window !== "undefined" && window.innerWidth < 1024);
  const [activeTab, setActiveTab] = useState("optimizer");
  const [health, setHealth] = useState(null);
  const [storageWarning, setStorageWarning] = useState("");
  const [workloads, setWorkloads] = useState([]);
  const [selectedId, setSelectedId] = useState("sample_2_trap");
  const [lastResult, setLastResult] = useState(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("theme-switching");
    root.classList.toggle("dark", dark);
    localStorage.setItem("queuefit_theme", dark ? "dark" : "light");
    const raf = requestAnimationFrame(() => root.classList.remove("theme-switching"));
    return () => cancelAnimationFrame(raf);
  }, [dark]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 1024) setCollapsed(true);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const refreshWorkloads = async () => {
    try {
      const { data } = await apiFetch("/api/workloads");
      const list = data.workloads || [];
      if (data.storage_warning) setStorageWarning(data.storage_warning);
      else setStorageWarning("");
      // Offline localStorage persistence: mirror custom presets so refreshes never lose them!
      if (data.storage_mode === "memory") {
        const customLocal = list.filter((w) => w.source !== "demo");
        try {
          if (customLocal.length > 0) {
            const fullCustoms = await Promise.all(
              customLocal.slice(0, 20).map(async (w) => {
                const { data: full } = await apiFetch(`/api/workloads/${w.workload_id}`);
                return {
                  name: w.name,
                  category: w.category,
                  unit: w.unit,
                  deadline: w.deadline,
                  lo: w.lo,
                  hi: w.hi,
                  durations: full.durations || full.durations_preview || [],
                  labels: full.labels_preview || [],
                };
              })
            );
            localStorage.setItem("queuefit_offline_presets", JSON.stringify(fullCustoms));
          } else {
            localStorage.removeItem("queuefit_offline_presets");
          }
        } catch {
          /* ignore quota/storage errors */
        }
      }
      setWorkloads(list);
      if (list.length && !list.some((w) => w.workload_id === selectedId)) {
        setSelectedId(list[0].workload_id);
        setLastResult(null);
      }
    } catch {
      /* handled cleanly */
    }
  };

  const restoreOfflinePresetsIfNeeded = async () => {
    try {
      const raw = localStorage.getItem("queuefit_offline_presets");
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!Array.isArray(saved) || !saved.length) return;
      const { data } = await apiFetch("/api/workloads");
      if (data.storage_mode !== "memory") return;
      const existingNames = new Set((data.workloads || []).map((w) => w.name));
      for (const p of saved) {
        if (!existingNames.has(p.name) && Array.isArray(p.durations) && p.durations.length) {
          await apiFetch("/api/workloads", { method: "POST", body: p });
        }
      }
    } catch {
      /* non-fatal */
    }
  };

  const refreshHealth = () => {
    apiFetch("/api/health")
      .then(({ data }) => {
        setHealth(data);
        if (data?.storage_warning) setStorageWarning(data.storage_warning);
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshHealth();
    restoreOfflinePresetsIfNeeded().finally(() => refreshWorkloads());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSeedDemos = async () => {
    await apiFetch("/api/workloads/seed", { method: "POST" });
    refreshWorkloads();
    refreshHealth();
  };

  const activeLabel = ALL_NAV_ITEMS.find((n) => n.id === activeTab)?.label || "Optimizer";

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)]">
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeLabel={activeLabel}
          health={health}
          dark={dark}
          onToggleTheme={() => setDark((d) => !d)}
          onSeedDemos={handleSeedDemos}
        />

        <main className="flex-1 p-3.5 md:p-5 max-w-[1360px] w-full mx-auto space-y-3">
          {storageWarning && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-200 px-4 py-2 text-xs font-medium flex items-center justify-between gap-2">
              <span>{storageWarning}</span>
              <button type="button" onClick={() => setStorageWarning("")} className="font-bold underline shrink-0">Dismiss</button>
            </div>
          )}
          <TabErrorBoundary key={activeTab}>
            <Suspense fallback={<div className="card p-6 text-xs text-[var(--text-secondary)]">Loading…</div>}>
            {activeTab === "optimizer" && (
              <OptimizerTab
                workloads={workloads}
                selectedId={selectedId}
                onSelectWorkload={setSelectedId}
                onRefreshWorkloads={refreshWorkloads}
                lastResult={lastResult}
                onSolved={setLastResult}
                onJumpToTimeline={() => setActiveTab("timeline")}
                onJumpToTrace={() => setActiveTab("trace")}
                onJumpToHistory={() => setActiveTab("history")}
              />
            )}
            {activeTab === "timeline" && <TimelineTab lastResult={lastResult} dark={dark} />}
            {activeTab === "trace" && <TraceTab lastResult={lastResult} />}
            {activeTab === "benchmarks" && <BenchmarksTab dark={dark} />}
            {activeTab === "edge-cases" && <EdgeCasesTab />}
            {activeTab === "datasets" && (
              <DatasetStudioTab
                workloads={workloads}
                onRefreshWorkloads={refreshWorkloads}
                onOpenWorkload={(id) => {
                  setSelectedId(id);
                  setActiveTab("optimizer");
                }}
              />
            )}
            {activeTab === "compare" && <RunComparisonTab />}
            {activeTab === "history" && (
              <HistoryAnalyticsTab
                dark={dark}
                onReplayRun={(res) => {
                  setLastResult(res);
                  setActiveTab("trace");
                }}
              />
            )}
            {activeTab === "docs" && <DocsTab />}
            </Suspense>
          </TabErrorBoundary>
        </main>
      </div>
    </div>
  );
}
