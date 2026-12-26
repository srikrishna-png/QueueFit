import React, { useEffect, useState } from "react";
import { ArcElement, BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import { Download, Play, Printer, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { ErrorBanner, StatusPill } from "../components/Shared.jsx";

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

export default function HistoryAnalyticsTab({ onReplayRun, dark = true }) {
  const [range, setRange] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    apiFetch(`/api/analytics?range=${range}&status=${statusFilter}`)
      .then(({ data: d }) => setData(d))
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, statusFilter]);

  const handleReplay = async (rid) => {
    setError("");
    try {
      const { data: full } = await apiFetch(`/api/runs/${rid}`);
      if (full?.result) onReplayRun(full.result);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleDelete = async (rid) => {
    setError("");
    try {
      await apiFetch(`/api/runs/${rid}`, { method: "DELETE" });
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const outcomes = data?.outcomes || {};
  const donutData = {
    labels: Object.keys(outcomes).length ? Object.keys(outcomes) : ["NO RUNS"],
    datasets: [
      {
        data: Object.keys(outcomes).length ? Object.values(outcomes) : [1],
        backgroundColor: Object.keys(outcomes).length
          ? Object.keys(outcomes).map((k) => (k === "OPTIMAL" ? "#10b981" : k === "INFEASIBLE" ? "#f43f5e" : "#f59e0b"))
          : ["#334155"],
        borderWidth: 0,
      },
    ],
  };

  const buckets = data?.size_buckets || { "<=10": 0, "11-50": 0, "51-500": 0, ">500": 0 };
  const barData = {
    labels: Object.keys(buckets),
    datasets: [{ label: "Runs", data: Object.values(buckets), backgroundColor: "#6366f1", borderRadius: 6 }],
  };

  const tickColor = dark ? "#94a3b8" : "#475569";
  const gridColor = dark ? "rgba(148,163,184,0.12)" : "rgba(71,85,105,0.12)";
  const legendColor = dark ? "#cbd5e1" : "#1e293b";

  return (
    <div className="space-y-4">
      <ErrorBanner message={error} onDismiss={() => setError("")} />
      <div className="hidden print:block pb-3 border-b border-slate-300">
        <h1 className="text-2xl font-bold">QueueFit — Worker Pool Optimization Report</h1>
        <p className="text-xs text-slate-600">Option 2: Batch-Queue Concurrency Sizing · Filter: {range} / {statusFilter} · Generated {new Date().toLocaleString()}</p>
      </div>
      {/* Exact ThresholdFit Filter Bar */}
      <div className="card p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {[["today", "Today"], ["7d", "Last 7d"], ["30d", "Last 30d"], ["all", "All Time"]].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setRange(k)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                range === k ? "qf-gradient text-white" : "surface-subtle text-[var(--text-secondary)]"
              }`}
            >
              {lbl}
            </button>
          ))}
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="qf-input px-3 py-1.5 text-xs">
            <option value="all">All Statuses</option>
            <option value="OPTIMAL">OPTIMAL</option>
            <option value="INFEASIBLE">INFEASIBLE</option>
          </select>
        </div>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl qf-gradient text-white text-xs font-bold">
          <Printer size={13} /> Print / Save PDF Report
        </button>
      </div>

      {/* 6 Bold KPI Tiles (incl. p95, Cut %, Peak Space) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          ["TOTAL RUNS", data?.total_runs ?? 0],
          ["AVG CHECKS", data?.avg_checks ?? 0],
          ["AVG CUT %", data?.avg_check_reduction_pct != null ? `${data.avg_check_reduction_pct}%` : "–"],
          ["AVG p95 CHECK", `${data?.avg_p95_ms ?? 0} ms`],
          ["AVG PEAK SPACE", data?.avg_peak_mem_kb != null ? `${data.avg_peak_mem_kb} KB` : "–"],
          ["AVG SOLVE TIME", `${data?.avg_solve_ms ?? 0} ms`],
        ].map(([lbl, val]) => (
          <div key={lbl} className="card p-4 space-y-1">
            <div className="text-[10px] font-bold tracking-wider text-indigo-400">{lbl}</div>
            <div className="text-xl font-bold font-mono tabular-nums">{val}</div>
          </div>
        ))}
      </div>

      {data?.by_algorithm?.length > 0 && (
        <div className="card p-4 overflow-x-auto space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Breakdown by Algorithm</h3>
          <table className="w-full text-xs min-w-[460px] font-mono">
            <thead>
              <tr className="text-left text-[10px] uppercase text-[var(--text-secondary)] border-b border-[var(--border-color)]">
                <th className="py-1.5">Algorithm</th><th className="py-1.5 text-right">Runs</th><th className="py-1.5 text-right">Avg Checks</th><th className="py-1.5 text-right">Avg ms</th><th className="py-1.5 text-right">Avg p95 ms</th><th className="py-1.5 text-right">Avg Space (KB)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]/40">
              {data.by_algorithm.map((a) => (
                <tr key={a.algorithm}>
                  <td className="py-1.5 font-semibold">{a.algorithm}</td>
                  <td className="py-1.5 text-right">{a.count}</td>
                  <td className="py-1.5 text-right text-cyan-600 dark:text-cyan-400">{a.avg_checks}</td>
                  <td className="py-1.5 text-right">{a.avg_ms}</td>
                  <td className="py-1.5 text-right">{a.avg_p95_ms}</td>
                  <td className="py-1.5 text-right">{a.avg_peak_mem_kb ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card p-5 space-y-2">
          <h3 className="text-sm font-bold">Outcome Distribution</h3>
          <div className="relative h-56 flex items-center justify-center">
            {Object.keys(outcomes).length > 0 ? (
              <Doughnut data={donutData} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { color: legendColor } } } }} />
            ) : (
              <div className="text-xs text-[var(--text-secondary)]">No runs yet.</div>
            )}
          </div>
        </div>
        <div className="card p-5 space-y-2">
          <h3 className="text-sm font-bold">Queue Size Buckets</h3>
          <div className="relative h-56">
            <Bar
              data={barData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  y: { beginAtZero: true, ticks: { color: tickColor, precision: 0 }, grid: { color: gridColor } },
                  x: { ticks: { color: tickColor }, grid: { display: false } },
                },
                plugins: { legend: { display: false } },
              }}
            />
          </div>
        </div>
      </div>

      {/* Audit Log + Replay + Exports */}
      <div className="card p-5 overflow-x-auto space-y-2.5">
        <h3 className="text-sm font-bold">Saved Runs Audit Log</h3>
        <table className="w-full text-xs min-w-[640px]">
          <thead>
            <tr className="text-left text-[10px] uppercase text-[var(--text-secondary)] border-b border-[var(--border-color)]">
              <th className="py-2 pr-2">Queue</th>
              <th className="py-2 px-1.5">Algo</th>
              <th className="py-2 px-1.5">Status</th>
              <th className="py-2 px-1.5 text-right">K*</th>
              <th className="py-2 px-1.5 text-right">Checks</th>
              <th className="py-2 px-1.5 text-right">ms</th>
              <th className="py-2 px-1.5 text-right">p95</th>
              <th className="py-2 px-1.5 text-right">Solves/s</th>
              <th className="py-2 px-1.5 text-right">KB</th>
              <th className="py-2 pl-1.5 text-right no-print">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-color)]/50">
            {(data?.runs || []).map((r) => (
              <tr key={r.run_id}>
                <td className="py-2 pr-2 font-semibold">{r.name}</td>
                <td className="py-2 px-1.5 font-mono text-[11px]">{r.algorithm}</td>
                <td className="py-2 px-1.5"><StatusPill status={r.status} /></td>
                <td className="py-2 px-1.5 text-right font-mono">{r.optimal_workers ?? "INF"}</td>
                <td className="py-2 px-1.5 text-right font-mono">{r.feasible_calls}</td>
                <td className="py-2 px-1.5 text-right font-mono">{r.total_solve_ms}</td>
                <td className="py-2 px-1.5 text-right font-mono">{r.p95_check_ms != null ? Number(r.p95_check_ms).toFixed(4) : "–"}</td>
                <td className="py-2 px-1.5 text-right font-mono">{r.solves_per_sec ?? "–"}</td>
                <td className="py-2 px-1.5 text-right font-mono">{r.peak_mem_kb != null ? Number(r.peak_mem_kb).toFixed(2) : "–"}</td>
                <td className="py-2 pl-1.5 text-right whitespace-nowrap no-print space-x-1">
                  <button type="button" onClick={() => handleReplay(r.run_id)} aria-label={`Replay ${r.name}`} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 font-semibold" title="Replay in Algorithm Trace">
                    <Play size={11} /> Replay
                  </button>
                  <a href={`/api/runs/${r.run_id}/export?format=json`} className="inline-flex items-center px-1.5 py-1 rounded surface-subtle text-[var(--text-secondary)]" title="Download JSON">
                    <Download size={11} />
                  </a>
                  <a href={`/api/runs/${r.run_id}/export?format=csv`} className="inline-flex items-center px-1.5 py-1 rounded surface-subtle text-[var(--text-secondary)]" title="Download CSV Trace">
                    CSV
                  </a>
                  <button type="button" onClick={() => handleDelete(r.run_id)} aria-label={`Delete ${r.name}`} className="inline-flex items-center p-1 text-[var(--text-secondary)] hover:text-rose-500" title="Delete">
                    <Trash2 size={12} />
                  </button>
                </td>
              </tr>
            ))}
            {!(data?.runs || []).length && (
              <tr><td colSpan={10} className="py-4 text-center text-[var(--text-secondary)]">No matching runs.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
