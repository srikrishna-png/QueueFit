# QueueFit — Architecture & Proof Guide

**Scope:** ThresholdFit **Option 2 — Batch-Queue Concurrency Sizing**  
**Core Pattern:** Binary Search on Answer + Exponential Search + FIFO Min-Heap Feasibility Check  
**Stack (Zero Docker):** React + Vite + Tailwind + Chart.js | FastAPI + Pydantic + PyMongo | Memory fallback / MongoDB Atlas Free M0 | Vercel

---

## 1. System Architecture

```mermaid
flowchart LR
    U["Browser (9-Tab React UI)"] -->|"HTTP /api/* (GZip >= 500 B)"| API["FastAPI (backend/main.py)"]
    API --> ALGO["Pure Engine (backend/algo/ — stdlib only)"]
    API --> REPO["Storage Layer (backend/db/repositories.py)"]
    REPO -->|"MONGODB_URI set"| MONGO[("MongoDB Local / Atlas M0")]
    REPO -->|"Offline fallback"| MEM["In-Memory + localStorage Backup"]
    BENCH["benchmarks/run_benchmarks.py"] --> ALGO
    BENCH --> ART["results.json + 3 Matplotlib PNGs"] --> API
```

## 2. Monotonicity Proof (`worker_pool_feasible`)
Given `M` independent jobs with durations `d_0, …, d_{M-1} ≥ 0`, deadline `T > 0`, and FIFO assignment to the earliest-free worker (`heapq`):

- **Base case:** Before job `0`, adding a worker appends an extra `0` to the sorted multiset of worker-free times, so the first `K` sorted free times satisfy `f'_i ≤ f_i`.
- **Inductive step:** Assigning job `j` pops the minimum free time (`f'_0 ≤ f_0`), producing `f'_0 + d_j ≤ f_0 + d_j`, which preserves componentwise dominance after re-sorting.
- **Conclusion:** Every job finishes at or earlier under `K + 1` workers than under `K` workers. Therefore `feasible(K)` is strictly monotonic: `F, …, F, T, …, T`.

## 3. Fast `K ≥ M` Optimization
When candidate `K ≥ M`, every job runs simultaneously from `t = 0` on its own worker. `worker_pool_feasible` skips heap allocation completely and checks `max(durations) ≤ T` in `O(M)` time and `O(1)` auxiliary space.

## 4. FIFO vs. LPT Insight
- Primary solver preserves strict **FIFO** dispatch order (per assignment spec).
- `compare_fifo_vs_lpt()` compares strict FIFO against **LPT** (Longest Processing Time first) to illustrate when sorting heavy jobs ahead reduces required workers.

## 5. Mathematical Note on `M = 50,000` Benchmarks
For `M` independent jobs starting at `t = 0`, `K* ≤ M` always (more than `M` workers leaves excess workers idle forever). Therefore:
- Exact `1% / 50% / 99%` positions are benchmarked on **`[1, 50,000]`** (`K* = 500, 25,000, 49,500`).
- Range-scaling sweep spans **`[1, 100]` … `[1, 1,000,000]`**, proving Binary Search uses exactly `⌈log₂ R⌉ + 1 = 21` checks across `[1, 1,000,000]`.

## 6. MongoDB Collections & Indexes
- `workloads`: unique `{ workload_id: 1 }`, `{ created_at: -1 }` (auto-seeds 5 demo presets on an empty database).
- `jobs`: `$jsonSchema` requiring `duration ≥ 0`, `seq ≥ 0` (`bsonType: ["int", "long"]`); unique `{ workload_id: 1, seq: 1 }`.
- `optimization_runs`: unique `{ run_id: 1 }`, `{ created_at: -1 }`, `{ status: 1, created_at: -1 }`; queried in **1 round trip** via `$facet`.
