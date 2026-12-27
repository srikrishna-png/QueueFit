import React, { useState } from "react";
import { BookOpen, Check, Copy, ExternalLink, Play, Terminal } from "lucide-react";

const ENDPOINTS = [
  {
    id: "optimize",
    method: "POST",
    path: "/api/optimize",
    body: JSON.stringify(
      {
        name: "Evening ETL Batch",
        durations: [40, 25, 35, 18, 52],
        deadline: 60,
        lo: 1,
        hi: 6,
        algorithm: "binary_min",
        compare_linear: true,
        persist_run: false,
      },
      null,
      2
    ),
  },
  {
    id: "whatif",
    method: "POST",
    path: "/api/what-if",
    body: JSON.stringify({ durations: [40, 40, 40], deadline: 60, workers: 2 }, null, 2),
  },
  {
    id: "sensitivity",
    method: "POST",
    path: "/api/sensitivity",
    body: JSON.stringify({ durations: [40, 25, 35, 18, 52], base_deadline: 60, steps: 6 }, null, 2),
  },
  { id: "edges", method: "POST", path: "/api/edge-cases/run", body: "" },
  { id: "health", method: "GET", path: "/api/health", body: "" },
  { id: "workloads", method: "GET", path: "/api/workloads", body: "" },
];

export default function DocsTab() {
  const [selectedEp, setSelectedEp] = useState(ENDPOINTS[0].id);
  const [reqBody, setReqBody] = useState(ENDPOINTS[0].body);
  const [respText, setRespText] = useState("");
  const [respMeta, setRespMeta] = useState(null);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);

  const ep = ENDPOINTS.find((e) => e.id === selectedEp) || ENDPOINTS[0];

  const switchEndpoint = (id) => {
    const next = ENDPOINTS.find((e) => e.id === id) || ENDPOINTS[0];
    setSelectedEp(id);
    setReqBody(next.body);
    setRespText("");
    setRespMeta(null);
  };

  const sendRequest = async () => {
    setSending(true);
    setRespText("");
    const t0 = performance.now();
    try {
      const opts = { method: ep.method, headers: {} };
      if (ep.method === "POST" && reqBody.trim()) {
        try {
          JSON.parse(reqBody);
        } catch (parseErr) {
          setRespMeta({ status: "JSON Error", ok: false, ms: 0, serverTiming: "" });
          setRespText(`Invalid JSON body: ${parseErr.message}`);
          setSending(false);
          return;
        }
        opts.headers["Content-Type"] = "application/json";
        opts.body = reqBody;
      }
      const res = await fetch(ep.path, opts);
      const ms = Math.round(performance.now() - t0);
      const serverTiming = res.headers.get("Server-Timing") || "";
      const txt = await res.text();
      let formatted = txt;
      try {
        formatted = JSON.stringify(JSON.parse(txt), null, 2);
      } catch {
        /* keep raw */
      }
      setRespMeta({ status: res.status, ok: res.ok, ms, serverTiming });
      setRespText(formatted.slice(0, 6000));
    } catch (err) {
      setRespMeta({ status: 0, ok: false, ms: 0, serverTiming: "" });
      setRespText(err.message);
    } finally {
      setSending(false);
    }
  };

  const copySample = () => {
    navigator.clipboard?.writeText(reqBody || ep.path);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="space-y-4">
      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold flex items-center gap-2">
            <BookOpen size={16} className="text-cyan-400" /> Algorithm Guide, Interview Q&amp;As &amp; API Playground
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Complete reference for Option 2 (Batch-Queue Concurrency Sizing) + interactive API tester.
          </p>
        </div>
        <a href="/docs" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl qf-gradient text-white text-xs font-bold">
          Open Interactive /docs <ExternalLink size={13} />
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="card p-5 space-y-2">
          <h3 className="font-bold text-sm text-cyan-600 dark:text-cyan-400">1. FIFO Min-Heap Feasibility Check</h3>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Given candidate worker count <code>K</code>, maintain a min-heap of worker-free times. Each job in FIFO order pops the earliest-free worker, adds its duration, and checks <code>finish ≤ T</code>. When <code>K ≥ M</code>, every job starts at <code>t = 0</code> so QueueFit checks <code>max(durations) ≤ T</code> in <code>O(M)</code> with zero heap allocation.
          </p>
        </div>
        <div className="card p-5 space-y-2">
          <h3 className="font-bold text-sm text-emerald-600 dark:text-emerald-400">2. Why It Is Strictly Monotonic</h3>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            With identical independent workers, fixed FIFO order, and fixed durations starting at <code>t = 0</code>, adding an extra worker never delays any job. Thus <code>feasible(K)</code> transitions strictly once from <code>False</code> to <code>True</code>.
          </p>
        </div>
        <div className="card p-5 space-y-2">
          <h3 className="font-bold text-sm text-rose-500">3. Spec Example 2 Trap ([90, 20, 20], T=60)</h3>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            Naive <code>ceil(130 / 60) = 3</code> underestimates silently because the single <strong>90-minute</strong> job alone exceeds <strong>60 minutes</strong> regardless of worker count. QueueFit detects <code>max_job &gt; T</code> and returns <code>INFEASIBLE</code>.
          </p>
        </div>
        <div className="card p-5 space-y-2">
          <h3 className="font-bold text-sm text-violet-600 dark:text-violet-400">4. Min vs Max Binary Search Loop (Trifecta)</h3>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            <strong>Minimum True (QueueFit &amp; <a href="https://thresholdfit.vercel.app" target="_blank" rel="noreferrer" className="underline text-indigo-500">ThresholdFit</a>):</strong> <code>mid = floor((lo + hi)/2)</code>; <code>hi = mid</code> on <code>True</code>, <code>lo = mid + 1</code> on <code>False</code>.<br />
            <strong>Maximum True (<a href="https://corridorfit-flame.vercel.app" target="_blank" rel="noreferrer" className="underline text-emerald-500">CorridorFit</a>):</strong> <code>mid = ceil((lo + hi)/2)</code>; <code>lo = mid</code> on <code>True</code>, <code>hi = mid − 1</code> on <code>False</code>.
          </p>
        </div>
      </div>

      {/* Live In-App API Playground */}
      <div className="card p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Terminal size={15} className="text-indigo-400" /> Interactive API Playground
          </h3>
          <div className="flex items-center gap-2">
            <button type="button" onClick={copySample} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg surface-subtle border border-[var(--border-color)] font-semibold">
              {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
            </button>
            <button type="button" disabled={sending} onClick={sendRequest} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg qf-gradient text-white font-bold disabled:opacity-60">
              <Play size={12} fill="currentColor" /> {sending ? "Sending…" : "Send Request"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {ENDPOINTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => switchEndpoint(item.id)}
              className={`px-2.5 py-1 rounded-lg font-mono text-[11px] border transition ${
                selectedEp === item.id ? "qf-gradient text-white border-transparent font-bold" : "surface-subtle text-[var(--text-secondary)] border-[var(--border-color)]"
              }`}
            >
              {item.method} {item.path}
            </button>
          ))}
        </div>

        {ep.method === "POST" && (
          <textarea
            rows={7}
            value={reqBody}
            onChange={(e) => setReqBody(e.target.value)}
            spellCheck={false}
            placeholder="(empty body)"
            className="w-full qf-input p-3 font-mono text-[11px]"
          />
        )}

        {respMeta && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className={`px-2 py-0.5 rounded-full font-bold border ${respMeta.ok ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/35" : "bg-rose-500/15 text-rose-500 border-rose-500/35"}`}>
                HTTP {respMeta.status}
              </span>
              <span className="text-[var(--text-secondary)]">{respMeta.ms} ms</span>
              {respMeta.serverTiming && <span className="text-cyan-600 dark:text-cyan-400">{respMeta.serverTiming}</span>}
            </div>
            <pre className="surface-subtle rounded-xl p-3 font-mono text-[11px] max-h-64 overflow-auto">{respText}</pre>
          </div>
        )}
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
    </div>
  );
}
