import React, { useEffect, useMemo, useState } from "react";
import { CategoryScale, Chart as ChartJS, Legend, LinearScale, LineElement, PointElement, Tooltip } from "chart.js";
import { Line } from "react-chartjs-2";
import { CheckCircle2, Download, Sliders, XCircle } from "lucide-react";
import { csvSafe, downloadTextFile } from "../api/client.js";
import { DonutRing } from "../components/DonutRing.jsx";
import { GanttTimeline } from "../components/GanttTimeline.jsx";
import { simulateWorkerPoolJS } from "../utils/workerSim.js";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

export default function TimelineTab({ lastResult, dark = true }) {
  const durations = lastResult?.slider_durations || null;
  const labels = lastResult?.slider_labels || [];
  const unit = lastResult?.unit || "min";
  const baseDeadline = lastResult?.deadline || 60;
  const optimal = lastResult?.optimal_workers || 1;
  const sensPoints = lastResult?.sensitivity_points || [];

  const [workers, setWorkers] = useState(Math.max(1, optimal));
  const [simDeadline, setSimDeadline] = useState(baseDeadline);

  useEffect(() => {
    setWorkers(Math.max(1, lastResult?.optimal_workers || lastResult?.hi || 1));
    setSimDeadline(lastResult?.deadline || 60);
  }, [lastResult]);

  const maxSlider = useMemo(() => {
    if (!durations || durations.length === 0) return 10;
    return Math.min(24, Math.max(durations.length, optimal + 3));
  }, [durations, optimal]);

  const maxDeadline = useMemo(() => {
    if (!durations || durations.length === 0) return 120;
    const total = durations.reduce((a, b) => a + b, 0);
    return Math.max(baseDeadline * 2, Math.min(total, baseDeadline * 3));
  }, [durations, baseDeadline]);

  const sim = useMemo(() => {
    if (!durations) return null;
    return simulateWorkerPoolJS(durations, simDeadline, workers, labels);
  }, [durations, simDeadline, workers, labels]);

  const exportScheduleCsv = () => {
    if (!sim?.schedule?.length) return;
    const hdr = "worker,job_index,job_label,start,duration,finish,status\n";
    const rows = sim.schedule
      .map((s) =>
        [s.worker + 1, s.job_index + 1, s.label, s.start, s.duration, s.finish, s.missed_deadline ? "MISSED" : "OK"]
          .map(csvSafe)
          .join(",")
      )
      .join("\n");
    downloadTextFile("queuefit_worker_schedule.csv", hdr + rows, "text/csv");
  };

  const tickColor = dark ? "#94a3b8" : "#475569";
  const gridColor = dark ? "rgba(148,163,184,0.12)" : "rgba(71,85,105,0.12)";
  const legendColor = dark ? "#cbd5e1" : "#1e293b";

  const sensChart = useMemo(() => {
    if (!sensPoints.length) return null;
    return {
      labels: sensPoints.map((p) => `T=${p.deadline}`),
      datasets: [
        {
          label: "Exact Min Workers (K*)",
          data: sensPoints.map((p) => p.workers),
          borderColor: dark ? "#22d3ee" : "#0284c7",
          backgroundColor: dark ? "#22d3ee" : "#0284c7",
          tension: 0.25,
          spanGaps: true,
        },
        {
          label: "Naive ceil(sum / T)",
          data: sensPoints.map((p) => p.naive),
          borderColor: "#f59e0b",
          backgroundColor: "#f59e0b",
          borderDash: [5, 4],
          tension: 0.25,
        },
      ],
    };
  }, [sensPoints, dark]);

  if (!lastResult || !durations) {
    return (
      <div className="card p-6 text-sm text-[var(--text-secondary)]">
        Solve a queue of ≤ 300 jobs in <strong>Optimizer</strong> first to drag the live worker-count &amp; deadline sliders and inspect the <code>K* vs T</code> curve.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="card p-5 lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <Sliders size={16} className="text-cyan-400" /> Dual What-If Simulator (K &amp; Deadline T)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Drag both <strong>Workers (K)</strong> and <strong>Deadline (T)</strong> live — pure JS mirror of <code>heapq</code> (0 API calls).
              </p>
            </div>
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-bold ${
                sim?.feasible
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35"
                  : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35"
              }`}
            >
              {sim?.feasible ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              {sim?.feasible ? `PASSES (${sim.makespan}/${simDeadline})` : `MISSES (${sim?.makespan}/${simDeadline})`}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-[var(--text-secondary)]">Workers (K)</span>
                <strong className="text-indigo-500 dark:text-indigo-400">
                  {workers} {lastResult.optimal_workers === workers && simDeadline === baseDeadline ? "← K*" : ""}
                </strong>
              </div>
              <input type="range" min="1" max={maxSlider} value={workers} onChange={(e) => setWorkers(Number(e.target.value))} className="w-full accent-indigo-500" />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-[var(--text-secondary)]">Deadline (T)</span>
                <strong className="text-cyan-600 dark:text-cyan-400">
                  {simDeadline} {simDeadline === baseDeadline ? "(base)" : ""}
                </strong>
              </div>
              <input type="range" min="1" max={Math.max(20, maxDeadline)} value={simDeadline} onChange={(e) => setSimDeadline(Number(e.target.value))} className="w-full accent-cyan-400" />
            </label>
          </div>

          {!sim?.feasible && sim?.offendingJob !== null && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-200">
              First missed job: <strong>{labels[sim.offendingJob] || `Job #${sim.offendingJob + 1}`}</strong> finishes at{" "}
              <strong className="font-mono">{sim.offendingFinish}</strong> &gt; deadline <strong className="font-mono">{simDeadline}</strong>.
            </div>
          )}
        </div>

        <div className="card p-5 lg:col-span-4 flex flex-col items-center justify-center gap-2">
          <DonutRing pct={sim?.utilizationPct ?? 0} feasible={!!sim?.feasible} label="Utilization" sub={`Slack: ${sim?.slack ?? 0}`} size={136} />
          <div className="text-[11px] font-mono text-[var(--text-secondary)]">
            Makespan {sim?.makespan ?? 0} / {simDeadline}
          </div>
        </div>
      </div>

      <div className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">Live FIFO Worker Timeline ({workers} workers, T={simDeadline})</h3>
          <button
            type="button"
            onClick={exportScheduleCsv}
            disabled={!sim?.schedule?.length}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-subtle border border-[var(--border-color)] text-xs font-semibold hover:opacity-80 disabled:opacity-50"
          >
            <Download size={13} /> Download Schedule CSV
          </button>
        </div>
        <GanttTimeline schedule={sim?.schedule || []} workers={workers} deadline={simDeadline} unit={unit} />
      </div>

      {sensChart && (
        <div className="card p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold">Sensitivity Trade-Off Curve (K* vs Deadline T)</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Shows how minimum required workers drop as you relax deadline <code>T</code>, compared against naive <code>ceil(sum / T)</code>.
            </p>
          </div>
          <div className="relative h-64">
            <Line
              data={sensChart}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  y: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: tickColor, precision: 0 } },
                  x: { grid: { color: gridColor }, ticks: { color: tickColor } },
                },
                plugins: { legend: { labels: { color: legendColor } } },
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
