/**
 * Simple deterministic IQR / MAD outlier detector for QueueFit job durations.
 * Flags unusually long or short jobs that can cause naive ceil(sum/T) estimates to fail.
 */
export function detectDurationAnomalies(durations, deadline) {
  if (!Array.isArray(durations) || durations.length < 3) {
    const oversized = (durations || []).filter((d) => deadline && d > deadline);
    return {
      status: oversized.length ? "FLAGGED" : "CLEAN",
      flags: oversized.map((d) => `Job duration ${d} exceeds deadline T=${deadline} (guarantees INFEASIBLE)`),
      stats: null,
    };
  }

  const sorted = [...durations].sort((a, b) => a - b);
  const n = sorted.length;
  const q = (p) => {
    const pos = (n - 1) * p;
    const base = Math.floor(pos);
    const rest = pos - base;
    return sorted[base] + (sorted[Math.min(n - 1, base + 1)] - sorted[base]) * rest;
  };
  const q1 = q(0.25);
  const median = q(0.5);
  const q3 = q(0.75);
  const iqr = q3 - q1;
  const upperFence = q3 + 1.5 * iqr;
  const lowerFence = Math.max(0, q1 - 1.5 * iqr);

  const absDevs = sorted.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
  const mad = absDevs[Math.floor(n / 2)] || 0;

  const flags = [];
  const highOutliers = durations.filter((d) => iqr > 0 && d > upperFence);
  if (highOutliers.length > 0) {
    flags.push(`${highOutliers.length} high-duration outlier(s) above IQR upper fence (${upperFence.toFixed(1)}) — e.g. ${highOutliers.slice(0, 3).join(", ")}.`);
  }
  if (deadline > 0) {
    const overT = durations.filter((d) => d > deadline);
    if (overT.length > 0) {
      flags.push(`${overT.length} job(s) strictly exceed deadline T=${deadline} (triggers INFEASIBLE regardless of workers).`);
    }
  }
  const zeros = durations.filter((d) => d === 0).length;
  if (zeros > 0) {
    flags.push(`${zeros} zero-duration job(s) detected.`);
  }

  return {
    status: flags.length ? "FLAGGED" : "CLEAN",
    flags,
    stats: {
      min: sorted[0],
      q1: Math.round(q1 * 10) / 10,
      median: Math.round(median * 10) / 10,
      q3: Math.round(q3 * 10) / 10,
      max: sorted[n - 1],
      mad: Math.round(mad * 10) / 10,
      upperFence: Math.round(upperFence * 10) / 10,
      lowerFence: Math.round(lowerFence * 10) / 10,
    },
  };
}
