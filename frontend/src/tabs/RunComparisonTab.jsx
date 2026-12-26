import React, { useEffect, useState } from "react";
import { Award, Download, GitCompare } from "lucide-react";
import { apiFetch, csvSafe, downloadTextFile } from "../api/client.js";
import { StatusPill } from "../components/Shared.jsx";

export default function RunComparisonTab() {
  const [runs, setRuns] = useState([]);
  const [picked, setPicked] = useState([]);

  useEffect(() => {
    apiFetch("/api/runs")
      .then(({ data }) => {
        const list = data.runs || [];
        setRuns(list);
        if (list.length >= 2) setPicked([list[0].run_id, list[1].run_id]);
        else if (list.length === 1) setPicked([list[0].run_id]);
      })
      .catch(() => {});
  }, []);

  const toggle = (rid) => {
    setPicked((prev) => (prev.includes(rid) ? prev.filter((x) => x !== rid) : [...prev.slice(-3), rid]));
  };

  const selected = runs.filter((r) => picked.includes(r.run_id));
  const best = selected.length ? selected.reduce((a, b) => (a.feasible_calls <= b.feasible_calls ? a : b)) : null;
  const worst = selected.length ? selected.reduce((a, b) => (a.feasible_calls >= b.feasible_calls ? a : b)) : null;
  const speedup = best && worst && best.feasible_calls > 0 ? (worst.feasible_calls / best.feasible_calls).toFixed(1) : null;
  const maxChecks = Math.max(1, ...selected.map((r) => r.feasible_calls || 1));

  const exportCsv = () => {
    if (!selected.length) return;
    const hdr = "run_id,name,algorithm,status,optimal_workers,feasible_calls,total_solve_ms,p95_check_ms,solves_per_sec,peak_mem_kb,utilization_pct\n";
    const rows = selected
      .map((r) => [r.run_id, r.name, r.algorithm, r.status, r.optimal_workers, r.feasible_calls, r.total_solve_ms, r.p95_check_ms, r.solves_per_sec, r.peak_mem_kb, r.utilization_pct].map(csvSafe).join(","))
      .join("\n");
    downloadTextFile("queuefit_run_comparison.csv", hdr + rows, "text/csv");
  };

  return (
    <div className="space-y-4">
      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <GitCompare size={16} className="text-cyan-400" /> Side-by-Side Run Comparison
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">Select 2 to 4 saved runs to compare feasibility checks, runtime, and optimality.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {selected.length >= 2 && speedup && (
            <div className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-mono text-emerald-700 dark:text-emerald-400 font-bold">
              {speedup}× Fewer Checks ({Math.round((1 - best.feasible_calls / Math.max(1, worst.feasible_calls)) * 100)}% cut)
            </div>
          )}
          {selected.length > 0 && (
            <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl surface-subtle border border-[var(--border-color)] text-xs font-semibold hover:opacity-80">
              <Download size={12} /> CSV
            </button>
          )}
        </div>
      </div>

      {/* Selector Chips */}
      <div className="card p-4 space-y-2">
        <div className="text-xs font-semibold text-[var(--text-secondary)]">Pick Runs ({picked.length} selected)</div>
        <div className="flex flex-wrap gap-2">
          {runs.map((r) => {
            const on = picked.includes(r.run_id);
            return (
              <button
                key={r.run_id}
                type="button"
                onClick={() => toggle(r.run_id)}
                className={`px-3 py-1.5 rounded-xl text-xs border transition ${
                  on ? "qf-gradient text-white border-transparent font-bold" : "surface-subtle text-[var(--text-secondary)] border-[var(--border-color)]"
                }`}
              >
                {r.name} · {r.algorithm} ({r.feasible_calls})
              </button>
            );
          })}
          {!runs.length && <span className="text-xs text-[var(--text-secondary)]">Run at least 2 solves in Optimizer to compare them here.</span>}
        </div>
      </div>

      {/* GrowthBook-style Delta Matrix */}
      {selected.length > 0 && (
        <div className="card p-5 overflow-x-auto">
          <table className="w-full text-xs min-w-[600px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-[var(--text-secondary)] border-b border-[var(--border-color)]">
                <th className="py-2 pr-3">Run</th>
                <th className="py-2 px-2">Algorithm</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 px-2 text-right">K*</th>
                <th className="py-2 px-2 text-right">Checks</th>
                <th className="py-2 px-2 text-right">Solve ms</th>
                <th className="py-2 px-2 text-right">p95 ms</th>
                <th className="py-2 px-2 text-right">Solves/s</th>
                <th className="py-2 px-2 text-right">Space (KB)</th>
                <th className="py-2 px-2 text-right">Util %</th>
                <th className="py-2 pl-3 w-36">Relative Checks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]/50">
              {selected.map((r) => {
                const isWinner = best && r.run_id === best.run_id && selected.length >= 2;
                const wPct = Math.max(4, Math.round(((r.feasible_calls || 1) / maxChecks) * 100));
                return (
                  <tr key={r.run_id} className={isWinner ? "bg-emerald-500/8" : ""}>
                    <td className="py-2.5 pr-3 font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        {isWinner && <Award size={14} className="text-emerald-400" />}
                        {r.name}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-mono">{r.algorithm}</td>
                    <td className="py-2.5 px-2"><StatusPill status={r.status} /></td>
                    <td className="py-2.5 px-2 text-right font-mono font-bold">{r.optimal_workers ?? "INF"}</td>
                    <td className="py-2.5 px-2 text-right font-mono font-bold text-cyan-700 dark:text-cyan-400">{r.feasible_calls}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{r.total_solve_ms}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{r.p95_check_ms != null ? Number(r.p95_check_ms).toFixed(4) : "–"}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{r.solves_per_sec ?? "–"}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{r.peak_mem_kb != null ? Number(r.peak_mem_kb).toFixed(2) : "–"}</td>
                    <td className="py-2.5 px-2 text-right font-mono">{r.utilization_pct != null ? `${r.utilization_pct}%` : "–"}</td>
                    <td className="py-2.5 pl-3">
                      <div className="h-3 rounded-full bg-slate-500/15 overflow-hidden">
                        <div className={`h-full rounded-full ${isWinner ? "bg-emerald-400" : "bg-indigo-400"}`} style={{ width: `${wPct}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
