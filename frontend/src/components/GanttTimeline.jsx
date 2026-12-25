import React from "react";

const BLOCK_COLORS = [
  "bg-indigo-500/85",
  "bg-cyan-600/85",
  "bg-violet-500/85",
  "bg-blue-500/85",
  "bg-emerald-600/85",
  "bg-teal-600/85",
];

export function GanttTimeline({ schedule, workers, deadline, unit = "min" }) {
  if (!schedule || schedule.length === 0) {
    return (
      <div className="surface-subtle rounded-xl p-6 text-center text-xs text-[var(--text-secondary)]">
        No job schedule to display for this queue size (schedules render for ≤ 300 jobs).
      </div>
    );
  }

  const maxTime = Math.max(deadline, ...schedule.map((s) => s.finish), 1);
  const scaleMax = Math.ceil(maxTime * 1.05);
  const deadlinePct = Math.max(0, Math.min(99, (deadline / scaleMax) * 100));
  const rowCount = Math.max(workers || 1, ...schedule.map((s) => s.worker + 1));
  const rows = Array.from({ length: rowCount }, (_, w) =>
    schedule.filter((s) => s.worker === w).sort((a, b) => a.start - b.start)
  );

  return (
    <div className="overflow-x-auto pb-1">
      <div className="min-w-[420px] space-y-2.5">
        {/* Deadline label aligned accurately to the dashed line */}
        <div className="flex items-center gap-2.5">
          <div className="w-[70px] shrink-0" />
          <div className="relative flex-1 h-4 text-[10px] font-mono text-[var(--text-secondary)]">
            <span className="absolute left-0 top-0">0 {unit}</span>
            <span
              className="absolute top-0 -translate-x-1/2 text-rose-600 dark:text-rose-400 font-bold whitespace-nowrap"
              style={{ left: `${Math.max(18, Math.min(82, deadlinePct))}%` }}
            >
              T = {deadline} {unit}
            </span>
            <span className="absolute right-0 top-0">{scaleMax} {unit}</span>
          </div>
        </div>

        <div className="relative space-y-2">
          {rows.map((jobs, w) => (
            <div key={w} className="flex items-center gap-2.5">
              <div className="w-[70px] shrink-0 text-[11px] font-mono font-semibold text-[var(--text-secondary)]">
                Worker {w + 1}
              </div>
              <div className="relative flex-1 h-9 rounded-lg bg-slate-500/12 border border-[var(--border-color)]/60 overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 w-px border-l-2 border-dashed border-rose-500/90 dark:border-rose-400/90 z-10 pointer-events-none"
                  style={{ left: `${deadlinePct}%` }}
                />
                {jobs.map((job) => {
                  const left = (job.start / scaleMax) * 100;
                  const width = Math.max(1.4, (job.duration / scaleMax) * 100);
                  const cls = job.missed_deadline
                    ? "bg-rose-600/95 ring-1 ring-rose-300"
                    : BLOCK_COLORS[job.job_index % BLOCK_COLORS.length];
                  return (
                    <div
                      key={job.job_index}
                      title={`${job.label}: start ${job.start} → finish ${job.finish} ${unit} (dur ${job.duration} ${unit})${
                        job.missed_deadline ? " · MISSED DEADLINE" : ""
                      }`}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      className={`absolute top-1 bottom-1 rounded-md px-1.5 flex items-center text-[10px] font-mono font-bold text-white truncate transition-all duration-150 ${cls}`}
                    >
                      <span className="truncate">{width > 8 ? `${job.label} (${job.duration})` : job.duration}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
