import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  History,
  Play,
  ShieldAlert,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react";
import { apiFetch } from "../api/client.js";
import { DonutRing } from "../components/DonutRing.jsx";
import { GanttTimeline } from "../components/GanttTimeline.jsx";
import { ErrorBanner, KpiCard, StatusPill } from "../components/Shared.jsx";

export default function OptimizerTab({
  workloads,
  selectedId,
  onSelectWorkload,
  onRefreshWorkloads,
  lastResult,
  onSolved,
  onJumpToTimeline,
  onJumpToTrace,
  onJumpToHistory,
}) {
  const [mode, setMode] = useState("preset"); // preset | manual
  const [durationsText, setDurationsText] = useState("40, 25, 35, 18, 52, 22, 30");
  const [labelsText, setLabelsText] = useState("");
  const [deadline, setDeadline] = useState(60);
  const [lo, setLo] = useState("1");
  const [hi, setHi] = useState("5");
  const [algorithm, setAlgorithm] = useState("binary_min");
  const [compareLinear, setCompareLinear] = useState(true);
  const [measureMem, setMeasureMem] = useState(true);
  const [recentRuns, setRecentRuns] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [presetCategory, setPresetCategory] = useState("Custom");
  const [presetUnit, setPresetUnit] = useState("min");
  const [costPerWorkerHr, setCostPerWorkerHr] = useState(25);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [timing, setTiming] = useState("");

  const activePreset = workloads.find((w) => w.workload_id === selectedId) || null;

  const loadRecent = () => {
    apiFetch("/api/runs")
      .then(({ data }) => setRecentRuns((data.runs || []).slice(0, 5)))
      .catch(() => {});
  };

  useEffect(() => {
    loadRecent();
  }, []);

  const parseManualDurations = () => {
    const tokens = durationsText
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) throw new Error("Enter at least one job duration.");
    const parsed = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if (!/^\d+$/.test(tokens[i])) {
        throw new Error(`Invalid duration "${tokens[i]}" at position ${i + 1}. Use non-negative integers like 90, 20, 20.`);
      }
      const n = Number(tokens[i]);
      if (!Number.isSafeInteger(n)) throw new Error(`Duration "${tokens[i]}" is out of range.`);
      parsed.push(n);
    }
    const labels = labelsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return { parsed, labels: labels.length ? labels : undefined };
  };

  const runOptimize = async (opts = {}) => {
    setError("");
    if (!opts.preserveNotice) setNotice("");
    const useMode = opts.mode ?? mode;
    const useId = opts.workloadId ?? selectedId;
    const useAlgo = opts.algorithm ?? algorithm;
    const useDeadline = Number(opts.deadline ?? deadline);
    const useLo = (opts.lo ?? lo) === "" ? null : Number(opts.lo ?? lo);
    const useHi = (opts.hi ?? hi) === "" ? null : Number(opts.hi ?? hi);

    if (!Number.isInteger(useDeadline) || useDeadline < 1) {
      setError("Deadline T must be a positive whole integer (≥ 1).");
      return;
    }
    if (useLo !== null && (!Number.isInteger(useLo) || useLo < 1)) {
      setError("Search LO must be a positive integer (≥ 1).");
      return;
    }
    if (useHi !== null && (!Number.isInteger(useHi) || useHi < 1)) {
      setError("Search HI must be a positive integer (≥ 1).");
      return;
    }
    if (useLo !== null && useHi !== null && useLo > useHi) {
      setError(`Search LO (${useLo}) cannot exceed Search HI (${useHi}).`);
      return;
    }

    setLoading(true);

    try {
      const body = {
        algorithm: useAlgo,
        deadline: useDeadline,
        lo: useLo,
        hi: useHi,
        compare_linear: compareLinear,
        measure_memory: measureMem,
        unit: useMode === "preset" && activePreset ? activePreset.unit || "min" : presetUnit,
        persist_run: opts.persist !== false,
      };
      if (useMode === "preset" && useId) {
        body.workload_id = useId;
      } else {
        const { parsed, labels } = parseManualDurations();
        body.durations = parsed;
        body.labels = labels;
        body.name = presetName.trim() || "Manual Queue";
      }
      const { data, clientMs, serverTiming } = await apiFetch("/api/optimize", { method: "POST", body });
      onSolved(data);
      setTiming(`${clientMs} ms${serverTiming ? ` · ${serverTiming}` : ""}`);
      loadRecent();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAsPreset = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!presetName.trim()) {
      setError("Give your preset a short name before saving.");
      return;
    }
    setSavingPreset(true);
    try {
      const { parsed, labels } = parseManualDurations();
      const { data } = await apiFetch("/api/workloads", {
        method: "POST",
        body: {
          name: presetName.trim(),
          durations: parsed,
          labels,
          deadline: Number(deadline),
          lo: lo === "" ? null : Number(lo),
          hi: hi === "" ? null : Number(hi),
          category: presetCategory.trim() || "Custom",
          unit: presetUnit,
          description: `Custom preset (${parsed.length} jobs, T=${deadline} ${presetUnit}).`,
        },
      });
      await onRefreshWorkloads();
      const wid = data.workload.workload_id;
      onSelectWorkload(wid);
      setMode("preset");
      setShowSaveForm(false);
      setNotice(`Saved "${data.workload.name}" to your presets!`);
      setPresetName("");
      runOptimize({
        mode: "preset",
        workloadId: wid,
        deadline: Number(deadline),
        lo: lo === "" ? null : Number(lo),
        hi: hi === "" ? null : Number(hi),
        preserveNotice: true,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPreset(false);
    }
  };

  useEffect(() => {
    if (mode === "preset" && activePreset) {
      setDeadline(activePreset.deadline);
      setLo(activePreset.lo ?? "1");
      setHi(activePreset.hi ?? String(activePreset.job_count || 10));
    }
    if (!lastResult && selectedId && activePreset) {
      runOptimize({
        mode: "preset",
        workloadId: selectedId,
        deadline: activePreset.deadline,
        lo: activePreset.lo ?? 1,
        hi: activePreset.hi ?? activePreset.job_count,
        persist: false,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, activePreset, mode]);

  const pickPreset = (wl) => {
    setMode("preset");
    setShowSaveForm(false);
    onSelectWorkload(wl.workload_id);
    setDeadline(wl.deadline);
    setLo(wl.lo ?? "1");
    setHi(wl.hi ?? String(wl.job_count));
    runOptimize({
      mode: "preset",
      workloadId: wl.workload_id,
      deadline: wl.deadline,
      lo: wl.lo ?? 1,
      hi: wl.hi ?? wl.job_count,
    });
  };

  const handleLoadAndTweak = async () => {
    if (!activePreset) return;
    setError("");
    try {
      const { data } = await apiFetch(`/api/workloads/${activePreset.workload_id}`);
      const durs = data.durations || data.durations_preview || [];
      setDurationsText(durs.join(", "));
      setLabelsText((data.labels_preview || []).slice(0, durs.length).join(", "));
      setDeadline(activePreset.deadline);
      setLo(activePreset.lo ?? "1");
      setHi(activePreset.hi ?? String(activePreset.job_count || 10));
      setPresetName(`${activePreset.name} (Copy)`);
      setPresetCategory(activePreset.category || "Custom");
      setPresetUnit(activePreset.unit || "min");
      setMode("manual");
      setShowSaveForm(true);
    } catch (err) {
      setError(err.message);
    }
  };

  const optChecks = lastResult?.solve?.feasible_calls ?? null;
  const linChecks = lastResult?.linear_compare?.feasible_calls ?? null;
  const linStatus = lastResult?.linear_compare?.status;
  const unit = mode === "preset" && activePreset ? activePreset.unit || "min" : presetUnit;
  const hoursFactor = unit === "sec" ? 1 / 3600 : unit === "hr" ? 1 : 1 / 60;
  const batchHours = lastResult ? lastResult.deadline * hoursFactor : 0;
  const optCost = lastResult?.optimal_workers != null ? lastResult.optimal_workers * Number(costPerWorkerHr || 0) * batchHours : 0;
  const peakCost = lastResult?.job_count ? lastResult.job_count * Number(costPerWorkerHr || 0) * batchHours : 0;
  const savedCost = Math.max(0, peakCost - optCost);

  return (
    <div className="space-y-4">
      <ErrorBanner message={error} onDismiss={() => setError("")} />
      {notice && (
        <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/35 px-4 py-2 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
          {notice}
        </div>
      )}

      {/* Preset Strip + Quick Add Preset */}
      <div className="card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-[var(--text-primary)]">
            Saved Presets ({workloads.length})
          </div>
          <div className="inline-flex p-1 rounded-xl surface-subtle text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setMode("preset"); setShowSaveForm(false); }}
              className={`px-3 py-1 rounded-lg transition whitespace-nowrap ${mode === "preset" ? "qf-gradient text-white" : "text-[var(--text-secondary)]"}`}
            >
              Preset Queue
            </button>
            <button
              type="button"
              onClick={() => setMode("manual")}
              className={`px-3 py-1 rounded-lg transition whitespace-nowrap ${mode === "manual" ? "qf-gradient text-white" : "text-[var(--text-secondary)]"}`}
            >
              Manual Input
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {workloads.map((wl) => {
            const active = mode === "preset" && selectedId === wl.workload_id;
            return (
              <button
                key={wl.workload_id}
                type="button"
                onClick={() => pickPreset(wl)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  active
                    ? "qf-gradient text-white border-transparent shadow-[0_0_16px_rgba(99,102,241,0.45)]"
                    : "surface-subtle text-[var(--text-secondary)] border-[var(--border-color)] hover:text-[var(--text-primary)]"
                }`}
              >
                {wl.name}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setMode("manual");
              setShowSaveForm(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-dashed border-cyan-500/50 text-cyan-600 dark:text-cyan-300 text-xs font-semibold hover:bg-cyan-500/10"
          >
            <BookmarkPlus size={13} /> + Add Preset
          </button>
          {mode === "preset" && activePreset && (
            <button
              type="button"
              onClick={handleLoadAndTweak}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl surface-subtle border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-semibold"
            >
              Clone &amp; Tweak
            </button>
          )}
        </div>

        <p className="text-xs text-[var(--text-secondary)]">
          {mode === "preset" && activePreset
            ? activePreset.description
            : "Type custom job durations below, run immediately, or click Save as Preset to add it to your bar permanently."}
        </p>
      </div>

      {/* Input Configuration Card (ThresholdFit-style full-width controls) */}
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-bold">Queue Configuration</h2>
          {timing && <span className="text-[11px] font-mono text-[var(--text-secondary)]">{timing}</span>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {mode === "manual" && (
            <>
              <label className="space-y-1 md:col-span-2 lg:col-span-3">
                <span className="font-semibold text-[var(--text-secondary)]">Job Durations (comma or space separated)</span>
                <input
                  type="text"
                  value={durationsText}
                  onChange={(e) => setDurationsText(e.target.value)}
                  className="w-full qf-input px-3 py-2 text-sm font-mono"
                  placeholder="90, 20, 20"
                />
              </label>
              <label className="space-y-1 md:col-span-2">
                <span className="font-semibold text-[var(--text-secondary)]">Optional Job Names (comma-separated)</span>
                <input
                  type="text"
                  value={labelsText}
                  onChange={(e) => setLabelsText(e.target.value)}
                  className="w-full qf-input px-3 py-2 text-sm"
                  placeholder="auth-tests, build, deploy"
                />
              </label>
            </>
          )}
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Deadline T ({unit})</span>
            <input type="number" min="1" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full qf-input px-3 py-2 text-sm font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Search LO</span>
            <input type="number" min="1" value={lo} onChange={(e) => setLo(e.target.value)} placeholder="auto" className="w-full qf-input px-3 py-2 text-sm font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Search HI</span>
            <input type="number" min="1" value={hi} onChange={(e) => setHi(e.target.value)} placeholder="auto" className="w-full qf-input px-3 py-2 text-sm font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Algorithm</span>
            <select value={algorithm} onChange={(e) => setAlgorithm(e.target.value)} className="w-full qf-input px-3 py-2 text-sm">
              <option value="binary_min">Binary Search (min)</option>
              <option value="exponential_min">Exponential + Binary</option>
              <option value="linear_min">Linear Scan (Naive)</option>
            </select>
          </label>
          <div className="flex items-end">
            <button
              type="button"
              disabled={loading}
              onClick={() => runOptimize()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl qf-gradient text-white px-4 py-2 text-sm font-bold disabled:opacity-60 shadow-[0_0_16px_rgba(99,102,241,0.35)]"
            >
              <Play size={14} fill="currentColor" /> {loading ? "Solving…" : "Find Min Workers"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={compareLinear} onChange={(e) => setCompareLinear(e.target.checked)} className="accent-indigo-500" />
              Compare against naive Linear Scan (cap 5,000)
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={measureMem} onChange={(e) => setMeasureMem(e.target.checked)} className="accent-cyan-500" />
              Measure run space (KB)
            </label>
          </div>
          {mode === "manual" && !showSaveForm && (
            <button type="button" onClick={() => setShowSaveForm(true)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-500 hover:underline">
              <BookmarkPlus size={14} /> Save this manual queue as a preset
            </button>
          )}
        </div>

        {/* Inline Save-as-Preset Form */}
        {mode === "manual" && showSaveForm && (
          <form onSubmit={handleSaveAsPreset} className="rounded-xl surface-subtle border border-cyan-500/35 p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Preset name (e.g. Friday Payroll)"
              className="qf-input px-3 py-2 sm:col-span-2"
              required
            />
            <select value={presetUnit} onChange={(e) => setPresetUnit(e.target.value)} className="qf-input px-3 py-2">
              <option value="min">min</option>
              <option value="sec">sec</option>
              <option value="hr">hr</option>
            </select>
            <div className="flex gap-2">
              <button type="submit" disabled={savingPreset} className="flex-1 qf-gradient text-white rounded-xl px-3 py-2 font-bold">
                {savingPreset ? "Saving…" : "Save"}
              </button>
              <button type="button" onClick={() => setShowSaveForm(false)} className="px-2.5 rounded-xl border border-[var(--border-color)] text-[var(--text-secondary)]">
                ✕
              </button>
            </div>
            <input
              type="text"
              value={presetCategory}
              onChange={(e) => setPresetCategory(e.target.value)}
              placeholder="Category (optional)"
              className="qf-input px-3 py-1.5 sm:col-span-2 text-[11px]"
            />
          </form>
        )}
      </div>

      {/* 5 KPI Cards (incl. Run Peak Space) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Optimal Workers (K*)"
          value={
            !lastResult
              ? "–"
              : lastResult.status === "OPTIMAL"
              ? `${lastResult.optimal_workers}`
              : lastResult.status === "EMPTY_DEMAND"
              ? "0"
              : "INFEASIBLE"
          }
          sub={lastResult ? `Naive: ${lastResult.naive_lower_bound}${lastResult.naive_underestimates ? " (UNDER!)" : ""}` : "FIFO min-heap"}
          icon={Users}
          tone={lastResult?.status === "OPTIMAL" ? "green" : lastResult?.status === "INFEASIBLE" ? "red" : "blue"}
        />
        <KpiCard
          label="Feasibility Checks"
          value={optChecks !== null ? `${optChecks}` : "–"}
          sub={
            linChecks !== null
              ? `vs Linear: ${linChecks}${linStatus === "CAPPED" ? "+" : ""}${
                  linStatus !== "CAPPED" && linChecks > 0 && optChecks !== null
                    ? ` (${(((linChecks - optChecks) / linChecks) * 100).toFixed(1)}% cut)`
                    : ""
                }`
              : "O(log(HI - LO))"
          }
          icon={Cpu}
          tone="cyan"
        />
        <KpiCard
          label="Worker Utilization"
          value={lastResult?.utilization_pct != null ? `${lastResult.utilization_pct}%` : "–"}
          sub={lastResult?.makespan != null ? `Makespan ${lastResult.makespan} / ${lastResult.deadline} ${unit}` : `Deadline T = ${deadline}`}
          icon={Gauge}
          tone="blue"
        />
        <KpiCard
          label="Solve Time"
          value={lastResult?.solve ? `${lastResult.solve.total_solve_ms.toFixed(2)} ms` : "–"}
          sub={
            lastResult?.solve
              ? `p95 ${lastResult.solve.p95_check_ms.toFixed(4)} · ${lastResult.solve.solves_per_sec} s/s`
              : "Pure Python heapq"
          }
          icon={Clock}
          tone="amber"
        />
        <KpiCard
          label="Peak Space (Run)"
          value={lastResult?.solve?.peak_mem_kb != null ? `${lastResult.solve.peak_mem_kb.toFixed(2)} KB` : "–"}
          sub={
            lastResult?.solve
              ? `${lastResult.solve.min_check_ms.toFixed(3)}–${lastResult.solve.max_check_ms.toFixed(3)} ms`
              : "tracemalloc peak"
          }
          icon={Cpu}
          tone="cyan"
        />
      </div>

      {/* Hero Result + DonutRing + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div
          className={`card p-5 lg:col-span-8 flex flex-col justify-between gap-3 border ${
            lastResult?.status === "OPTIMAL"
              ? "border-emerald-500/40"
              : lastResult?.status === "INFEASIBLE"
              ? "border-rose-500/45"
              : "border-[var(--border-color)]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-2">
                {lastResult?.status === "OPTIMAL" ? (
                  <CheckCircle2 className="text-emerald-400 shrink-0" size={20} />
                ) : lastResult?.status === "INFEASIBLE" ? (
                  <XCircle className="text-rose-400 shrink-0" size={20} />
                ) : (
                  <AlertTriangle className="text-amber-400 shrink-0" size={20} />
                )}
                <StatusPill status={lastResult?.status || "READY"} />
              </div>
              <h2 className="text-xl font-bold tracking-tight">
                {!lastResult
                  ? "Ready to Optimize"
                  : lastResult.status === "OPTIMAL"
                  ? `Minimum Pool Size: ${lastResult.optimal_workers} Parallel Workers`
                  : lastResult.status === "INFEASIBLE"
                  ? "INFEASIBLE — Cannot Meet Deadline T"
                  : lastResult.status.replaceAll("_", " ")}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {lastResult?.reason ||
                  (lastResult
                    ? `${lastResult.job_count} jobs (${lastResult.total_work} ${unit} total, max single job ${lastResult.max_job} ${unit}) finish on time with ${lastResult.slack} ${unit} slack.`
                    : "Pick a preset or enter custom jobs above.")}
              </p>
            </div>
            {lastResult?.utilization_pct != null && (
              <DonutRing
                pct={lastResult.utilization_pct}
                feasible={lastResult.status === "OPTIMAL"}
                label="Worker Fill"
                sub={`${lastResult.slack ?? 0} ${unit} slack`}
              />
            )}
          </div>

          {lastResult?.naive_underestimates && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-4 py-2.5 text-xs flex items-start gap-2.5 text-amber-800 dark:text-amber-200">
              <ShieldAlert size={16} className="shrink-0 mt-0.5 text-amber-400" />
              <span>
                <strong>Naive bound diverges:</strong> <code>ceil({lastResult.total_work} / {lastResult.deadline}) = {lastResult.naive_lower_bound}</code> workers{" "}
                {lastResult.status === "INFEASIBLE"
                  ? `fails because a single ${lastResult.max_job}-${unit} job exceeds deadline ${lastResult.deadline} ${unit}.`
                  : `underestimates because un-splittable jobs require ${lastResult.optimal_workers} workers under FIFO dispatch.`}
              </span>
            </div>
          )}

          {lastResult?.proof && lastResult.status === "OPTIMAL" && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono pt-1 border-t border-[var(--border-color)]/60">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                feasible({lastResult.proof.x_star}) = TRUE
              </span>
              {lastResult.proof.x_minus_1 !== null && (
                <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                  feasible({lastResult.proof.x_minus_1}) = FALSE
                </span>
              )}
              <button type="button" onClick={onJumpToTrace} className="ml-auto font-sans text-cyan-500 font-semibold hover:underline">
                Open Algorithm Trace →
              </button>
            </div>
          )}
        </div>

        {/* Recent Activity Tile (matching ThresholdFit Home) */}
        <div className="card p-5 lg:col-span-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <History size={14} className="text-indigo-400" /> Recent Activity
            </h3>
            <button type="button" onClick={onJumpToHistory} className="text-[11px] font-semibold text-cyan-500 hover:underline">
              View All →
            </button>
          </div>
          <div className="divide-y divide-[var(--border-color)]/50 text-xs flex-1">
            {recentRuns.length ? (
              recentRuns.map((r) => (
                <div key={r.run_id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{r.name}</div>
                    <div className="text-[10px] font-mono text-[var(--text-secondary)]">
                      {r.algorithm} · {r.feasible_calls} checks
                    </div>
                  </div>
                  <span className={`font-mono font-bold shrink-0 ${r.status === "OPTIMAL" ? "text-emerald-400" : "text-rose-400"}`}>
                    {r.optimal_workers ?? "INF"}
                  </span>
                </div>
              ))
            ) : (
              <div className="py-4 text-[var(--text-secondary)]">No runs yet.</div>
            )}
          </div>
        </div>
      </div>

      {/* FIFO vs LPT Insight + Worker Cost Savings Card */}
      {lastResult && (lastResult.lpt_compare || lastResult.status === "OPTIMAL") && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {lastResult.lpt_compare && (
            <div className="card p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Dispatch Order: FIFO vs. LPT</h3>
                {lastResult.lpt_compare.workers_saved > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/35 text-[10px] font-bold">
                    Saves {lastResult.lpt_compare.workers_saved} worker(s)
                  </span>
                )}
              </div>
              <p className="text-[var(--text-secondary)]">{lastResult.lpt_compare.note}</p>
              <div className="grid grid-cols-2 gap-2.5 font-mono pt-1">
                <div className="surface-subtle rounded-xl p-3">
                  <div className="text-[10px] text-[var(--text-secondary)]">Strict FIFO (Spec)</div>
                  <div className="text-lg font-bold text-indigo-500 dark:text-indigo-400">
                    {lastResult.lpt_compare.fifo_workers ?? "INF"}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    util {lastResult.lpt_compare.fifo_util_pct ?? "–"}%
                  </div>
                </div>
                <div className="surface-subtle rounded-xl p-3">
                  <div className="text-[10px] text-[var(--text-secondary)]">LPT (Longest First)</div>
                  <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    {lastResult.lpt_compare.lpt_workers ?? "INF"}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)]">
                    util {lastResult.lpt_compare.lpt_util_pct ?? "–"}%
                  </div>
                </div>
              </div>
            </div>
          )}

          {lastResult.status === "OPTIMAL" && (
            <div className="card p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Worker Cost Savings</h3>
                <label className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-secondary)]">
                  $
                  <input
                    type="number"
                    min="0"
                    value={costPerWorkerHr}
                    onChange={(e) => setCostPerWorkerHr(e.target.value)}
                    className="w-16 qf-input px-2 py-0.5 text-xs"
                  />
                  /hr
                </label>
              </div>
              <p className="text-[var(--text-secondary)]">
                Compares running <strong>{lastResult.optimal_workers}</strong> optimal workers vs. naive peak (1 worker per job = <strong>{lastResult.job_count}</strong>) over T={lastResult.deadline} {unit}.
              </p>
              <div className="grid grid-cols-3 gap-2 font-mono pt-1 text-center">
                <div className="surface-subtle rounded-xl p-2.5">
                  <div className="text-[10px] text-[var(--text-secondary)]">Optimal K*</div>
                  <strong className="text-sm text-cyan-600 dark:text-cyan-400">${optCost.toFixed(2)}</strong>
                </div>
                <div className="surface-subtle rounded-xl p-2.5">
                  <div className="text-[10px] text-[var(--text-secondary)]">Peak (M)</div>
                  <strong className="text-sm text-[var(--text-secondary)]">${peakCost.toFixed(2)}</strong>
                </div>
                <div className="surface-subtle rounded-xl p-2.5 border border-emerald-500/35">
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400">Saved</div>
                  <strong className="text-sm text-emerald-600 dark:text-emerald-400">${savedCost.toFixed(2)}</strong>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Preview Gantt */}
      {lastResult?.schedule && lastResult.schedule.length > 0 && (
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <TrendingUp size={15} className="text-cyan-400" /> FIFO Worker Assignment Preview
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Dispatched to the earliest-free worker (min-heap). Hover any block for timestamps.
              </p>
            </div>
            <button type="button" onClick={onJumpToTimeline} className="text-xs font-semibold text-cyan-500 hover:underline">
              Open Worker Timeline &amp; Sensitivity →
            </button>
          </div>
          <GanttTimeline
            schedule={lastResult.schedule}
            workers={lastResult.optimal_workers || lastResult.hi}
            deadline={lastResult.deadline}
            unit={unit}
          />
        </div>
      )}
    </div>
  );
}
