import React, { useEffect, useState } from "react";
import { BarChart3, Clock, Cpu, Download, Play, Zap } from "lucide-react";
import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, LineElement, LogarithmicScale, PointElement, Tooltip } from "chart.js";
import { Bar, Line } from "react-chartjs-2";
import { apiFetch, csvSafe, downloadTextFile } from "../api/client.js";
import { ErrorBanner, KpiCard } from "../components/Shared.jsx";

ChartJS.register(BarElement, CategoryScale, LinearScale, LogarithmicScale, PointElement, LineElement, Tooltip, Legend);

export default function BenchmarksTab({ dark = true }) {
  const [data, setData] = useState(null);
  const [viewMode, setViewMode] = useState("chartjs");
  const [compR, setCompR] = useState(1000000);
  const [compM, setCompM] = useState(50000);
  const [miniJobs, setMiniJobs] = useState(3000);
  const [miniTarget, setMiniTarget] = useState(800);
  const [miniHi, setMiniHi] = useState(100000);
  const [miniRes, setMiniRes] = useState(null);
  const [running, setRunning] = useState(false);
  const [imgStatus, setImgStatus] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/api/benchmarks/latest").then(({ data: d }) => setData(d)).catch((e) => setError(e.message));
  }, []);

  const runMini = async () => {
    setError("");
    setRunning(true);
    try {
      const { data: res } = await apiFetch("/api/benchmarks/run", {
        method: "POST",
        body: { num_jobs: Number(miniJobs), range_hi: Number(miniHi), target_workers: Number(miniTarget) },
      });
      setMiniRes(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const exportSweepCsv = () => {
    if (!data) return;
    const hdr = "range_hi,target_k,binary_calls,theoretical_max,exp_calls,binary_avg_ms,linear_calls,check_speedup\n";
    const body = data.range_sweep
      .map((r) => [r.range_hi, r.target_x_star, r.binary.calls, r.theoretical_max_binary, r.exponential.calls, r.binary.avg_ms, r.linear.true_calls_needed, r.check_speedup].map(csvSafe).join(","))
      .join("\n");
    downloadTextFile("queuefit_benchmarks.csv", hdr + body, "text/csv");
  };

  const pos99 = data?.position_cases?.find((c) => c.case === "99%");
  const sweepLabels = (data?.range_sweep || []).map((r) => r.range_hi.toLocaleString());
  const binUpperBound = Math.ceil(Math.log2(Math.max(2, Number(compR)))) + 1;
  const linAvg = Math.round(Number(compR) * 0.5);

  const tickColor = dark ? "#94a3b8" : "#475569";
  const gridColor = dark ? "rgba(148,163,184,0.12)" : "rgba(71,85,105,0.12)";
  const legendColor = dark ? "#cbd5e1" : "#1e293b";

  const callsChart = data && {
    labels: sweepLabels,
    datasets: [
      { label: "Linear Scan", data: data.range_sweep.map((r) => r.linear.true_calls_needed), borderColor: "#f43f5e", backgroundColor: "#f43f5e", tension: 0.2 },
      { label: "Binary Search", data: data.range_sweep.map((r) => r.binary.calls), borderColor: dark ? "#22d3ee" : "#0284c7", backgroundColor: dark ? "#22d3ee" : "#0284c7", tension: 0.2 },
      { label: "Exponential + Binary", data: data.range_sweep.map((r) => r.exponential.calls), borderColor: dark ? "#a78bfa" : "#7c3aed", backgroundColor: dark ? "#a78bfa" : "#7c3aed", tension: 0.2, borderDash: [5, 4] },
    ],
  };

  return (
    <div className="space-y-4">
      <ErrorBanner message={error} onDismiss={() => setError("")} />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard label="Dataset Size (M)" value={data ? data.m_main.toLocaleString() : "–"} sub="Independent FIFO jobs" icon={BarChart3} tone="blue" />
        <KpiCard label="Binary Calls (1M)" value={data ? data.range_sweep.at(-1)?.binary.calls : "–"} sub="Exact ceil(log2 R) + 1" icon={Cpu} tone="cyan" />
        <KpiCard label="99% Avg Solve" value={pos99 ? `${pos99.binary.avg_ms} ms` : "–"} sub={pos99 ? `p95 check ${pos99.binary.p95_check_ms} ms` : "5 runs avg"} icon={Clock} tone="green" />
        <KpiCard label="Peak Check Speedup" value={pos99 ? `${pos99.check_speedup}×` : "–"} sub={pos99 ? `${pos99.check_reduction_pct}% cut` : "vs Linear"} icon={Zap} tone="amber" />
      </div>

      {data?.theorem_note && (
        <div className="card p-4 text-xs text-[var(--text-secondary)] border-cyan-500/30">
          <strong className="text-cyan-600 dark:text-cyan-400">Methodology Theorem: </strong>{data.theorem_note}
        </div>
      )}

      <div className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Feasibility Checks vs Search Range (M = 50,000)</h2>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-1 rounded-xl surface-subtle text-xs font-semibold">
              <button type="button" onClick={() => setViewMode("chartjs")} className={`px-3 py-1 rounded-lg ${viewMode === "chartjs" ? "qf-gradient text-white" : "text-[var(--text-secondary)]"}`}>Interactive</button>
              <button type="button" onClick={() => setViewMode("png")} className={`px-3 py-1 rounded-lg ${viewMode === "png" ? "qf-gradient text-white" : "text-[var(--text-secondary)]"}`}>PNG Charts</button>
            </div>
            <button type="button" onClick={exportSweepCsv} disabled={!data} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl surface-subtle border border-[var(--border-color)] text-xs font-semibold">
              <Download size={12} /> CSV
            </button>
          </div>
        </div>
        {viewMode === "chartjs" && callsChart ? (
          <div className="relative h-64">
            <Line
              data={callsChart}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  y: { type: "logarithmic", grid: { color: gridColor }, ticks: { color: tickColor } },
                  x: { grid: { color: gridColor }, ticks: { color: tickColor } },
                },
                plugins: { legend: { labels: { color: legendColor } } },
              }}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {["calls_vs_range.png", "time_vs_range.png", "position_invariance.png"].map((img) => {
              const st = imgStatus[img];
              return (
                <div key={img} className="rounded-xl border border-[var(--border-color)] overflow-hidden surface-subtle">
                  {st === "error" ? (
                    <div className="h-44 flex items-center justify-center text-xs text-rose-500">Chart unavailable</div>
                  ) : (
                    <>
                      {st !== "loaded" && <div className="h-44 flex items-center justify-center text-xs text-[var(--text-secondary)]">Loading chart…</div>}
                      <img
                        src={`/api/benchmarks/charts/${img}`}
                        alt={img}
                        onLoad={() => setImgStatus((m) => ({ ...m, [img]: "loaded" }))}
                        onError={() => setImgStatus((m) => ({ ...m, [img]: "error" }))}
                        className={`w-full ${st === "loaded" ? "" : "hidden"}`}
                      />
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {data && (
        <div className="card p-5 space-y-2.5 overflow-x-auto">
          <h3 className="text-sm font-bold">Required Benchmark Table (1% / 50% / 99%, R = [1, 50,000], 5 Runs Avg)</h3>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-[var(--text-secondary)] border-b border-[var(--border-color)]">
                <th className="py-2 pr-1.5">Case</th>
                <th className="py-2 px-1.5 text-right">K*</th>
                <th className="py-2 px-1.5 text-right">Bin</th>
                <th className="py-2 px-1.5 text-right">Exp</th>
                <th className="py-2 px-1.5 text-right">Avg ms</th>
                <th className="py-2 px-1.5 text-right">Min–Max</th>
                <th className="py-2 px-1.5 text-right">p95</th>
                <th className="py-2 px-1.5 text-right">s/s</th>
                <th className="py-2 px-1.5 text-right">KB</th>
                <th className="py-2 px-1.5 text-right">Linear*</th>
                <th className="py-2 pl-1.5 text-right">Speedup (C/T)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]/50 font-mono">
              {data.position_cases.map((c) => (
                <tr key={c.case}>
                  <td className="py-2 pr-1.5 font-sans font-semibold">{c.case}</td>
                  <td className="py-2 px-1.5 text-right">{c.true_x_star.toLocaleString()}</td>
                  <td className="py-2 px-1.5 text-right text-cyan-600 dark:text-cyan-400 font-bold">{c.binary.calls}</td>
                  <td className="py-2 px-1.5 text-right text-violet-600 dark:text-violet-400">{c.exponential.calls}</td>
                  <td className="py-2 px-1.5 text-right">{c.binary.avg_ms}</td>
                  <td className="py-2 px-1.5 text-right text-[var(--text-secondary)] whitespace-nowrap">{c.binary.min_check_ms ?? "–"}–{c.binary.max_check_ms ?? "–"}</td>
                  <td className="py-2 px-1.5 text-right">{c.binary.p95_check_ms}</td>
                  <td className="py-2 px-1.5 text-right">{c.binary.solves_per_sec}</td>
                  <td className="py-2 px-1.5 text-right">{c.binary.aux_space_kb ?? "–"}</td>
                  <td className="py-2 px-1.5 text-right text-rose-500">{c.linear.true_calls_needed.toLocaleString()}*</td>
                  <td className="py-2 pl-1.5 text-right text-emerald-600 dark:text-emerald-400 font-bold whitespace-nowrap">{c.check_speedup}× / {c.time_speedup ?? "–"}×</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data?.range_sweep?.length > 0 && (
        <div className="card p-5 space-y-2.5 overflow-x-auto">
          <h3 className="text-sm font-bold">Search-Range Scaling Sweep (up to [1, 1,000,000])</h3>
          <table className="w-full text-xs min-w-[660px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-[var(--text-secondary)] border-b border-[var(--border-color)]">
                <th className="py-2 pr-2">Range [1, HI]</th>
                <th className="py-2 px-2 text-right">Target K*</th>
                <th className="py-2 px-2 text-right">Bin / Max</th>
                <th className="py-2 px-2 text-right">Exp Calls</th>
                <th className="py-2 px-2 text-right">Avg ms</th>
                <th className="py-2 px-2 text-right">Aux KB</th>
                <th className="py-2 px-2 text-right">Linear*</th>
                <th className="py-2 pl-2 text-right">Check Speedup</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]/50 font-mono">
              {data.range_sweep.map((r) => (
                <tr key={r.range_hi}>
                  <td className="py-2 pr-2 font-semibold">{r.range_hi.toLocaleString()}</td>
                  <td className="py-2 px-2 text-right">{r.target_x_star.toLocaleString()}</td>
                  <td className="py-2 px-2 text-right text-cyan-600 dark:text-cyan-400 font-bold">{r.binary.calls} / {r.theoretical_max_binary}</td>
                  <td className="py-2 px-2 text-right text-violet-600 dark:text-violet-400">{r.exponential.calls}</td>
                  <td className="py-2 px-2 text-right">{r.binary.avg_ms}</td>
                  <td className="py-2 px-2 text-right">{r.binary.aux_space_kb ?? "–"}</td>
                  <td className="py-2 px-2 text-right text-rose-500">{r.linear.true_calls_needed.toLocaleString()}*</td>
                  <td className="py-2 pl-2 text-right text-emerald-600 dark:text-emerald-400 font-bold">{r.check_speedup}×</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data?.item_sweep?.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="card p-5 lg:col-span-7 overflow-x-auto space-y-2.5">
            <h3 className="text-sm font-bold">Job-Count Scaling &amp; Heap Space (R = [1, 1,000,000])</h3>
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-left text-[10px] uppercase text-[var(--text-secondary)] border-b border-[var(--border-color)]">
                  <th className="py-2 pr-2">Jobs (M)</th>
                  <th className="py-2 px-2 text-right">K*</th>
                  <th className="py-2 px-2 text-right">Bin Calls</th>
                  <th className="py-2 px-2 text-right">Avg ms</th>
                  <th className="py-2 px-2 text-right">p95 ms</th>
                  <th className="py-2 pl-2 text-right">Aux KB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]/50">
                {data.item_sweep.map((r) => (
                  <tr key={r.m_jobs}>
                    <td className="py-2 pr-2 font-semibold">{r.m_jobs.toLocaleString()}</td>
                    <td className="py-2 px-2 text-right">{r.target_x_star.toLocaleString()}</td>
                    <td className="py-2 px-2 text-right text-cyan-600 dark:text-cyan-400 font-bold">{r.binary.calls}</td>
                    <td className="py-2 px-2 text-right">{r.binary.avg_ms}</td>
                    <td className="py-2 px-2 text-right">{r.binary.p95_check_ms}</td>
                    <td className="py-2 pl-2 text-right text-emerald-600 dark:text-emerald-400 font-bold">{r.binary.aux_space_kb ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card p-5 lg:col-span-5 space-y-2">
            <h3 className="text-sm font-bold">Solve Time by Job Count (ms)</h3>
            <div className="relative h-56">
              <Bar
                data={{
                  labels: data.item_sweep.map((r) => r.m_jobs.toLocaleString()),
                  datasets: [{ label: "Binary Avg ms", data: data.item_sweep.map((r) => r.binary.avg_ms), backgroundColor: "#22d3ee", borderRadius: 6 }],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: {
                    y: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: tickColor } },
                    x: { grid: { display: false }, ticks: { color: tickColor } },
                  },
                  plugins: { legend: { display: false } },
                }}
              />
            </div>
          </div>
        </div>
      )}

      <div className="card p-5 space-y-3">
        <h3 className="text-sm font-bold">Complexity Playground &amp; Forecast</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <label className="space-y-1">
            <div className="flex justify-between font-mono">
              <span className="text-[var(--text-secondary)]">Search Range (R)</span>
              <strong>{Number(compR).toLocaleString()}</strong>
            </div>
            <input type="range" min="100" max="10000000" step="1000" value={compR} onChange={(e) => setCompR(e.target.value)} className="w-full accent-cyan-400" />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between font-mono">
              <span className="text-[var(--text-secondary)]">Jobs Count (M)</span>
              <strong>{Number(compM).toLocaleString()}</strong>
            </div>
            <input type="range" min="100" max="200000" step="500" value={compM} onChange={(e) => setCompM(e.target.value)} className="w-full accent-indigo-500" />
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
          <div className="surface-subtle rounded-xl p-3.5 border border-cyan-500/30">
            <div className="text-[10px] text-[var(--text-secondary)] uppercase">Binary Upper Bound (⌈log₂ R⌉ + 1)</div>
            <div className="text-2xl font-bold text-cyan-600 dark:text-cyan-400 mt-0.5">{binUpperBound} checks</div>
            <div className="text-[10px] text-[var(--text-secondary)]">~{(binUpperBound * Number(compM) / 1e6).toFixed(2)}M job-ops scale factor</div>
          </div>
          <div className="surface-subtle rounded-xl p-3.5 border border-rose-500/30">
            <div className="text-[10px] text-[var(--text-secondary)] uppercase">Linear Avg (50% of R)</div>
            <div className="text-2xl font-bold text-rose-500 mt-0.5">{linAvg.toLocaleString()} checks</div>
            <div className="text-[10px] text-[var(--text-secondary)]">{Math.round(linAvg / binUpperBound).toLocaleString()}× more evaluations</div>
          </div>
        </div>
        <div className="surface-subtle rounded-xl px-3.5 py-2 text-[11px] text-[var(--text-secondary)]">
          <strong>Auxiliary Memory Contrast:</strong> QueueFit maintains a min-heap scaling as <strong>O(K)</strong> active workers, while Manifest Capacity (<strong>ThresholdFit</strong>) and Corridor Spacing (<strong>CorridorFit</strong>) use <strong>O(1)</strong> aux space.
        </div>
      </div>

      <div className="card p-5 space-y-3">
        <h3 className="text-sm font-bold">Run Safe Live Mini-Benchmark</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">Jobs (M)</span>
            <input type="number" min="50" max="20000" value={miniJobs} onChange={(e) => setMiniJobs(e.target.value)} className="w-full qf-input px-3 py-2 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">Target K*</span>
            <input type="number" min="1" max="20000" value={miniTarget} onChange={(e) => setMiniTarget(e.target.value)} className="w-full qf-input px-3 py-2 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--text-secondary)]">Range HI</span>
            <input type="number" min="100" max="1000000" value={miniHi} onChange={(e) => setMiniHi(e.target.value)} className="w-full qf-input px-3 py-2 font-mono" />
          </label>
          <div className="flex items-end">
            <button type="button" disabled={running} onClick={runMini} className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl qf-gradient text-white px-4 py-2 font-bold disabled:opacity-60">
              <Play size={13} fill="currentColor" /> {running ? "Running…" : "Run Live"}
            </button>
          </div>
        </div>
        {miniRes && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="surface-subtle rounded-xl p-3">Binary: <strong className="text-cyan-600 dark:text-cyan-400">{miniRes.binary.feasible_calls} calls</strong> ({miniRes.binary.total_solve_ms} ms · {miniRes.binary.peak_mem_kb ?? "–"} KB)</div>
            <div className="surface-subtle rounded-xl p-3">Exponential: <strong className="text-violet-600 dark:text-violet-400">{miniRes.exponential.feasible_calls} calls</strong> ({miniRes.exponential.total_solve_ms} ms · {miniRes.exponential.peak_mem_kb ?? "–"} KB)</div>
            <div className="surface-subtle rounded-xl p-3">Linear needed: <strong className="text-rose-500">{miniRes.linear_true_calls.toLocaleString()} calls</strong></div>
          </div>
        )}
      </div>
    </div>
  );
}
