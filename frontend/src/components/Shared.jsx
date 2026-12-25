import React from "react";

const STATUS_MAP = {
  OPTIMAL: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35",
  INFEASIBLE: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40",
  EMPTY_DEMAND: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30",
  INVALID_INPUT: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40",
  CAPPED: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40",
};

const TONES = {
  blue: "bg-indigo-500/15 text-indigo-500 dark:text-indigo-400",
  cyan: "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
  green: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  red: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  amber: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
};

export function StatusPill({ status }) {
  const cls = STATUS_MAP[status] || STATUS_MAP.EMPTY_DEMAND;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${cls}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {(status || "READY").replaceAll("_", " ")}
    </span>
  );
}

export function KpiCard({ label, value, sub, icon: Icon, tone = "blue" }) {
  return (
    <div className="card px-4 py-3.5 flex items-center gap-3 min-w-0">
      {Icon && (
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${TONES[tone] || TONES.blue}`}>
          <Icon size={17} />
        </div>
      )}
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-[var(--text-secondary)] truncate">{label}</div>
        <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] leading-tight mt-0.5">
          {value}
        </div>
        {sub && <div className="text-[10px] text-[var(--text-secondary)] truncate mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}

export function ErrorBanner({ message, onDismiss }) {
  if (!message) return null;
  return (
    <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200 px-4 py-2.5 text-xs flex items-center justify-between gap-3">
      <span>{message}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="font-bold underline shrink-0">
          Dismiss
        </button>
      )}
    </div>
  );
}

export function RangeBar({ lo, mid, hi, domainLo, domainHi, feasible }) {
  const span = Math.max(1, domainHi - domainLo);
  const leftPct = Math.max(0, Math.min(100, ((lo - domainLo) / span) * 100));
  const widthPct = Math.max(2, Math.min(100 - leftPct, ((hi - lo) / span) * 100));
  const midPct = Math.max(0, Math.min(100, ((mid - domainLo) / span) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-[10px] font-mono text-[var(--text-secondary)]">
        <span>LO {domainLo}</span>
        <span>
          Active [{lo}, {hi}] · mid = <strong className="text-[var(--text-primary)]">{mid}</strong>
        </span>
        <span>HI {domainHi}</span>
      </div>
      <div className="relative h-6 rounded-full bg-slate-500/15 overflow-hidden">
        <div
          className="absolute top-0 bottom-0 bg-indigo-500/35 border-x border-indigo-400 transition-all duration-200"
          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
        />
        <div
          className={`absolute top-1 bottom-1 w-2.5 -ml-1 rounded-full transition-all duration-200 ${
            feasible ? "bg-emerald-400 shadow-[0_0_10px_#34d399]" : "bg-rose-400 shadow-[0_0_10px_#fb7185]"
          }`}
          style={{ left: `${midPct}%` }}
        />
      </div>
    </div>
  );
}
