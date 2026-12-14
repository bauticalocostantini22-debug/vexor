/* agent.js — Puente con el agente backend (OpenJarvis / Ollama local).
   Si el puente no responde, la app sigue con el cerebro local (Brain). */
window.Agent = (() => {
  const base = () => (window.U.memory.settings.backend || "http://127.0.0.1:8767").replace(/\/$/, "");

  async function fetchJSON(path, opts = {}, timeoutMs = 20000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(base() + path, { ...opts, signal: ctl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally { clearTimeout(t); }
  }

  async function run(message, history = []) {
    return fetchJSON("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history }),
    }, 30000);
  }

  async function health() {
    try { return await fetchJSON("/api/health", {}, 4000); }
    catch { return null; }
  }

  return { run, health, base };
})();
