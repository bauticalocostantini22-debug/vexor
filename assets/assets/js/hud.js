/* hud.js — Paneles del HUD: reloj, métricas animadas del sistema y memoria. */
(function () {
  const U = window.U;
  const start = U.startedAt;
  const walk = (v, min, max, step) => Math.max(min, Math.min(max, v + (Math.random() - 0.5) * step));

  function tickClock() {
    const now = new Date();
    const clock = $("#clock");
    if (clock) clock.textContent = now.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
    const dateLine = $("#date-line");
    if (dateLine) dateLine.textContent = now.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
    const secs = Math.floor((Date.now() - start) / 1000);
    const up = $("#uptime");
    if (up) up.textContent = String(Math.floor(secs / 60)).padStart(2, "0") + ":" + String(secs % 60).padStart(2, "0");
    const gr = $("#greeting-line");
    if (gr && U.memory.name) {
      const h = now.getHours();
      gr.textContent = (h < 6 ? "Buenas noches" : h < 13 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches") + ", " + U.memory.name + ". Todo en orden.";
    }
  }

  function tickMetrics() {
    const busy = U.state === "thinking" || U.state === "tool";
    const m = U.metrics;
    m.cpu = walk(m.cpu, busy ? 55 : 8, busy ? 96 : 48, busy ? 14 : 7);
    m.ram = walk(m.ram, 78, 94, 2);
    m.net = walk(m.net, 2, busy ? 88 : 45, 16);
    m.core = walk(m.core, 33, busy ? 58 : 46, 2.4);
    const set = (id, v, suffix = "%") => {
      const bar = $("#" + id), val = $("#" + id + "-v"), row = $("#d-" + id.slice(2));
      if (bar) bar.style.width = v + "%";
      if (val) val.textContent = Math.round(v) + suffix;
      if (row) row.textContent = Math.round(v) + suffix;
    };
    set("m-cpu", m.cpu); set("m-ram", m.ram); set("m-net", m.net); set("m-core", m.core, "°C");
    const previous = U.metrics.core;
    U.metrics.core = previous;
  }

  /* ---------- Memoria visible ---------- */
  window.refreshMemoryPanel = function () {
    const mem = U.memory;
    const nameEl = $("#mem-name");
    if (nameEl) nameEl.textContent = mem.name || "sin registrar";
    const list = $("#mem-notes");
    if (list) {
      list.innerHTML = mem.notes.map((n, i) =>
        `<li class="flex items-start gap-2 rounded-lg bg-white/[0.04] px-3 py-2 ring-1 ring-white/[0.06]">
           <span class="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ultra"></span>
           <span class="flex-1 leading-snug">${n.text.replace(/</g, "&lt;")}</span>
           <button data-note="${i}" class="shrink-0 text-zinc-600 transition hover:text-ultra" aria-label="Borrar nota">✕</button>
         </li>`).join("");
    }
    const empty = $("#mem-empty");
    if (empty) empty.style.display = mem.notes.length ? "none" : "";
    const cc = $("#cmd-count");
    if (cc) cc.textContent = U.memory.commandsCount || 0;
  };

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-note]");
    if (!btn) return;
    U.memory.notes.splice(+btn.dataset.note, 1);
    window.saveMemory();
    window.refreshMemoryPanel();
    showToast("Nota eliminada de la memoria.");
  });

  $("#clear-memory")?.addEventListener("click", () => {
    if (!U.memory.notes.length && !U.memory.name) return;
    U.memory.notes = []; U.memory.name = "";
    window.saveMemory(); window.refreshMemoryPanel();
    showToast("Memoria local limpia.");
  });

  /* ---------- Forma de onda (reacciona al estado) ---------- */
  (function startWave() {
    const canvas = $("#wave-canvas"); if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let W = 0, H = 0;
    function fit() {
      const r = canvas.getBoundingClientRect();
      W = r.width; H = r.height;
      canvas.width = Math.max(1, W * dpr); canvas.height = Math.max(1, H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    new ResizeObserver(fit).observe(canvas);
    fit();
    const AMP = { idle: 0.14, wake: 0.65, listening: 0.55, thinking: 0.32, tool: 0.6, speaking: 0.95, done: 0.2, error: 0.45 };
    function frame(t) {
      requestAnimationFrame(frame);
      if (!W) return;
      const amp = AMP[window.U.state] ?? 0.15; const T = window.U.theme;
      ctx.clearRect(0, 0, W, H);
      const N = 44, gap = W / N, mid = H / 2;
      const grad = ctx.createLinearGradient(0, 0, W, 0);
      grad.addColorStop(0, `rgba(${T.pRgb},0.9)`);
      grad.addColorStop(0.5, "rgba(230,235,242,0.95)");
      grad.addColorStop(1, `rgba(${T.aRgb},0.85)`);
      ctx.fillStyle = grad;
      for (let i = 0; i < N; i++) {
        const env = Math.sin((i / N) * Math.PI);
        const v = (0.35 + 0.65 * Math.abs(Math.sin(t * 0.004 + i * 0.55) * Math.sin(t * 0.0013 + i * 0.18)));
        const h = Math.max(2, v * env * amp * H * 0.92);
        ctx.fillRect(i * gap + gap * 0.22, mid - h / 2, Math.max(1.5, gap * 0.5), h);
      }
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(0, mid, W, 1);
    }
    requestAnimationFrame(frame);
  })();

  tickClock(); tickMetrics(); window.refreshMemoryPanel();
  setInterval(tickClock, 1000);
  setInterval(tickMetrics, 1600);
})();
