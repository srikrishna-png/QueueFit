import React from "react";

export function DonutRing({ pct = 0, label = "Utilization", sub = "", size = 126, feasible = true }) {
  const raw = Number(pct) || 0;
  const clamped = Math.max(0, Math.min(100, raw));
  const stroke = 11;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const overloaded = !feasible || raw > 100;
  const color = overloaded ? "#f43f5e" : clamped >= 85 ? "#10b981" : clamped >= 55 ? "#22d3ee" : clamped > 0 ? "#6366f1" : "#64748b";

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - clamped / 100)}
          className="transition-all duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`text-lg font-bold font-mono tabular-nums leading-none ${overloaded ? "text-rose-500 dark:text-rose-400" : "text-[var(--text-primary)]"}`}>
          {Number.isFinite(Number(pct)) ? `${raw.toFixed(1)}%` : "–"}
        </span>
        <span className="text-[10px] font-semibold text-[var(--text-secondary)] mt-1">{label}</span>
        {sub && <span className="text-[9px] text-[var(--text-secondary)]/80">{sub}</span>}
      </div>
    </div>
  );
}
