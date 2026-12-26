import React, { useEffect, useState } from "react";
import { Download, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { csvSafe, downloadTextFile } from "../api/client.js";
import { RangeBar } from "../components/Shared.jsx";

const ALGO_LABELS = {
  binary_min: "Binary Search (min)",
  exponential_min: "Exponential + Binary",
  linear_min: "Linear Scan (Naive)",
};

export default function TraceTab({ lastResult }) {
  const trace = lastResult?.solve?.trace || [];
  const linTrace = lastResult?.linear_compare?.trace || [];
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [lastResult]);

  useEffect(() => {
    if (!playing || trace.length === 0) return undefined;
    const t = setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= trace.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 650);
    return () => clearInterval(t);
  }, [playing, trace.length]);

  useEffect(() => {
    const onKey = (e) => {
      if (trace.length === 0 || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "ArrowRight") setStepIdx((p) => Math.min(trace.length - 1, p + 1));
      else if (e.key === "ArrowLeft") setStepIdx((p) => Math.max(0, p - 1));
      else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === "r") {
        setPlaying(false);
        setStepIdx(0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trace.length]);

  if (!lastResult || trace.length === 0) {
    return (
      <div className="card p-6 text-sm text-[var(--text-secondary)]">
        Run a solve in <strong>Optimizer</strong> first to step through the Binary / Exponential Search trace.
      </div>
    );
  }

  const cur = trace[Math.min(stepIdx, trace.length - 1)];
  const strip = lastResult.monotonicity_strip || [];
  const pluralChecks = (n) => `${n} ${n === 1 ? "check" : "checks"}`;

  const exportTraceCsv = () => {
    const hdr = "step,lo,hi,mid,feasible,check_ms,note\n";
    const rows = trace
      .map((s) => [s.step, s.lo, s.hi, s.mid, s.feasible, s.check_ms, s.note].map(csvSafe).join(","))
      .join("\n");
    downloadTextFile("queuefit_trace.csv", hdr + rows, "text/csv");
  };

  return (
    <div className="space-y-4">
      {/* Interactive Debugger Controls */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">Time-Travel Algorithm Debugger</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Shortcuts: <code>Space</code> Play/Pause · <code>← / →</code> Step · <code>R</code> Reset
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setStepIdx(0)} className="p-2 rounded-lg surface-subtle hover:opacity-80" title="Reset (R)">
              <RotateCcw size={14} />
            </button>
            <button type="button" onClick={() => setStepIdx((p) => Math.max(0, p - 1))} className="p-2 rounded-lg surface-subtle hover:opacity-80" title="Prev">
              <SkipBack size={14} />
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="px-3.5 py-1.5 rounded-lg qf-gradient text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              {playing ? <Pause size={13} /> : <Play size={13} fill="currentColor" />}
              {playing ? "Pause" : "Play"}
            </button>
            <button type="button" onClick={() => setStepIdx((p) => Math.min(trace.length - 1, p + 1))} className="p-2 rounded-lg surface-subtle hover:opacity-80" title="Next">
              <SkipForward size={14} />
            </button>
            <button type="button" onClick={exportTraceCsv} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg surface-subtle border border-[var(--border-color)] text-xs font-semibold hover:opacity-80" title="Export Trace CSV">
              <Download size={12} /> CSV
            </button>
          </div>
        </div>

        <RangeBar
          lo={cur.lo}
          mid={cur.mid}
          hi={cur.hi}
          domainLo={lastResult.lo}
          domainHi={lastResult.hi}
          feasible={cur.feasible}
        />

        <div className="surface-subtle rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-mono font-bold">Step {cur.step} / {trace.length}</span> ·{" "}
            <span>{cur.note}</span>
          </div>
          <span className={`font-mono font-bold ${cur.feasible ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
            {cur.feasible ? "TRUE" : "FALSE"} · {cur.check_ms} ms
            {lastResult.solve?.peak_mem_kb != null && (
              <span className="ml-2 px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-[10px]">
                Peak {lastResult.solve.peak_mem_kb.toFixed(2)} KB
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Monotonicity Strip */}
      {strip.length > 0 && (
        <div className="card p-5 space-y-2.5">
          <h3 className="text-sm font-bold">Monotonicity Strip (F → T)</h3>
          <div className="flex flex-wrap gap-2">
            {strip.map((cell) => (
              <div
                key={cell.workers}
                className={`px-3 py-2 rounded-xl border font-mono text-xs text-center min-w-[54px] ${
                  cell.is_optimal
                    ? "border-cyan-500 bg-cyan-500/20 text-cyan-800 dark:text-cyan-300 font-bold ring-1 ring-cyan-400"
                    : cell.feasible
                    ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                }`}
              >
                <div>K={cell.workers}</div>
                <div className="text-[10px]">{cell.feasible ? "T" : "F"}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Side-by-Side Race Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-cyan-700 dark:text-cyan-400">
            {ALGO_LABELS[lastResult.solve.algorithm] || lastResult.solve.algorithm} ({pluralChecks(trace.length)})
          </h3>
          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-color)]/50 text-xs font-mono">
            {trace.map((st, idx) => (
              <button
                key={st.step}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`w-full py-2 px-2 flex items-center justify-between text-left rounded ${
                  idx === stepIdx ? "bg-indigo-500/18" : "hover:bg-[var(--bg-subtle)]/60"
                }`}
              >
                <span>#{st.step} [{st.lo},{st.hi}] mid={st.mid}</span>
                <span className={st.feasible ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-rose-600 dark:text-rose-400 font-bold"}>{st.feasible ? "T" : "F"}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card p-5 space-y-2.5">
          <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">
            Linear Scan Baseline ({lastResult.linear_compare ? pluralChecks(lastResult.linear_compare.feasible_calls) : "skipped"})
          </h3>
          {lastResult.linear_compare ? (
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-color)]/50 text-xs font-mono">
              {linTrace.map((st) => (
                <div key={st.step} className="py-2 px-2 flex items-center justify-between">
                  <span>#{st.step} K={st.mid}</span>
                  <span className={st.feasible ? "text-emerald-600 dark:text-emerald-400 font-bold" : "text-rose-600 dark:text-rose-400 font-bold"}>{st.feasible ? "T" : "F"}</span>
                </div>
              ))}
              {lastResult.linear_compare.trace_truncated && (
                <div className="py-2 text-[var(--text-secondary)]">… truncated display</div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">Enable "Also run Linear Scan comparison" on Optimizer.</p>
          )}
        </div>
      </div>
    </div>
  );
}
