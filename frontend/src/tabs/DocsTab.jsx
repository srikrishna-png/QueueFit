import React, { useState } from "react";
import { BookOpen, Check, Copy, ExternalLink } from "lucide-react";

const SAMPLE_PAYLOAD = JSON.stringify(
  {
    name: "Evening ETL Batch",
    durations: [40, 25, 35, 18, 52],
    deadline: 60,
    lo: 1,
    hi: 6,
    algorithm: "binary_min",
    compare_linear: true,
  },
  null,
  2
);

export default function DocsTab() {
  const [copied, setCopied] = useState(false);
  const copySample = () => {
    navigator.clipboard?.writeText(SAMPLE_PAYLOAD);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4">
      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <BookOpen size={16} className="text-cyan-400" /> Algorithm Guide, Interview Q&amp;As &amp; API
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Complete reference for Option 2 (Batch-Queue Concurrency Sizing) + interactive Swagger tester.
          </p>
        </div>
        <a href="/docs" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl qf-gradient text-white text-xs font-bold">
          Open Interactive /docs <ExternalLink size={13} />
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="card p-5 space-y-2">
          <h3 className="font-bold text-sm text-cyan-400">1. FIFO Min-Heap Feasibility Check</h3>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Given candidate worker count <code>K</code>, maintain a min-heap of worker-free times. Each job in FIFO order pops the earliest-free worker, adds its duration, and checks <code>finish ≤ T</code>. When <code>K ≥ M</code>, every job starts at <code>t = 0</code> so QueueFit checks <code>max(durations) ≤ T</code> in <code>O(M)</code> with zero heap allocation.
          </p>
        </div>
        <div className="card p-5 space-y-2">
          <h3 className="font-bold text-sm text-emerald-400">2. Why It Is Strictly Monotonic</h3>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            With identical independent workers, fixed FIFO order, and fixed durations starting at <code>t = 0</code>, adding an extra worker never delays any job. Thus <code>feasible(K)</code> transitions strictly once from <code>False</code> to <code>True</code>.
          </p>
        </div>
        <div className="card p-5 space-y-2">
          <h3 className="font-bold text-sm text-rose-400">3. Spec Example 2 Trap ([90, 20, 20], T=60)</h3>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Naive <code>ceil(130 / 60) = 3</code> underestimates silently because the single <strong>90-minute</strong> job alone exceeds <strong>60 minutes</strong> regardless of worker count. QueueFit detects <code>max_job &gt; T</code> and returns <code>INFEASIBLE</code>.
          </p>
        </div>
        <div className="card p-5 space-y-2">
          <h3 className="font-bold text-sm text-violet-400">4. Min vs Max Binary Search Loop</h3>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            <strong>Minimum True (Option 2):</strong> <code>mid = floor((lo + hi)/2)</code>; <code>hi = mid</code> on <code>True</code>, <code>lo = mid + 1</code> on <code>False</code>.<br />
            <strong>Maximum True (Option 3):</strong> <code>mid = ceil((lo + hi)/2)</code>; <code>lo = mid</code> on <code>True</code>, <code>hi = mid − 1</code> on <code>False</code>.
          </p>
        </div>
      </div>

      {/* Interview Q&As */}
      <div className="card p-5 space-y-3 text-xs">
        <h3 className="font-bold text-sm">3 Core Interview Questions</h3>
        <div className="space-y-2.5 text-[var(--text-secondary)]">
          <div><strong className="text-[var(--text-primary)]">Q1. How do you prove feasible(K) is monotonic?</strong><br />By induction on job index: with independent workers starting at t=0 and fixed FIFO order, adding a worker can only lower or preserve every worker&apos;s free time, so finish times never increase.</div>
          <div><strong className="text-[var(--text-primary)]">Q2. Why do loop updates differ for min vs max?</strong><br />Floor-mid with <code>hi=mid</code> shrinks toward the left boundary without stalling when <code>hi=lo+1</code>; ceil-mid with <code>lo=mid</code> mirrors that for the right boundary.</div>
          <div><strong className="text-[var(--text-primary)]">Q3. Which edge cases must return INFEASIBLE?</strong><br />Any job with <code>duration &gt; T</code>, custom <code>HI</code> too small to meet <code>T</code>, or <code>HI=0</code> with positive work. Empty/zero-duration queues return <code>EMPTY_DEMAND (0 workers)</code>.</div>
        </div>
      </div>

      {/* Sample API Request */}
      <div className="card p-5 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm">Sample API Payload — <code>POST /api/optimize</code></h3>
          <button type="button" onClick={copySample} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg surface-subtle border border-[var(--border-color)] font-semibold">
            {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="surface-subtle rounded-xl p-3 font-mono overflow-x-auto text-[11px]">{SAMPLE_PAYLOAD}</pre>
      </div>
    </div>
  );
}
