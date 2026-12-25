/**
 * Pure JS mirror of backend FIFO min-heap simulation for zero-latency What-If slider dragging.
 * Matches backend/algo/worker_pool.py exactly.
 */
export function simulateWorkerPoolJS(durations, deadline, workers, labels = []) {
  const m = durations.length;
  const totalWork = durations.reduce((a, b) => a + b, 0);
  if (m === 0) {
    return { feasible: true, workers: Math.max(0, workers), makespan: 0, slack: deadline, utilizationPct: 0, schedule: [], offendingJob: null };
  }
  if (workers <= 0) {
    return { feasible: false, workers, makespan: 0, slack: 0, utilizationPct: 0, schedule: [], offendingJob: 0 };
  }

  const eff = Math.min(workers, m);
  // Array-backed free-time tracker (super fast for <= 300 UI jobs)
  const freeAt = new Array(eff).fill(0);
  const schedule = [];
  let makespan = 0;
  let offendingJob = null;
  let offendingFinish = null;

  for (let i = 0; i < m; i++) {
    let bestW = 0;
    for (let w = 1; w < eff; w++) {
      if (freeAt[w] < freeAt[bestW]) bestW = w;
    }
    const start = freeAt[bestW];
    const dur = durations[i];
    const finish = start + dur;
    freeAt[bestW] = finish;
    if (finish > makespan) makespan = finish;
    const missed = finish > deadline;
    if (missed && offendingJob === null) {
      offendingJob = i;
      offendingFinish = finish;
    }
    schedule.push({
      job_index: i,
      label: labels[i] || `Job #${i + 1}`,
      worker: bestW,
      start,
      duration: dur,
      finish,
      missed_deadline: missed,
    });
  }

  return {
    feasible: offendingJob === null,
    workers,
    makespan,
    slack: deadline - makespan,
    utilizationPct: deadline > 0 ? Math.round((totalWork / (eff * deadline)) * 10000) / 100 : 0,
    schedule,
    offendingJob,
    offendingFinish,
  };
}
