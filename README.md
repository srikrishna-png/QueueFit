# QueueFit — Batch-Queue Concurrency Sizing (ThresholdFit Option 2)

**Live Demo:** https://queuefit-seven.vercel.app *(Vercel + MongoDB Atlas Free M0, zero Docker)*  
**GitHub:** https://github.com/srikrishna-png/QueueFit

A clean, full-stack capacity planner built around **Binary Search on Answer + FIFO Min-Heap Simulation** (`heapq`), implementing **Option 2** from the ThresholdFit specification with zero Docker.

---

## Problem
Given ordered job durations `[d_0, d_1, ..., d_{M-1}]` and a hard completion deadline `T`, find the **minimum parallel worker-pool size `K*`** in `[LO, HI]` so every job finishes on or before `T` under FIFO dispatch (each job goes to whichever worker frees up earliest).

- **Naive:** Linear scan (`K = LO, LO+1, ...`) — `O((K* − LO) · M log min(K, M))`
- **Optimized:** Binary Search on Answer — `O(log(HI − LO) · M log min(K, M))` (plus optional **Exponential + Binary** galloping search)
- **Fast `K ≥ M` optimization:** When `workers ≥ len(jobs)`, every job starts at `t = 0` — skips heap allocation completely and checks `max(durations) ≤ T` in `O(M)`.

### Spec Example 2 (Built-in Default)
- Input: `[90, 20, 20]`, deadline `T = 60`, `K = 5` (also tested at `K = 1`).
- Naive `ceil(130 / 60) = 3` workers **underestimates** — a single `90`-minute job exceeds `60` minutes no matter how many workers exist.
- QueueFit detects `max_job > T` and returns **`INFEASIBLE`**.

---

## 7 Tabs
1. **Optimizer** — Spec Example 2 trap + real presets (`CI / CD Test Pipeline`, `Nightly Billing`, `Video Transcode`, `Kitchen Rush`, `Custom`), Hero `K*`, boundary proof (`feasible(K*) = TRUE`, `feasible(K*−1) = FALSE`), Gantt preview.
2. **Worker Timeline** — Interactive **What-If slider** dragging worker count `K` live in the browser (`workerSim.js`, 0 API calls) with red missed-deadline highlighting.
3. **Race & Trace** — Time-travel debugger (`Space`, `←/→`, `R`), shrinking `[LO, MID, HI]` bar, monotonicity strip (`F → T`), and Binary/Exponential vs. Linear step lists.
4. **Benchmarks** — `M = 50,000` jobs (`1% / 50% / 99%` on `[1, 50,000]` + full `[1, 1,000,000]` range sweep), Chart.js & Matplotlib PNG toggle, live mini-benchmark.
5. **Edge Case Lab** — `10/10` executable presets (incl. Example 2 `K=5` & `K=1`) + randomized differential fuzz tester (`Binary == Exponential == Linear`).
6. **Queues & Runs** — Save/generate/upload CSV or JSON queues, run history, multi-run comparison, CSV export. Works out-of-the-box in memory; persists to **MongoDB** when `MONGODB_URI` is set.
7. **Docs & API** — Plain-English algorithm guide, complexity table, and live `/docs` Swagger link.

---

## Verified Benchmarks (`Python 3.14.0`, 1 warmup + 5 timed runs averaged)
> **Mathematical Note:** For `M` independent jobs starting at `t = 0`, `K* ≤ M` always. Exact `1% / 50% / 99%` positions are therefore measured on `[1, 50,000]`, while the scaling sweep covers the full `[1, 1,000,000]` domain.

| Case (`M = 50,000`) | True `K*` | Binary Calls | Binary Avg | `p95` Check | Linear Calls | Check Speedup |
|---|---:|---:|---:|---:|---:|---:|
| **1%** | `500` | **17** | `294.06 ms` | `39.83 ms` | `500` | **29.4×** (`96.6%`) |
| **50%** | `25,000` | **16** | `84.83 ms` | `33.58 ms` | `25,000` | **1,562.5×** (`99.936%`) |
| **99%** | `49,500` | **17** | `48.27 ms` | `5.76 ms` | `49,500` | **2,911.8×** (`99.9657%`) |

Full report: [docs/BENCHMARK_REPORT.md](docs/BENCHMARK_REPORT.md) · Charts: `benchmarks/charts/`.

---

## Run Locally (Zero Docker)
```powershell
# Backend (FastAPI on :8000)
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt -r requirements-dev.txt -r benchmarks\requirements-bench.txt
.\.venv\Scripts\uvicorn.exe backend.main:app --reload --port 8000

# Frontend (Vite on :5173)
cd frontend
npm install
npm run dev

# Tests & Benchmarks
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\python.exe benchmarks\run_benchmarks.py
```

Optional MongoDB: copy `.env.example` → `.env` (or `backend/.env`) and set `MONGODB_URI` (local or Atlas M0).

## Deploy to Vercel + MongoDB Atlas Free M0 (Zero Docker)
1. Push this repo to GitHub and import it in Vercel with **Framework Preset: `Other`** (leave Root Directory blank — `vercel.json` builds `frontend/dist` and routes `/api/*` + `/docs` to `api/index.py`).
2. Add **MongoDB Atlas** via Vercel Marketplace (select **Free M0 Sandbox**, `$0/mo`), which injects `MONGODB_URI` (`MONGO_URI` / `MONGODB_URL` also supported). Set `MONGODB_DB=queuefit`.
3. On first connect to an empty database, QueueFit auto-creates `$jsonSchema` validators + indexes and auto-seeds the 5 demo queues idempotently.
4. Runtime dependencies live in the lean root [requirements.txt](requirements.txt) (no `matplotlib` / `numpy`), and `benchmarks/**` is bundled via `vercel.json`.
