import React, { useMemo, useState } from "react";
import { AlertTriangle, BookmarkPlus, CheckCircle2, Download, Eye, Pencil, Plus, RefreshCw, Search, Trash2, Upload } from "lucide-react";
import { apiFetch, downloadTextFile } from "../api/client.js";
import { ErrorBanner } from "../components/Shared.jsx";
import { detectDurationAnomalies } from "../utils/anomaly.js";

const SAMPLE_QUEUE_CSV = `label,duration\nauth-tests,25\nasset-build,40\ndb-migrate,15\nml-eval,50\nsmoke-suite,30\n`;

export default function DatasetStudioTab({ workloads, onRefreshWorkloads, onOpenWorkload }) {
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Custom");
  const [unit, setUnit] = useState("min");
  const [deadline, setDeadline] = useState(60);
  const [durationsText, setDurationsText] = useState("25, 40, 15, 50, 30, 18");
  const [labelsText, setLabelsText] = useState("");
  const [genName, setGenName] = useState("Synthetic Burst Queue");
  const [genJobs, setGenJobs] = useState(60);
  const [genDist, setGenDist] = useState("skewed");
  const [genDeadline, setGenDeadline] = useState(120);
  const [genTarget, setGenTarget] = useState("");
  const [preview, setPreview] = useState(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const filteredWorkloads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workloads;
    return workloads.filter(
      (w) =>
        w.name?.toLowerCase().includes(q) ||
        w.category?.toLowerCase().includes(q) ||
        w.workload_id?.toLowerCase().includes(q)
    );
  }, [workloads, search]);

  const handleSaveManual = async (e) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      const durs = durationsText.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean).map(Number);
      if (!durs.length || durs.some((n) => !Number.isInteger(n) || n < 0)) {
        throw new Error("Enter valid non-negative integer durations separated by commas.");
      }
      const lbls = labelsText.split(",").map((s) => s.trim()).filter(Boolean);
      const body = {
        name: name.trim() || "Custom Preset",
        category: category.trim() || "Custom",
        unit,
        deadline: Number(deadline),
        durations: durs,
        labels: lbls.length ? lbls : undefined,
        description: `Custom preset (${durs.length} jobs, T=${deadline} ${unit}).`,
      };
      const { data } = editingId
        ? await apiFetch(`/api/workloads/${editingId}`, { method: "PUT", body })
        : await apiFetch("/api/workloads", { method: "POST", body });
      setMsg(
        editingId
          ? `Updated preset "${data.workload.name}".`
          : `Saved preset "${data.workload.name}". It now appears right inside Optimizer!`
      );
      setEditingId(null);
      setName("");
      setLabelsText("");
      onRefreshWorkloads();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleEdit = async (wl) => {
    setError("");
    try {
      const { data } = await apiFetch(`/api/workloads/${wl.workload_id}`);
      const durs = data.durations || data.durations_preview || [];
      setEditingId(wl.workload_id);
      setName(wl.name);
      setCategory(wl.category || "Custom");
      setUnit(wl.unit || "min");
      setDeadline(wl.deadline);
      setDurationsText(durs.join(", "));
      setLabelsText((data.labels_preview || []).slice(0, durs.length).join(", "));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err.message);
    }
  };

  const handleGenerate = async () => {
    setError("");
    setMsg("");
    try {
      await apiFetch("/api/workloads/generate", {
        method: "POST",
        body: {
          name: genName,
          num_jobs: Number(genJobs),
          distribution: genDist,
          deadline: Number(genDeadline),
          target_workers: genTarget === "" ? null : Number(genTarget),
          save: true,
        },
      });
      setMsg(`Generated & saved "${genName}" (${genJobs} jobs).`);
      onRefreshWorkloads();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    try {
      await apiFetch(`/api/workloads/upload?deadline=${Number(deadline) || 60}`, { method: "POST", body: fd, isForm: true });
      setMsg(`Uploaded "${file.name}" successfully.`);
      onRefreshWorkloads();
    } catch (err) {
      setError(err.message);
    } finally {
      e.target.value = "";
    }
  };

  const handlePreview = async (wl) => {
    setError("");
    try {
      const { data } = await apiFetch(`/api/workloads/${wl.workload_id}`);
      setPreview(data);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSeed = async () => {
    setError("");
    const { data } = await apiFetch("/api/workloads/seed", { method: "POST" });
    setMsg(`Seeded ${data.seeded} demo queues (${data.storage_mode}).`);
    onRefreshWorkloads();
  };

  const handleDelete = async (id) => {
    try {
      await apiFetch(`/api/workloads/${id}`, { method: "DELETE" });
      if (preview?.workload_id === id) setPreview(null);
      onRefreshWorkloads();
    } catch (err) {
      setError(err.message);
    }
  };

  const anomaly = useMemo(() => {
    if (!preview?.durations_preview) return null;
    return detectDurationAnomalies(preview.durations_preview, preview.deadline);
  }, [preview]);

  return (
    <div className="space-y-4">
      <ErrorBanner message={error} onDismiss={() => setError("")} />
      {msg && <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/35 px-4 py-2 text-xs text-emerald-700 dark:text-emerald-300">{msg}</div>}

      {/* Create Custom Preset Card */}
      <form onSubmit={handleSaveManual} className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <BookmarkPlus size={16} className="text-cyan-400" /> Add New Preset Queue
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">Create reusable presets that appear instantly on the Optimizer tab.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => downloadTextFile("sample_queue.csv", SAMPLE_QUEUE_CSV, "text/csv")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-subtle border border-[var(--border-color)] text-xs font-semibold">
              <Download size={13} /> Sample CSV
            </button>
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-subtle border border-[var(--border-color)] text-xs font-semibold">
              <Upload size={13} /> Upload CSV / JSON
              <input type="file" accept=".csv,.json,.txt" onChange={handleUpload} className="hidden" />
            </label>
            <button type="button" onClick={handleSeed} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-subtle border border-[var(--border-color)] text-xs font-semibold">
              <RefreshCw size={13} /> Seed Demos
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Preset Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekend ETL" className="w-full qf-input px-3 py-2" required />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Category</span>
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. DevOps" className="w-full qf-input px-3 py-2" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Deadline (T)</span>
            <input type="number" min="1" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="w-full qf-input px-3 py-2 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Time Unit</span>
            <select value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full qf-input px-3 py-2">
              <option value="min">Minutes (min)</option>
              <option value="sec">Seconds (sec)</option>
              <option value="hr">Hours (hr)</option>
            </select>
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="font-semibold text-[var(--text-secondary)]">Job Durations (integers)</span>
            <input value={durationsText} onChange={(e) => setDurationsText(e.target.value)} placeholder="25, 40, 15, 50..." className="w-full qf-input px-3 py-2 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Job Labels (optional)</span>
            <input value={labelsText} onChange={(e) => setLabelsText(e.target.value)} placeholder="build, test, deploy" className="w-full qf-input px-3 py-2" />
          </label>
          <div className="flex items-end">
            <button type="submit" className="w-full qf-gradient text-white rounded-xl px-4 py-2 font-bold inline-flex items-center justify-center gap-1.5">
              <Plus size={14} /> {editingId ? "Update Preset" : "Save Preset"}
            </button>
          </div>
        </div>
        {editingId && (
          <div className="text-[11px] text-cyan-600 dark:text-cyan-300 flex items-center gap-2">
            Editing preset <code>{editingId}</code> ·{" "}
            <button type="button" onClick={() => { setEditingId(null); setName(""); }} className="underline">Cancel edit</button>
          </div>
        )}
      </form>

      {/* Synthetic Generator */}
      <div className="card p-5 space-y-3">
        <h3 className="text-sm font-bold">Synthetic Queue Generator</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <label className="space-y-1 lg:col-span-2">
            <span className="font-semibold text-[var(--text-secondary)]">Queue Name</span>
            <input value={genName} onChange={(e) => setGenName(e.target.value)} className="w-full qf-input px-3 py-2" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Jobs (M)</span>
            <input type="number" min="5" max="50000" value={genJobs} onChange={(e) => setGenJobs(e.target.value)} className="w-full qf-input px-3 py-2 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">Distribution</span>
            <select value={genDist} onChange={(e) => setGenDist(e.target.value)} className="w-full qf-input px-3 py-2">
              <option value="uniform">Uniform</option>
              <option value="skewed">Skewed (outliers)</option>
              <option value="bimodal">Bimodal</option>
              <option value="equal">Equal</option>
              <option value="exact_target">Exact Target K*</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-secondary)]">{genDist === "exact_target" ? "Target K*" : "Deadline (T)"}</span>
            <input
              type="number"
              min="1"
              value={genDist === "exact_target" ? genTarget : genDeadline}
              onChange={(e) => (genDist === "exact_target" ? setGenTarget(e.target.value) : setGenDeadline(e.target.value))}
              className="w-full qf-input px-3 py-2 font-mono"
            />
          </label>
          <div className="flex items-end">
            <button type="button" onClick={handleGenerate} className="w-full qf-gradient text-white rounded-xl px-3 py-2 font-bold">Generate</button>
          </div>
        </div>
      </div>

      {/* Saved Presets Grid */}
      <div className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">Saved Queues &amp; Presets ({filteredWorkloads.length})</h3>
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search queues…"
              className="qf-input pl-8 pr-3 py-1.5 text-xs w-52"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          {filteredWorkloads.map((w) => (
            <div key={w.workload_id} className="surface-subtle rounded-xl p-3 flex items-center justify-between gap-2">
              <button type="button" onClick={() => onOpenWorkload(w.workload_id)} className="text-left min-w-0 flex-1 hover:opacity-80">
                <div className="font-bold truncate">{w.name}</div>
                <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                  {w.job_count.toLocaleString()} jobs · T={w.deadline} {w.unit || "min"} · max={w.max_job} · {w.category}
                </div>
              </button>
              <button type="button" onClick={() => handleEdit(w)} aria-label={`Edit ${w.name}`} className="p-1.5 text-indigo-400 hover:bg-indigo-500/10 rounded-lg" title="Edit / Tweak Preset">
                <Pencil size={14} />
              </button>
              <button type="button" onClick={() => handlePreview(w)} aria-label={`Preview ${w.name}`} className="p-1.5 text-cyan-400 hover:bg-cyan-500/10 rounded-lg" title="Preview & Anomaly Check">
                <Eye size={14} />
              </button>
              <button type="button" onClick={() => handleDelete(w.workload_id)} aria-label={`Delete ${w.name}`} className="p-1.5 text-[var(--text-secondary)] hover:text-rose-400 rounded-lg" title="Delete">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Dataset Anomaly Detector (IQR / MAD) + Preview Table */}
      {preview && anomaly && (
        <div className="card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Anomaly Detector (IQR / MAD) — {preview.name}</h3>
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
              anomaly.status === "CLEAN"
                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/35"
                : "bg-amber-500/15 text-amber-400 border-amber-500/35"
            }`}>
              {anomaly.status === "CLEAN" ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
              {anomaly.status === "CLEAN" ? "CLEAN" : `${anomaly.flags.length} FLAG(S)`}
            </span>
          </div>
          {anomaly.stats && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs font-mono">
              {[["Min", anomaly.stats.min], ["Q1", anomaly.stats.q1], ["Median", anomaly.stats.median], ["Q3", anomaly.stats.q3], ["Max", anomaly.stats.max], ["MAD", anomaly.stats.mad]].map(([k, v]) => (
                <div key={k} className="surface-subtle rounded-lg p-2 text-center">
                  <div className="text-[10px] text-[var(--text-secondary)]">{k}</div>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
          )}
          {anomaly.flags.map((f, i) => (
            <div key={i} className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-700 dark:text-amber-200">{f}</div>
          ))}
          <div className="max-h-56 overflow-y-auto border-t border-[var(--border-color)]/60 pt-2">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="text-left text-[10px] uppercase text-[var(--text-secondary)]">
                  <th className="py-1">#</th><th className="py-1">Job Label</th><th className="py-1 text-right">Duration</th><th className="py-1 text-right">vs Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]/40">
                {(preview.durations_preview || []).slice(0, 60).map((d, i) => (
                  <tr key={i}>
                    <td className="py-1 text-[var(--text-secondary)]">{i + 1}</td>
                    <td className="py-1 font-sans">{preview.labels_preview?.[i] || `Job #${i + 1}`}</td>
                    <td className="py-1 text-right">{d}</td>
                    <td className={`py-1 text-right font-bold ${d > preview.deadline ? "text-rose-400" : "text-emerald-400"}`}>
                      {d > preview.deadline ? "EXCEEDS T" : "OK"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
