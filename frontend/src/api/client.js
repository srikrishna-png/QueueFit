export async function apiFetch(path, { method = "GET", body, isForm = false, signal } = {}) {
  const opts = { method, signal, headers: {} };
  if (body !== undefined) {
    if (isForm) {
      opts.body = body;
    } else {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
  }
  const t0 = performance.now();
  const res = await fetch(path, opts);
  const clientMs = Math.round(performance.now() - t0);
  const serverTiming = res.headers.get("Server-Timing") || "";
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const err = await res.json();
      msg = err.detail || JSON.stringify(err);
    } catch {
      msg = (await res.text()) || msg;
    }
    throw new Error(msg);
  }
  const data = await res.json();
  return { data, clientMs, serverTiming };
}
