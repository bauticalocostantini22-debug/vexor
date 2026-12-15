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

  const SYSTEM = "Sos Vexor, un asistente de inteligencia superior, preciso y con un sarcasmo leve pero servicial. Respondé en español rioplatense (voseo), claro y conciso (2 a 5 oraciones salvo que pidan detalle). No digas que sos un modelo de lenguaje.";

  /* Respaldo en la nube sin clave (Kilo Gateway): funciona desde cualquier PC con internet */
  async function runCloud(message, history = []) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 45000);
    try {
      const messages = [
        { role: "system", content: SYSTEM },
        ...(history || []).slice(-6)
          .filter((h) => h.role === "user" || h.role === "assistant")
          .map((h) => ({ role: h.role, content: String(h.content).slice(0, 2000) })),
        { role: "user", content: message },
      ];
      const r = await fetch("https://ai-gateway.kilo.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "kilo-auto/free", messages }),
        signal: ctl.signal,
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      const text = (d.choices?.[0]?.message?.content || "").trim();
      if (!text) throw new Error("respuesta vacía");
      return { reply: text, steps: ["Nube: Kilo Gateway gratis (sin clave)"], engine: "Nube Kilo" };
    } finally { clearTimeout(t); }
  }

  async function run(message, history = [], strategy = "respaldo") {
    try {
      return await fetchJSON("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history, strategy }),
      }, 90000);
    } catch {
      return runCloud(message, history);
    }
  }

  async function health() {
    try { return await fetchJSON("/api/health", {}, 4000); }
    catch { return null; }
  }

  return { run, health, base };
})();
