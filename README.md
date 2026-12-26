# QueueFit — Batch-Queue Concurrency Sizing (ThresholdFit Option 2)

[![Live Demo](https://img.shields.io/badge/Live_Demo-queuefit--seven.vercel.app-4f46e5?style=flat-square&logo=vercel)](https://queuefit-seven.vercel.app)
[![Python](https://img.shields.io/badge/Backend-FastAPI_%2B_PyMongo-0891b2?style=flat-square)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/Frontend-React_18_%2B_Vite_6-10b981?style=flat-square)](https://react.dev)

**Live Demo:** https://queuefit-seven.vercel.app *(Vercel + MongoDB Atlas Free M0, zero Docker)*  
**GitHub:** https://github.com/srikrishna-png/QueueFit  
**Companion Apps:** [ThresholdFit](https://thresholdfit.vercel.app) (Option 1: Manifest Capacity) · **CorridorFit** (Option 3: Corridor Spacing)

![QueueFit Optimizer UI](docs/screenshots/optimizer_ui.png)

![QueueFit Position Invariance](benchmarks/charts/position_invariance.png)

---

## Problem Statement
Given ordered job durations `[d_0, d_1, ..., d_{M-1}]` and a hard completion deadline `T`, find the **minimum parallel worker-pool size `K*`** in `[LO, HI]` so every job finishes on or before `T` under FIFO dispatch (each job goes to whichever worker frees up earliest, tracked via `heapq` min-heap).

- **Naive:** Linear scan (`K = LO, LO+1, ...`) — `O((K* − LO) · M log min(K, M))`
- **Optimized:** Binary Search on Answer — `O(log(HI − LO) · M log min(K, M))` (plus optional **Exponential + Binary** galloping search)
- **Fast `K ≥ M` optimization:** When `workers ≥ len(jobs)`, every job starts at `t = 0` — skips heap allocation completely and checks `max(durations) ≤ T` in `O(M)` time and `O(1)` space.

### Spec Example 2 (Built-in Default Trap)
- Input: `[90, 20, 20]`, deadline `T = 60`, `K = 5` (also tested at `K = 1`).
- Naive `ceil(130 / 60) = 3` workers **underestimates** silently — a single `90`-minute job exceeds `60` minutes no matter how many workers exist.
- QueueFit detects `max_job > T` and returns **`INFEASIBLE`** (`exact_match = true`).

---

## The 9 Tabs
| Group | Tab | Highlights |
|---|---|---|
| **MAIN** | **1. Optimizer** | Spec Example 2 trap + real presets (`+ Add Preset`, `Clone & Tweak`), manual input, 5 KPIs (incl. **Peak Space (Run)** KB, `min/max` check ms, `Solves/s`), Hero `K*`, boundary proof, FIFO vs LPT card, Worker Cost Savings, Gantt preview |
| **MAIN** | **2. Worker Timeline** | Dual **What-If sliders** (`Workers K` & `Deadline T`, `min = 1`) running live in-browser (`workerSim.js`, 0 API calls) with correct queue units (`sec`/`min`/`hr`), CSV schedule export, and `K* vs T` sensitivity curve |
| **MAIN** | **3. Algorithm Trace** | Time-travel debugger (`Space`, `←/→`, `R`), shrinking `[LO, MID, HI]` bar, **Peak Space KB** badge, monotonicity strip (`F → T`), and Binary/Exponential vs. Linear step lists |
| **MAIN** | **4. Benchmarks** | `M = 50,000` jobs (`1% / 50% / 99%` on `[1, 50,000]`), Search-Range Scaling Sweep table (`[1, 100]`–`[1, 1,000,000]`), Job-Count Scaling & Heap Space table + bar chart, Chart.js & Matplotlib PNG toggle, safe live mini-benchmark |
| **MAIN** | **5. Edge Case Lab** | `10/10` executable boundary presets (incl. Example 2 `K=5` & `K=1`) + randomized differential fuzz tester (`Binary == Exponential == Linear`) |
| **DATA & ANALYSIS** | **6. Dataset Studio** | Create/edit/delete reusable presets, CSV/JSON upload (≤ `4.5 MB`, strict validation), synthetic & exact-`K*` generator, IQR/MAD anomaly detector |
| **DATA & ANALYSIS** | **7. Run Comparison** | Side-by-side comparison of 2–4 saved runs with `p95 ms`, `Solves/s`, `Space (KB)`, utilization, and winner badge |
| **DATA & ANALYSIS** | **8. History & Analytics** | Date/status filters, MongoDB `$facet` analytics (`6` KPIs incl. `AVG CUT %`, `AVG p95 CHECK`, `AVG PEAK SPACE`), **Breakdown by Algorithm** table, Outcome Donut, Size Buckets Bar, Replay, formula-safe CSV/JSON exports, print PDF report |
| **LEARN** | **9. Docs & API** | Plain-English algorithm guide, complexity table, 3 interview Q&As, interactive API Playground, and live `/docs` Swagger link |

Top bar adds the **ThresholdFit Trifecta switcher** (`ThresholdFit` Live, `QueueFit` Active, `CorridorFit` companion badge), **MongoDB Atlas M0 `512 MB` storage quota bar**, and **Light/Dark theme toggle**.

---

## Verified Benchmarks (`Python 3.14.0`, 1 warmup + 5 timed runs averaged)
> **Mathematical Note:** For `M` independent jobs starting at `t = 0`, `K* ≤ M` always (extra workers stay idle forever). Exact `1% / 50% / 99%` positions are measured on `[1, 50,000]`, while the range sweep spans the full `[1, 1,000,000]` domain. Auxiliary space (`Aux KB`) is measured via a separate untimed `tracemalloc` pass (`record_trace=False`).

| Case (`M = 50,000`) | True `K*` | Bin Calls | Exp Calls (`KB`) | Bin Avg (`ms`) | Min–Max (`ms`) | `p95` (`ms`) | Solves/s | Aux KB | Linear Calls* | Check / Time Speedup* |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **1%** | `500` | **17** | `19` (`9.21`) | `140.332` | `0.0178–15.0336` | `15.0336` | `7.13` | `391.36` | `500`* | **29.4× / 0.13×** (`96.6%`) |
| **50%** | `25,000` | **16** | `31` (`513.31`) | `22.967` | `0.4364–10.3095` | `10.3095` | `43.54` | `391.88` | `25,000`* | **1,562.5× / 31.35×** (`99.936%`) |
| **99%** | `49,500` | **17** | `32` (`778.57`) | `31.985` | `0.769–2.6384` | `2.6384` | `31.26` | `776.17` | `49,500`* | **2,911.8× / 42.71×** (`99.9657%`) |

### Empirical `O(K)` Heap Space Scaling (`R = [1, 1,000,000]`)
| Jobs (`M`) | True `K*` | Binary Calls | Avg Solve (`ms`) | `p95` Check (`ms`) | Solves/s | Aux Space (`KB`) |
|---:|---:|---:|---:|---:|---:|---:|
| `1,000` | `500` | `21` | `1.094` | `0.1441` | `914.41` | **`16.31`** |
| `10,000` | `5,000` | `21` | `13.878` | `1.8377` | `72.06` | **`122.99`** |
| `50,000` | `25,000` | `21` | `92.272` | `10.9018` | `10.84` | **`489.14`** |

> **Resume Bullet:** Built **QueueFit**, a full-stack batch-queue concurrency planner (React, FastAPI, MongoDB Atlas) using **binary search on answer** and **exponential search** over a FIFO `heapq` min-heap simulator, cutting feasibility evaluations from **49,500 to 17** (**99.966% reduction**, **2,911.8×**) and solve time from **1,366.2 ms (lower bound) to 31.99 ms** (**42.7×**) on a **50,000-job** workload, with live `tracemalloc` run-space profiling and `1,000/1,000` fuzz-verified monotonicity.

## Design Trade-Offs
- **Why Linear beat Binary on wall-clock at `1%` (`18.19 ms` vs `140.33 ms`):** For `K = 1..499`, the `heapq` check exits almost immediately on the first oversized/late job (`~0.036 ms/call`), whereas Binary Search starts at `mid = 25,000`, building much larger heaps. By contrast, **Exponential Search** wins both speed (`49.95 ms`) AND memory (**`9.21 KB`** vs **`391.36 KB`**) when `K*` sits near `LO`.
- **FIFO vs. LPT:** Primary answers strictly preserve FIFO queue order as required by the spec. QueueFit shows an optional LPT (*Longest Processing Time first*) comparison card without altering the FIFO guarantee.
- **Min-Heap Space `O(min(K, M))`:** Unlike `O(1)` manifest/corridor checks, simulating `K` parallel workers maintains a heap of size `min(K, M)` (`16.31 KB` → `489.14 KB`). When `K ≥ M`, QueueFit bypasses the heap completely.
- **Atlas M0 Free Tier + Memory Fallback:** Connects seamlessly to MongoDB Atlas M0 (`$jsonSchema`, `$facet`, `dbStats` `512 MB` meter) and gracefully falls back to an in-memory store with `localStorage` custom-preset backup when offline.

Full report: [docs/BENCHMARK_REPORT.md](docs/BENCHMARK_REPORT.md) · Charts: `benchmarks/charts/`.

---

## Corridor Spacing Exercise Trace (`[0, 2, 5, 9, 14, 20]`, `K = 3`)
Also verified by `binary_search_max` in `tests/test_worker_pool.py` (`ceil-mid` loop):
- `lo = 1, hi = 20`: `mid = 10` → `0, 14` (**F**, `hi = 9`) · `mid = 5` → `0, 5, 14` (**T**, `lo = 5`) · `mid = 7` → `0, 9, 20` (**T**, `lo = 7`) · `mid = 8` → `0, 9, 20` (**T**, `lo = 8`) · `mid = 9` → `0, 9, 20` (**T**, `lo = 9`, done) → **`x* = 9`**.

---

## Testing & Robustness
Run all **10 automated tests** (`9` standalone unit/API/hardening tests pass offline; `1` MongoDB `$jsonSchema` integration test runs when `MONGODB_URI` is set):
```powershell
.\.venv\Scripts\python.exe -m pytest -v
```
Verified hardening: raw `NaN`/`Infinity` JSON → `422`, `StrictInt` rejects bools/floats, malformed JSON/CSV uploads → `422`, CSV formula-injection neutralization (`_csv_safe`), `10/10` edge cases, and `1,000/1,000` differential fuzz cases (`0` non-monotonic).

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

# Benchmarks
.\.venv\Scripts\python.exe benchmarks\run_benchmarks.py
```

## Deploy to Vercel + MongoDB Atlas Free M0 (Zero Docker)
1. Push this repo to GitHub and import it in Vercel with **Framework Preset: `Other`** (leave Root Directory blank — `vercel.json` builds `frontend/dist` and routes `/api/*` + `/docs` to `api/index.py`).
2. Add **MongoDB Atlas** via Vercel Marketplace (**Free M0 Sandbox**, `$0/mo`), which injects `MONGODB_URI` (`MONGO_URI` / `MONGODB_URL` also supported). Set `MONGODB_DB=queuefit`.
3. On first connect to an empty database, QueueFit auto-creates `$jsonSchema` validators + indexes and auto-seeds the 5 demo queues idempotently.
