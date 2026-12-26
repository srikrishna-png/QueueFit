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
      msg = typeof err.detail === "string" ? err.detail : err.detail ? JSON.stringify(err.detail) : JSON.stringify(err);
    } catch {
      msg = (await res.text()) || msg;
    }
    throw new Error(msg);
  }
  const data = await res.json();
  return { data, clientMs, serverTiming };
}

export function csvSafe(val) {
  if (val === null || val === undefined) return "";
  let s = String(val);
  if (s && ["=", "+", "-", "@", "\t", "\r"].includes(s[0])) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

export function downloadTextFile(filename, content, mime = "text/csv") {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
