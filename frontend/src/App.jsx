import React, { Suspense, lazy, useEffect, useState } from "react";
import { apiFetch } from "./api/client.js";
import { ALL_NAV_ITEMS, Sidebar } from "./components/Sidebar.jsx";
import { TopBar } from "./components/TopBar.jsx";
import OptimizerTab from "./tabs/OptimizerTab.jsx";

const TimelineTab = lazy(() => import("./tabs/TimelineTab.jsx"));
const TraceTab = lazy(() => import("./tabs/TraceTab.jsx"));
const BenchmarksTab = lazy(() => import("./tabs/BenchmarksTab.jsx"));
const EdgeCasesTab = lazy(() => import("./tabs/EdgeCasesTab.jsx"));
const DatasetStudioTab = lazy(() => import("./tabs/DatasetStudioTab.jsx"));
const RunComparisonTab = lazy(() => import("./tabs/RunComparisonTab.jsx"));
const HistoryAnalyticsTab = lazy(() => import("./tabs/HistoryAnalyticsTab.jsx"));
const DocsTab = lazy(() => import("./tabs/DocsTab.jsx"));

export default function App() {
  const [dark, setDark] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState("optimizer");
  const [health, setHealth] = useState(null);
  const [workloads, setWorkloads] = useState([]);
  const [selectedId, setSelectedId] = useState("sample_2_trap");
  const [lastResult, setLastResult] = useState(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const refreshWorkloads = async () => {
    try {
      const { data } = await apiFetch("/api/workloads");
      const list = data.workloads || [];
      setWorkloads(list);
      if (list.length && !list.some((w) => w.workload_id === selectedId)) {
        setSelectedId(list[0].workload_id);
        setLastResult(null);
      }
    } catch {
      /* handled cleanly */
    }
  };

  const refreshHealth = () => {
    apiFetch("/api/health").then(({ data }) => setHealth(data)).catch(() => {});
  };

  useEffect(() => {
    refreshHealth();
    refreshWorkloads();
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

        <main className="flex-1 p-3.5 md:p-5 max-w-[1360px] w-full mx-auto">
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
            {activeTab === "timeline" && <TimelineTab lastResult={lastResult} />}
            {activeTab === "trace" && <TraceTab lastResult={lastResult} />}
            {activeTab === "benchmarks" && <BenchmarksTab />}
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
                onReplayRun={(res) => {
                  setLastResult(res);
                  setActiveTab("trace");
                }}
              />
            )}
            {activeTab === "docs" && <DocsTab />}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
