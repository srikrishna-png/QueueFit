import React, { useState } from "react";
import { Cpu, Database, Moon, Settings, Sun } from "lucide-react";

export function TopBar({ activeLabel, health, dark, onToggleTheme, onSeedDemos }) {
  const [open, setOpen] = useState(false);
  const isMongo = !!health?.db?.connected;
  const dbLabel = !health
    ? "Checking…"
    : isMongo
    ? `${health.db.mode === "atlas" ? "Atlas" : "Mongo"} · ${health.db.ping_ms ?? "–"} ms`
    : "Built-in Store";

  return (
    <header className="sticky top-0 z-20 h-14 border-b border-[var(--border-color)] bg-[var(--bg-app)]/95 backdrop-blur px-4 md:px-6 flex items-center justify-between gap-3">
      <h1 className="text-lg md:text-xl font-bold tracking-tight text-[var(--text-primary)] truncate">
        {activeLabel}
      </h1>

      <div className="flex items-center gap-2 shrink-0 relative">
        <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-subtle border border-[var(--border-color)] text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap">
          <Cpu size={13} className="text-indigo-400" />
          Option 2 · Worker Pool
        </span>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap ${
            isMongo
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${isMongo ? "bg-emerald-400" : "bg-cyan-400"}`} />
          <Database size={13} />
          <span>{dbLabel}</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title="Toggle light/dark theme"
          className={`w-9 h-9 rounded-xl border flex items-center justify-center transition ${
            dark
              ? "border-amber-500/50 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
              : "border-[var(--border-color)] bg-[var(--bg-surface)] text-indigo-600 hover:opacity-80"
          }`}
        >
          {dark ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          title="Settings & storage details"
          className="w-9 h-9 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] flex items-center justify-center hover:opacity-80"
        >
          <Settings size={16} />
        </button>

        {open && (
          <div className="absolute right-0 top-12 w-72 card p-4 text-xs space-y-2 shadow-2xl z-30">
            <div className="font-bold text-sm text-[var(--text-primary)]">QueueFit Engine &amp; Storage</div>
            <div>Mode: <code className="font-mono">{isMongo ? "MongoDB Connected" : "Offline Memory Store"}</code></div>
            <div>Database: <code className="font-mono">{health?.db?.db_name || "queuefit"}</code></div>
            <div>Saved Queues: <code className="font-mono">{health?.workload_count ?? "–"}</code></div>
            <div>Linear Cap: <code className="font-mono">{health?.max_linear_probes?.toLocaleString?.() || "5,000"}</code></div>
            {health?.db?.error && <div className="text-rose-400">{health.db.error}</div>}
            <div className="pt-2 border-t border-[var(--border-color)]/60 flex justify-between items-center">
              <button
                type="button"
                onClick={() => {
                  onSeedDemos?.();
                  setOpen(false);
                }}
                className="text-cyan-500 font-semibold hover:underline"
              >
                Re-seed Demo Queues
              </button>
              <button type="button" onClick={() => setOpen(false)} className="text-[var(--text-secondary)] hover:underline">
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
