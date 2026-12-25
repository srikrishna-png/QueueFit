# QueueFit — Beginner's Guide (Zero Coding Required!)

## What Does QueueFit Do?
Imagine a café kitchen with **15 orders** arriving at lunch rush. You promise every customer their food in **35 minutes**.  
**Question:** What is the **fewest chefs** you need to hire so nobody gets their food late?

- Too few chefs? Orders pile up and miss the 35-minute promise.
- Too many chefs? You waste money paying chefs to stand idle.
- **Hidden trap:** If one slow roast takes **90 minutes** alone and your promise is **60 minutes**, hiring 100 chefs still fails! QueueFit catches that and tells you **`INFEASIBLE`**.

## How the App Works (Restaurant Analogy)
- **Browser screen (React + Tailwind + Chart.js):** The dining room — buttons, sliders, and timeline bars you click and drag.
- **Server (FastAPI in Python):** The office manager — checks your numbers, runs the smart math, and sends back JSON answers.
- **Database (MongoDB Atlas or Built-in Store):** The filing cabinet — remembers custom presets and past runs permanently once connected.

## Why Binary Search Is So Fast
Instead of testing `1 chef, 2 chefs, 3 chefs, ... 49,500 chefs` one by one (**Linear Scan**), **Binary Search** jumps right to the middle and cuts the remaining guesses **in half every single step**:
- Checking **49,500** options takes **`17` guesses** instead of `49,500` (**`2,911.8×` fewer checks**!).
- Checking **1,000,000** options takes at most **`21` guesses**!

## Tour of the 9 Tabs
1. **Optimizer** — Pick a preset, type manual jobs, click **`+ Add Preset`** or **`Clone & Tweak`**, see optimal workers `K*`, cost savings, FIFO vs LPT, and exact proof (`feasible(K*) = TRUE`, `feasible(K*−1) = FALSE`).
2. **Worker Timeline** — Drag **Workers (`K`)** and **Deadline (`T`)** sliders live and download the schedule as CSV.
3. **Algorithm Trace** — Step forward/backward through every guess (`Space`, `←/→`, `R`).
4. **Benchmarks** — See the `50,000`-job proof, charts, Complexity Playground sliders, and run a live mini-benchmark.
5. **Edge Case Lab** — Test `10` tricky traps (including `Example 2: [90, 20, 20], T=60`) and run randomized fuzz tests.
6. **Dataset Studio** — Create, edit, clone, delete, upload CSV/JSON, generate synthetic queues, and spot outlier jobs.
7. **Run Comparison** — Compare 2–4 saved runs side-by-side to see which algorithm won.
8. **History & Analytics** — Track past runs, filter by date/status, Replay in Trace, download CSV/JSON, or print PDF.
9. **Docs & API** — Plain-English guides, interview Q&As, and a live **API Playground** to test requests directly.
