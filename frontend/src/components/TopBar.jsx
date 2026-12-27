import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Clock, Cpu, Database, ExternalLink, MapPin, Moon, Settings, Sun, Truck } from "lucide-react";

export function TopBar({ activeLabel, health, dark, onToggleTheme, onSeedDemos }) {
  const [openMenu, setOpenMenu] = useState(null); // "engine" | "settings" | null
  const popRef = useRef(null);

  useEffect(() => {
    if (!openMenu) return undefined;
    const onDown = (e) => {
      if (popRef.current && !popRef.current.contains(e.target)) setOpenMenu(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  const isMongo = !!health?.db?.connected;
  const storage = health?.db?.storage;
  const dbLabel = !health
    ? "Checking…"
    : isMongo
    ? `${health.db.mode === "atlas" ? "Atlas" : "Mongo"} · ${health.db.ping_ms ?? "–"} ms`
    : "Built-in Store";

  return (
    <header className="sticky top-0 z-20 h-14 border-b border-[var(--border-color)] bg-[var(--bg-app)]/95 backdrop-blur px-4 md:px-6 flex items-center justify-between gap-3">
      <h1 className="text-base sm:text-lg md:text-xl font-bold tracking-tight text-[var(--text-primary)] truncate min-w-0">
        {activeLabel}
      </h1>

      <div ref={popRef} className="flex items-center gap-2 shrink-0 relative">
        <div className="relative hidden md:block">
          <button
            type="button"
            onClick={() => setOpenMenu((v) => (v === "engine" ? null : "engine"))}
            aria-expanded={openMenu === "engine"}
            aria-label="Switch companion ThresholdFit app"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-subtle border border-[var(--border-color)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
          >
            <Cpu size={13} className="text-indigo-500 dark:text-indigo-400" />
            <span>Worker Pool</span>
            <ChevronDown size={13} className="opacity-70" />
          </button>
          {openMenu === "engine" && (
            <div className="absolute right-0 top-11 w-80 card p-2 text-xs shadow-2xl z-30 space-y-1">
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                ThresholdFit Trifecta
              </div>
              <a
                href="https://thresholdfit.vercel.app"
                target="_blank"
                rel="noreferrer"
                className="p-2.5 rounded-xl flex items-start gap-2.5 hover:bg-slate-500/10 transition"
              >
                <Truck size={15} className="text-indigo-400 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold flex items-center justify-between gap-2">
                    <span>Manifest Capacity</span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                      Live <ExternalLink size={10} />
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    O(M) ordered load-and-split · ThresholdFit
                  </div>
                </div>
              </a>
              <div className="p-2.5 rounded-xl flex items-start gap-2.5 bg-indigo-500/12 border border-indigo-500/25">
                <Clock size={15} className="text-cyan-500 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold flex items-center justify-between gap-2">
                    <span>Worker Pool Sizing</span>
                    <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 shrink-0">
                      Active
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    O(M log k) min-heap FIFO simulation · QueueFit
                  </div>
                </div>
              </div>
              <a
                href="https://corridorfit-flame.vercel.app"
                target="_blank"
                rel="noreferrer"
                className="p-2.5 rounded-xl flex items-start gap-2.5 hover:bg-slate-500/10 transition"
              >
                <MapPin size={15} className="text-emerald-500 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold flex items-center justify-between gap-2">
                    <span>Corridor Spacing</span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                      Live <ExternalLink size={10} />
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 whitespace-nowrap">
                    Max-min greedy spacing · CorridorFit
                  </div>
                </div>
              </a>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpenMenu((v) => (v === "settings" ? null : "settings"))}
          aria-expanded={openMenu === "settings"}
          aria-label="Database connection details"
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap ${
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
          aria-label="Toggle light/dark theme"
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
          onClick={() => setOpenMenu((v) => (v === "settings" ? null : "settings"))}
          title="Settings & storage details"
          aria-label="Settings and storage details"
          aria-expanded={openMenu === "settings"}
          className="w-9 h-9 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] flex items-center justify-center hover:opacity-80"
        >
          <Settings size={16} />
        </button>

        {openMenu === "settings" && (
          <div className="absolute right-0 top-12 w-76 card p-4 text-xs space-y-2 shadow-2xl z-30">
            <div className="font-bold text-sm text-[var(--text-primary)]">QueueFit Engine &amp; Storage</div>
            <div>Mode: <code className="font-mono">{isMongo ? "MongoDB Connected" : "Offline Memory Store"}</code></div>
            <div>Database: <code className="font-mono">{health?.db?.db_name || "queuefit"}</code></div>
            <div>Host: <code className="font-mono">{health?.db?.host || "in-memory"}</code></div>
            <div>Saved Queues: <code className="font-mono">{health?.workload_count ?? "–"}</code></div>
            <div>Linear Cap: <code className="font-mono">{health?.max_linear_probes?.toLocaleString?.() || "5,000"}</code></div>
            {isMongo && storage?.total_mb != null && (
              <div className="pt-1 space-y-1">
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="text-[var(--text-secondary)]">Atlas M0 Storage</span>
                  <span>{storage.total_mb} / {storage.quota_mb} MB ({storage.quota_pct}%)</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-500/20 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${storage.quota_pct > 80 ? "bg-rose-500" : storage.quota_pct > 50 ? "bg-amber-400" : "bg-emerald-400"}`}
                    style={{ width: `${Math.max(2, storage.quota_pct)}%` }}
                  />
                </div>
              </div>
            )}
            {health?.db?.error && <div className="text-rose-500 dark:text-rose-400">{health.db.error}</div>}
            <div className="pt-2 border-t border-[var(--border-color)]/60 flex justify-between items-center">
              <button
                type="button"
                onClick={() => {
                  onSeedDemos?.();
                  setOpenMenu(null);
                }}
                className="text-cyan-600 dark:text-cyan-400 font-semibold hover:underline"
              >
                Re-seed Demo Queues
              </button>
              <button type="button" onClick={() => setOpenMenu(null)} className="text-[var(--text-secondary)] hover:underline">
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
