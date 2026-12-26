import React, { useEffect, useState } from "react";
import { CheckCircle2, Play, ShieldCheck, XCircle } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { ErrorBanner, StatusPill } from "../components/Shared.jsx";

export default function EdgeCasesTab() {
  const [cases, setCases] = useState([]);
  const [summary, setSummary] = useState(null);
  const [suiteMs, setSuiteMs] = useState(null);
  const [fuzzNum, setFuzzNum] = useState(300);
  const [fuzzSeed, setFuzzSeed] = useState(42);
  const [fuzzRes, setFuzzRes] = useState(null);
  const [fuzzMs, setFuzzMs] = useState(null);
  const [running, setRunning] = useState(false);
  const [fuzzing, setFuzzing] = useState(false);
  const [error, setError] = useState("");

  const runAll = async () => {
    setError("");
    setRunning(true);
    const t0 = performance.now();
    try {
      const { data } = await apiFetch("/api/edge-cases/run", { method: "POST" });
      setSummary(data);
      setCases(data.cases || []);
      setSuiteMs(performance.now() - t0);
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runAll();
  }, []);

  const runFuzz = async () => {
    setError("");
    setFuzzing(true);
    const t0 = performance.now();
    try {
      const { data } = await apiFetch("/api/edge-cases/fuzz", {
        method: "POST",
        body: { num_cases: Number(fuzzNum), seed: Number(fuzzSeed), max_jobs: 25 },
      });
      setFuzzRes(data);
      setFuzzMs(performance.now() - t0);
    } catch (err) {
      setError(err.message);
    } finally {
      setFuzzing(false);
    }
  };

  return (
    <div className="space-y-4">
      <ErrorBanner message={error} onDismiss={() => setError("")} />

      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <ShieldCheck size={17} className="text-emerald-400" /> Edge Case &amp; Boundary Suite
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Includes Spec Example 2 (<code>[90, 20, 20], T=60</code> for both <code>K=5</code> and <code>K=1</code>), naive divergence, empty queues, and strict validation.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {summary && (
            <span className={`text-xs font-bold font-mono px-3 py-1 rounded-full border ${summary.failed === 0 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/35" : "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/35"}`}>
              {summary.passed} / {summary.total} PASSED{suiteMs != null ? ` · ${suiteMs.toFixed(1)} ms` : ""}
            </span>
          )}
          <button type="button" disabled={running} onClick={runAll} className="px-4 py-2 rounded-xl qf-gradient text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60">
            <Play size={13} fill="currentColor" /> {running ? "Running…" : "Re-run All"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {cases.map((c) => (
          <div key={c.id} className="card p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="font-bold text-sm flex items-center gap-2">
                {c.passed ? <CheckCircle2 size={16} className="text-emerald-400 shrink-0" /> : <XCircle size={16} className="text-rose-400 shrink-0" />}
                <span>{c.title}</span>
              </div>
              <StatusPill status={c.actual_status} />
            </div>
            <p className="text-xs text-[var(--text-secondary)]">{c.description}</p>
            <div className="surface-subtle rounded-lg px-3 py-2 text-[11px] font-mono space-y-0.5">
              <div>jobs = [{c.durations.join(", ")}] · T={c.deadline} · [{c.lo ?? "auto"}, {c.hi ?? "auto"}]</div>
              <div>
                Expected: <strong>{c.expected_status}</strong> ({c.expected_optimal ?? "None"}) · Actual: <strong>{c.actual_status}</strong> ({c.actual_optimal ?? "None"}) · {c.checks} checks
              </div>
              {c.reason && <div className="text-amber-600 dark:text-amber-300 font-sans pt-0.5">{c.reason}</div>}
            </div>
          </div>
        ))}
      </div>

      {/* Automatic Differential Fuzz Tester */}
      <div className="card p-5 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold">Automatic Differential Fuzz Tester (Binary == Exponential == Linear)</h3>
            <p className="text-xs text-[var(--text-secondary)]">Verifies monotonicity across every worker count and checks all 3 algorithms agree.</p>
          </div>
          <div className="flex items-end gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Cases</span>
              <input type="number" min="10" max="2000" value={fuzzNum} onChange={(e) => setFuzzNum(e.target.value)} className="w-24 qf-input px-2.5 py-1.5 font-mono" />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-secondary)]">Seed</span>
              <input type="number" value={fuzzSeed} onChange={(e) => setFuzzSeed(e.target.value)} className="w-20 qf-input px-2.5 py-1.5 font-mono" />
            </label>
            <button type="button" disabled={fuzzing} onClick={runFuzz} className="px-4 py-1.5 rounded-xl qf-gradient text-white font-bold disabled:opacity-60">
              {fuzzing ? "Testing…" : "Run Fuzz Test"}
            </button>
          </div>
        </div>
        {fuzzRes && (
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5 text-xs font-mono">
            <div className="surface-subtle rounded-xl p-3">Passed<br /><strong className="text-emerald-600 dark:text-emerald-400 text-base">{fuzzRes.passed}/{fuzzRes.total}</strong></div>
            <div className="surface-subtle rounded-xl p-3">Non-Mono<br /><strong className="text-base">{fuzzRes.non_monotonic}</strong></div>
            <div className="surface-subtle rounded-xl p-3">Avg Binary<br /><strong className="text-cyan-700 dark:text-cyan-400 text-base">{fuzzRes.avg_binary_calls}</strong></div>
            <div className="surface-subtle rounded-xl p-3">Avg Linear<br /><strong className="text-rose-600 dark:text-rose-400 text-base">{fuzzRes.avg_linear_calls}</strong></div>
            <div className="surface-subtle rounded-xl p-3">Reduction<br /><strong className="text-emerald-600 dark:text-emerald-400 text-base">{fuzzRes.check_reduction_pct}%</strong></div>
            <div className="surface-subtle rounded-xl p-3">Elapsed<br /><strong className="text-indigo-500 dark:text-indigo-400 text-base">{fuzzMs != null ? `${fuzzMs.toFixed(0)} ms` : "–"}</strong></div>
          </div>
        )}
      </div>
    </div>
  );
}
