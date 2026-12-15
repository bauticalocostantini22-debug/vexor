/* app.js — Orquestación: modo Orbe/Cara, chat, comandos rápidos,
   teclado, configuración y conexión opcional con el backend OpenVexor. */
(function () {
  const U = window.U;
  const stage = $("#stage");

  /* ---------- Núcleo: único modo visual (sin cara) ---------- */
  function setMode(mode, { silent = false } = {}) {
    U.mode = "orb";
    U.memory.mode = "orb";
    U.auto = false;
    window.saveMemory();
    stage.dataset.mode = "orb";
    $("#orb-canvas")?.classList.add("is-active");
    $("#mode-orb")?.classList.add("is-active");
    $("#mode-orb")?.setAttribute("aria-pressed", "true");
    const label = $("#stage-mode-label");
    if (label) label.textContent = "Núcleo ígneo";
    if (!silent) showToast("Núcleo activado.");
  }
  window.applyAutoMode = () => {};
  const setAuto = () => {};

  /* ---------- Chat escondible ---------- */
  function setChatHidden(hidden, announce = true) {
    U.memory.chatHidden = hidden;
    window.saveMemory();
    $("#chat-aside")?.classList.toggle("chat-hidden", hidden);
    const showBtn = $("#chat-show");
    showBtn?.classList.toggle("is-visible", hidden);
    showBtn?.classList.toggle("hidden", !hidden);
    $("#chat-toggle-btn")?.setAttribute("aria-pressed", String(!hidden));
    if (announce) showToast(hidden ? "Chat oculto. Usá el botón rojo para volver." : "Chat visible.");
  }
  window.setChatHidden = setChatHidden;
  $("#chat-hide")?.addEventListener("click", () => setChatHidden(true));
  $("#chat-show")?.addEventListener("click", () => setChatHidden(false));
  $("#chat-toggle-btn")?.addEventListener("click", () => setChatHidden(!U.memory.chatHidden));

  $("#mode-orb")?.addEventListener("click", () => setMode("orb"));
  document.addEventListener("keydown", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key.toLowerCase() === "h") setChatHidden(!U.memory.chatHidden);
    if (e.key === "Escape") closeSettings();
  });

  /* ---------- Chat ---------- */
  const log = $("#chat-log");
  function bubble(role, text) {
    const sys = role === "sys";
    const el = document.createElement("div");
    el.className = "bubble " + (sys ? "bubble-sys" : role === "user" ? "bubble-user" : "bubble-bot") + " animate-pop";
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    const last = $("#last-response");
    if (!sys && last) last.textContent = text;
    return el;
  }

  /* ---------- Captura de pantalla (solo si el usuario la comparte) ---------- */
  function bubbleImage(src) {
    const wrap = document.createElement("div");
    wrap.className = "bubble bubble-bot animate-pop";
    const img = document.createElement("img");
    img.src = src; img.alt = "Captura de pantalla compartida";
    img.className = "w-full rounded-lg";
    const cap = document.createElement("p");
    cap.className = "mt-1.5 text-[11px] text-zinc-400";
    cap.textContent = "Pantalla compartida · " + new Date().toLocaleTimeString("es-AR");
    wrap.append(img, cap);
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
  }
  async function captureScreen() {
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("no soportado");
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = stream.getVideoTracks()[0];
      const video = document.createElement("video");
      video.srcObject = stream; video.muted = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 350));
      const vw = video.videoWidth || 640, vh = video.videoHeight || 360;
      const c = document.createElement("canvas");
      c.width = 560; c.height = Math.round(560 * vh / vw);
      c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
      track.stop();
      bubbleImage(c.toDataURL("image/jpeg", 0.82));
      bubble("sys", "Captura recibida. Solo se comparte si vos la elegís.");
      window.Voice.speak("Captura lista. La ves en el chat.");
    } catch {
      bubble("sys", "Captura cancelada o no disponible.");
      showToast("No se pudo capturar la pantalla.", "err");
    }
  }

  /* ---------- Mascota flotante (Document PiP): orbe sobre otras ventanas ---------- */
  let petWin = null;

  /* Respaldo: mascota DOM flotante, solo el orbe (sin caja ni ventana) */
  function openPetDom() {
    if (document.getElementById("pet-dom")) return;
    const wrap = document.createElement("div");
    wrap.id = "pet-dom";
    wrap.style.cssText = "position:fixed;right:18px;bottom:96px;width:150px;height:150px;z-index:70;background:transparent;touch-action:none";
    const cv = document.createElement("canvas");
    cv.width = 300; cv.height = 300;
    cv.style.cssText = "width:100%;height:100%;display:block;background:transparent;cursor:grab";
    const close = document.createElement("button");
    close.textContent = "✕";
    close.setAttribute("aria-label", "Cerrar mascota");
    close.style.cssText = "position:absolute;top:-4px;right:2px;background:transparent;border:0;color:#e8b84b;font-size:14px;cursor:pointer;text-shadow:0 1px 6px #000";
    wrap.append(cv, close);
    document.body.append(wrap);
    const ctx = cv.getContext("2d");
    const pts = [];
    for (let i = 0; i < 340; i++) {
      const y = 1 - (i / 339) * 2, rad = Math.sqrt(Math.max(0, 1 - y * y)), th = i * 2.39996;
      pts.push({ x: Math.cos(th) * rad, y, z: Math.sin(th) * rad, hot: i % 9 === 0, ph: Math.random() * 6.28 });
    }
    const sparks = Array.from({ length: 70 }, () => ({ a: Math.random() * 6.283, r0: 0.92 + Math.random() * 0.18, sp: 0.00025 + Math.random() * 0.0007, off: Math.random(), squash: 0.68 + Math.random() * 0.4, size: 0.9 + Math.random() * 2 }));
    let rot = 0, raf = 0;
    function frame(t) {
      if (!wrap.isConnected) return;
      raf = requestAnimationFrame(frame);
      const st = window.U.state; const T = window.U.theme;
      const speeds = { idle: 0.0028, wake: 0.007, listening: 0.005, thinking: 0.014, tool: 0.018, speaking: 0.009, done: 0.004, error: 0.001 };
      rot += speeds[st] ?? 0.003;
      let fold = st === "thinking" ? 0.86 : st === "tool" ? 0.9 : 1;
      if (st === "speaking") fold = 1 + Math.sin(t * 0.012) * 0.045;
      const cx = 150, cy = 150, R = 96;
      ctx.clearRect(0, 0, 300, 300);
      const ga = st === "speaking" ? 0.36 : 0.18;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.1);
      glow.addColorStop(0, `rgba(${T.pLight},${ga})`); glow.addColorStop(0.4, `rgba(${T.pRgb},${ga * 0.45})`); glow.addColorStop(1, `rgba(${T.pRgb},0)`);
      ctx.fillStyle = glow; ctx.fillRect(0, 0, 300, 300);
      ctx.lineWidth = 2; ctx.strokeStyle = `rgba(${T.aRgb},0.6)`; ctx.shadowColor = T.accent; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.14 * fold, t * 0.00045, t * 0.00045 + 2.1); ctx.stroke();
      ctx.strokeStyle = `rgba(${T.pSky},0.4)`;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.82 * fold, -t * 0.0006, -t * 0.0006 + 1.5); ctx.stroke();
      ctx.shadowBlur = 0;
      const cosY = Math.cos(rot), sinY = Math.sin(rot), cosX = Math.cos(0.42), sinX = Math.sin(0.42);
      const project = (x, y, z) => { const x1 = x * cosY - z * sinY, z1 = x * sinY + z * cosY, y1 = y * cosX - z1 * sinX; return [cx + x1 * R * fold, cy + y1 * R * fold]; };
      ctx.lineWidth = 1;
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI; ctx.beginPath();
        for (let j = 0; j <= 36; j++) { const th = (j / 36) * 6.283; const [px, py] = project(Math.cos(th) * Math.cos(a), Math.sin(th), Math.cos(th) * Math.sin(a)); j ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
        ctx.closePath(); ctx.strokeStyle = k % 3 === 0 ? `rgba(${T.aRgb},0.20)` : `rgba(${T.pMid},0.11)`; ctx.stroke();
      }
      for (const p of pts) {
        const x1 = p.x * cosY - p.z * sinY, z1 = p.x * sinY + p.z * cosY;
        const y1 = p.y * cosX - z1 * sinX, z2 = p.y * sinX + z1 * cosX;
        const depth = (z2 + 1) / 2, tw = 0.75 + Math.sin(t * 0.002 + p.ph) * 0.25;
        ctx.beginPath(); ctx.arc(cx + x1 * R * fold, cy + y1 * R * fold, p.hot ? 1.4 + depth * 3.6 : 0.9 + depth * 2, 0, 6.29);
        if (p.hot) { ctx.fillStyle = `rgba(255,${Math.round(165 + depth * 65)},60,${(0.3 + depth * 0.7) * tw})`; ctx.shadowColor = T.accent; ctx.shadowBlur = depth * 10; }
        else { ctx.fillStyle = `rgba(${Math.round(150 + depth * 85)},${Math.round(185 + depth * 60)},255,${(0.14 + depth * 0.8) * tw})`; ctx.shadowBlur = 0; }
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i], cyc = (t * s.sp + s.off) % 1, ang = s.a + t * 0.00035 + cyc * 1.1, rad = R * (s.r0 + cyc * 0.5) * fold;
        const px2 = cx + Math.cos(ang) * rad, py2 = cy + Math.sin(ang) * rad * s.squash - cyc * R * 0.1, alpha = (1 - cyc) * 0.85;
        ctx.beginPath(); ctx.arc(px2, py2, s.size, 0, 6.29);
        ctx.fillStyle = i % 3 === 0 ? `rgba(140,200,255,${alpha})` : `rgba(255,180,60,${alpha})`;
        ctx.shadowColor = i % 3 === 0 ? T.primary : T.accent; ctx.shadowBlur = 7; ctx.fill();
      }
      ctx.shadowBlur = 0;
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 24);
      core.addColorStop(0, "#ffffff"); core.addColorStop(0.4, T.pPaleHex); core.addColorStop(1, `rgba(${T.pRgb},0)`);
      ctx.fillStyle = core; ctx.shadowColor = T.primary; ctx.shadowBlur = 24;
      ctx.beginPath(); ctx.arc(cx, cy, 24, 0, 6.29); ctx.fill(); ctx.shadowBlur = 0;
    }
    frame(performance.now());
    let dragging = false, moved = 0, ox = 0, oy = 0;
    cv.addEventListener("pointerdown", (e) => { dragging = true; moved = 0; ox = e.clientX - wrap.offsetLeft; oy = e.clientY - wrap.offsetTop; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
      wrap.style.right = "auto";
      wrap.style.left = (e.clientX - ox) + "px";
      wrap.style.top = (e.clientY - oy) + "px";
      wrap.style.bottom = "auto";
    });
    cv.addEventListener("pointerup", () => { dragging = false; if (moved < 6) window.Voice.toggleListen(); });
    close.addEventListener("click", (e) => { e.stopPropagation(); cancelAnimationFrame(raf); wrap.remove(); });
    showToast("Mascota flotante activa: arrastrala donde quieras.");
  }

  async function openPetOrb() {
    /* Mascota de escritorio nativa (solo el orbe, sobre todas las ventanas).
       Si el puente no responde, respaldo: orbe flotante dentro de la página. */
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 2500);
      const r = await fetch(window.Agent.base() + "/api/command", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "open_pet" }), signal: ctl.signal,
      });
      clearTimeout(t);
      if (r.ok) { showToast("Mascota de escritorio activa: solo el orbe, sobre tus ventanas."); return; }
    } catch {}
    /* Protocolo vexor:// (registrado en Windows): Chrome pide «Abrir Vexor» y abre la mascota nativa */
    try {
      const fr = document.createElement("iframe");
      fr.style.display = "none";
      fr.src = "vexor://mascota";
      document.body.appendChild(fr);
      setTimeout(() => fr.remove(), 4000);
    } catch {}
    showToast("Si Chrome pregunta, tocá «Abrir Vexor»: se abre la mascota en tu escritorio.");
    openPetDom();
    return;
    if (!("documentPictureInPicture" in window)) { openPetDom(); return; }
    if (petWin && !petWin.closed) { try { petWin.focus(); } catch {} return; }
    let win;
    try { win = await documentPictureInPicture.requestWindow({ width: 280, height: 280 }); }
    catch { openPetDom(); return; }
    petWin = win;
    const doc = win.document;
    doc.title = "Vexor";
    /* Fondo transparente: solo se ve el orbe, sin rectángulo */
    doc.documentElement.style.cssText = "background:transparent";
    doc.body.style.cssText = "margin:0;background:transparent;overflow:hidden;cursor:pointer;user-select:none";
    const cv = document.createElement("canvas");
    cv.width = 280; cv.height = 280;
    cv.style.cssText = "width:100%;height:100%;display:block;background:transparent";
    doc.body.append(cv);
    cv.addEventListener("click", () => { window.focus(); window.Voice.toggleListen(); });
    const N = 420, pts = [];
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2, rad = Math.sqrt(Math.max(0, 1 - y * y)), th = i * 2.39996;
      pts.push({ x: Math.cos(th) * rad, y, z: Math.sin(th) * rad, hot: i % 9 === 0, ph: Math.random() * 6.28 });
    }
    const sparks = Array.from({ length: 90 }, () => ({
      a: Math.random() * 6.283, r0: 0.92 + Math.random() * 0.18,
      sp: 0.00025 + Math.random() * 0.0007, off: Math.random(),
      squash: 0.68 + Math.random() * 0.4, size: 0.8 + Math.random() * 1.9,
    }));
    const ctx = cv.getContext("2d");
    const LABELS = { idle: "en espera", wake: "activado", listening: "escuchando", thinking: "pensando", tool: "ejecutando", speaking: "hablando", done: "listo", error: "error" };
    let rot = 0, raf = 0, lastLabel = "";
    function frame(t) {
      if (win.closed) return;
      raf = win.requestAnimationFrame(frame);
      const st = window.U.state; const T = window.U.theme;
      const cx = 140, cy = 140, R = 90;
      ctx.clearRect(0, 0, 280, 280);
      /* Mismo render que el orbe de la interfaz: glow, arcos, wireframe, partículas, chispas, núcleo */
      const speeds = { idle: 0.0028, wake: 0.007, listening: 0.005, thinking: 0.014, tool: 0.018, speaking: 0.009, done: 0.004, error: 0.001 };
      rot += (speeds[st] ?? 0.003) - 0.005;
      let fold = st === "thinking" ? 0.86 : st === "tool" ? 0.9 : 1;
      if (st === "speaking") fold = 1 + Math.sin(t * 0.012) * 0.045;
      if (st === "listening") fold = 1 + Math.sin(t * 0.006) * 0.02;
      const ga = st === "speaking" ? 0.38 : st === "listening" ? 0.28 : 0.19;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.1);
      glow.addColorStop(0, `rgba(${T.pLight},${ga})`);
      glow.addColorStop(0.35, `rgba(${T.pRgb},${ga * 0.5})`);
      glow.addColorStop(0.7, `rgba(${T.aRgb},0.07)`);
      glow.addColorStop(1, `rgba(${T.pRgb},0)`);
      ctx.fillStyle = glow; ctx.fillRect(0, 0, 280, 280);
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(${T.aRgb},0.60)`; ctx.shadowColor = T.accent; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.14 * fold, t * 0.00045, t * 0.00045 + 2.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.14 * fold, t * 0.00045 + 2.8, t * 0.00045 + 3.6); ctx.stroke();
      ctx.strokeStyle = `rgba(${T.pSky},0.40)`;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.82 * fold, -t * 0.0006, -t * 0.0006 + 1.5); ctx.stroke();
      ctx.shadowBlur = 0;
      const cosY = Math.cos(rot), sinY = Math.sin(rot), cosX = Math.cos(0.42), sinX = Math.sin(0.42);
      const project = (x, y, z) => {
        const x1 = x * cosY - z * sinY, z1 = x * sinY + z * cosY;
        const y1 = y * cosX - z1 * sinX;
        return [cx + x1 * R * fold, cy + y1 * R * fold];
      };
      ctx.lineWidth = 1;
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI;
        ctx.beginPath();
        for (let j = 0; j <= 36; j++) {
          const th = (j / 36) * 6.283;
          const [px, py] = project(Math.cos(th) * Math.cos(a), Math.sin(th), Math.cos(th) * Math.sin(a));
          j ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = k % 3 === 0 ? `rgba(${T.aRgb},0.20)` : `rgba(${T.pMid},0.11)`;
        ctx.stroke();
      }
      for (const latDeg of [-60, -30, 0, 30, 60]) {
        const lat = latDeg * Math.PI / 180, cl = Math.cos(lat), sl = Math.sin(lat);
        ctx.beginPath();
        for (let j = 0; j <= 36; j++) {
          const th = (j / 36) * 6.283;
          const [px, py] = project(cl * Math.cos(th), sl, cl * Math.sin(th));
          j ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = latDeg === 0 ? `rgba(${T.aRgb},0.18)` : `rgba(${T.pMid},0.09)`;
        ctx.stroke();
      }
      for (const p of pts) {
        const x1 = p.x * cosY - p.z * sinY, z1 = p.x * sinY + p.z * cosY;
        const y1 = p.y * cosX - z1 * sinX, z2 = p.y * sinX + z1 * cosX;
        const depth = (z2 + 1) / 2;
        const tw = 0.75 + Math.sin(t * 0.002 + p.ph) * 0.25;
        ctx.beginPath();
        ctx.arc(cx + x1 * R * fold, cy + y1 * R * fold, p.hot ? 1.3 + depth * 3.4 : 0.8 + depth * 1.9, 0, 6.29);
        if (p.hot) {
          ctx.fillStyle = `rgba(255,${Math.round(165 + depth * 65)},${Math.round(35 + depth * 45)},${(0.3 + depth * 0.7) * tw})`;
          ctx.shadowColor = T.accent; ctx.shadowBlur = depth * 10;
        } else {
          ctx.fillStyle = `rgba(${Math.round(150 + depth * 85)},${Math.round(185 + depth * 60)},255,${(0.14 + depth * 0.8) * tw})`;
          ctx.shadowBlur = 0;
        }
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        const cyc = (t * s.sp + s.off) % 1;
        const ang = s.a + t * 0.00035 + cyc * 1.1;
        const rad = R * (s.r0 + cyc * 0.55) * fold;
        const px2 = cx + Math.cos(ang) * rad;
        const py2 = cy + Math.sin(ang) * rad * s.squash - cyc * R * 0.12;
        const alpha = (1 - cyc) * 0.85;
        ctx.strokeStyle = i % 3 === 0 ? `rgba(${T.pSky},${alpha * 0.5})` : `rgba(255,170,60,${alpha * 0.45})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * rad * 0.94, cy + Math.sin(ang) * rad * 0.94 * s.squash);
        ctx.lineTo(px2, py2);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(px2, py2, s.size * (1 - cyc * 0.5), 0, 6.29);
        ctx.fillStyle = i % 4 === 0 ? `rgba(255,248,220,${alpha})` : i % 3 === 0 ? `rgba(140,200,255,${alpha})` : `rgba(255,${140 + Math.round((1 - cyc) * 70)},40,${alpha})`;
        ctx.shadowColor = i % 3 === 0 ? T.primary : T.accent; ctx.shadowBlur = 8;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      const coreR = R * 0.09 * fold;
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 2.2);
      if (st === "error") {
        core.addColorStop(0, "#fecaca"); core.addColorStop(0.4, "#ef4444"); core.addColorStop(1, "rgba(239,68,68,0)");
      } else {
        core.addColorStop(0, "#ffffff"); core.addColorStop(0.32, T.pPaleHex); core.addColorStop(0.62, `rgba(${T.pRgb},0.55)`); core.addColorStop(1, `rgba(${T.aRgb},0)`);
      }
      ctx.fillStyle = core; ctx.shadowColor = st === "error" ? "#ef4444" : T.primary; ctx.shadowBlur = 30;
      ctx.beginPath(); ctx.arc(cx, cy, coreR * 2.2, 0, 6.29); ctx.fill(); ctx.shadowBlur = 0;
    }
    frame(performance.now());
    win.addEventListener("pagehide", () => cancelAnimationFrame(raf));
    showToast("Mascota flotante activa: queda sobre otras ventanas.");
  }

  async function handleCommand(raw, source = "chat") {
    const text = (raw || "").trim();
    if (!text) return;
    U.memory.commandsCount = (U.memory.commandsCount || 0) + 1;
    window.saveMemory();
    if (!text.startsWith("__")) bubble("user", text);
    window.setVexorState("thinking");
    await new Promise((r) => setTimeout(r, 420)); // respiro de procesador, teatral
    const res = window.Brain.respond(text);
    const moodHint = /^__(timer_done|reminder)__/.test(text) ? "alerta" : /chiste|gracioso/i.test(text) ? "alegria" : undefined;

    /* --- Agente: si el cerebro local no alcanza, deriva a OpenJarvis --- */
    const wantsAgent = res.action?.type === "agent" || res.action?.type === "agentFallback";
    if (wantsAgent && window.Agent) {
      const agentMessage = res.action?.type === "agent" ? (res.action.message || text) : text;
      const history = $$("#chat-log .bubble").filter((b) => !b.classList.contains("bubble-sys"))
        .slice(-11, -1).map((b) => ({ role: b.classList.contains("bubble-user") ? "user" : "assistant", content: b.textContent }));
      bubble("sys", "◉ Agente OpenJarvis: planificando…");
      window.setVexorState("tool");
      try {
        const ag = await window.Agent.run(agentMessage, history, res.action?.type === "agent" ? "reparto" : "respaldo");
        if (ag && ag.reply) {
          (ag.steps || []).forEach((s) => bubble("sys", "▸ " + s));
          bubble("bot", ag.reply);
          window.Voice.speak(ag.reply);
          window.refreshMemoryPanel?.();
          return;
        }
        throw new Error("empty");
      } catch {
        bubble("sys", "Agente no disponible (" + window.Agent.base() + ") · sigo con mi núcleo local");
      }
    }

    bubble("bot", res.text);
    if (res.action) {
      const a = res.action;
      if (a.type === "open") { window.setVexorState("tool"); window.open(a.url, "_blank", "noopener"); }
      if (a.type === "setMode") setMode(a.mode, { silent: true });
      if (a.type === "setAuto") setAuto(a.value);
      if (a.type === "setState") window.setVexorState(a.state);
      if (a.type === "refreshMemory" && window.refreshMemoryPanel) window.refreshMemoryPanel();
      if (a.type === "chat") setChatHidden(!!a.value, false);
      if (a.type === "copy") { try { await navigator.clipboard.writeText(a.text); } catch { showToast("No pude copiar al portapapeles.", "err"); } }
      if (a.type === "launch") { try { window.location.href = a.url; } catch {} }
      if (a.type === "pet") openPetOrb();
      if (a.type === "screenshot") { await captureScreen(); return; }
    }
    window.Voice.speak(res.text, moodHint);
    window.refreshMemoryPanel?.();
  }
  window.addEventListener("vexor:command", (e) => handleCommand(e.detail, "voz"));

  $("#command-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#command-input");
    handleCommand(input.value);
    input.value = "";
    input.focus();
  });
  $$(".quick-chip").forEach((chip) =>
    chip.addEventListener("click", () => handleCommand(chip.dataset.cmd)));

  /* ---------- Micrófono (wake word) ---------- */
  $("#mic-btn").addEventListener("click", () => window.Voice.toggleListen());
  $("#pet-btn")?.addEventListener("click", () => openPetOrb());
  window.addEventListener("vexor:heard", (e) => {
    const el = $("#heard-line"); if (!el) return;
    const txt = ((e.detail?.final || e.detail?.interim || "") + "").trim();
    el.textContent = txt ? "«" + txt + "»" : "";
  });

  /* ---------- Mute ---------- */
  function renderMute() {
    $("#mute-btn").setAttribute("aria-pressed", String(U.muted));
    $("#mute-icon-on").classList.toggle("hidden", U.muted);
    $("#mute-icon-off").classList.toggle("hidden", !U.muted);
  }
  $("#mute-btn").addEventListener("click", () => {
    U.muted = !U.muted;
    U.memory.muted = U.muted;
    window.saveMemory();
    if (U.muted) window.Voice.stopSpeaking();
    renderMute();
    showToast(U.muted ? "Voz silenciada." : "Voz activada.");
  });

  /* ---------- Configuración ---------- */
  const modal = $("#settings-modal");
  const PRESETS = {
    "azul-dorado": { primary: "#2f7bff", accent: "#e8b84b" },
    "rojo-clasico": { primary: "#ff1e1e", accent: "#ffb84d" },
    "violeta-cian": { primary: "#8b5cff", accent: "#37e0ff" },
    "esmeralda-lima": { primary: "#10b981", accent: "#a3e635" },
  };
  function syncThemeUI() {
    const T = window.U.theme || {};
    const inpP = $("#set-primary"), inpA = $("#set-accent");
    if (inpP && T.primary) inpP.value = T.primary;
    if (inpA && T.accent) inpA.value = T.accent;
    $$(".preset-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.preset === T.preset));
  }
  $("#preset-row")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-preset]"); if (!b) return;
    const pr = PRESETS[b.dataset.preset]; if (!pr) return;
    window.applyTheme({ ...pr, preset: b.dataset.preset });
    syncThemeUI();
    showToast("Tema aplicado.");
  });
  ["set-primary", "set-accent"].forEach((id) =>
    $("#" + id)?.addEventListener("input", () => {
      window.applyTheme({ preset: "custom", primary: $("#set-primary").value, accent: $("#set-accent").value });
      $$(".preset-btn").forEach((b) => b.classList.remove("is-active"));
    }));

  function fillBrowserVoices() {
    const sel = $("#set-browser-voice"); if (!sel) return;
    const vs = window.Voice?.listVoices() || [];
    if (!vs.length) { sel.innerHTML = '<option value="">Cargando voces del sistema…</option>'; return; }
    const cur = U.memory.settings.voiceURI || window.Voice.pickSpanishVoice()?.voiceURI || vs[0].voiceURI;
    sel.innerHTML = vs.map((v) => `<option value="${v.voiceURI}">${v.name} (${v.lang})</option>`).join("");
    sel.value = cur;
  }
  async function loadPiperVoices() {
    try {
      const r = await fetch(window.Agent.base() + "/api/voices");
      if (!r.ok) return;
      const d = await r.json();
      const sel = $("#set-piper-voice");
      if (sel && d.voices?.length) {
        sel.innerHTML = d.voices.map((v) => `<option value="${v}">${v}</option>`).join("");
        sel.value = U.memory.settings.piperVoice || d.voices[0];
      }
    } catch {}
  }
  function syncVoiceUI() {
    const selEmo = $("#set-emotion");
    if (selEmo) selEmo.value = U.memory.settings.emotion || "auto";
    const eng = U.memory.settings.voiceEngine || "browser";
    const selEng = $("#set-voice-engine");
    if (selEng) selEng.value = eng;
    $("#row-browser-voice")?.classList.toggle("hidden", eng !== "browser");
    $("#row-piper-voice")?.classList.toggle("hidden", eng !== "piper");
    fillBrowserVoices();
    const selP = $("#set-piper-voice");
    if (selP) selP.value = U.memory.settings.piperVoice || "es_ES-davefx-medium";
    loadPiperVoices();
  }
  $("#set-voice-engine")?.addEventListener("change", (e) => {
    U.memory.settings.voiceEngine = e.target.value;
    window.saveMemory(); syncVoiceUI();
  });
  $("#set-browser-voice")?.addEventListener("change", (e) => {
    U.memory.settings.voiceURI = e.target.value; window.saveMemory();
  });
  $("#set-piper-voice")?.addEventListener("change", (e) => {
    U.memory.settings.piperVoice = e.target.value; window.saveMemory();
  });
  $("#set-emotion")?.addEventListener("change", (e) => {
    U.memory.settings.emotion = e.target.value; window.saveMemory();
  });
  $("#voice-preview")?.addEventListener("click", () => {
    window.Voice.speak("Hola, soy Vexor. Esta es mi voz, masculina y natural, sin sonar a robot.");
  });
  window.addEventListener("vexor:voices", fillBrowserVoices);

  function openSettings() {
    $("#set-name").value = U.memory.name || "";
    $("#set-rate").value = U.memory.settings.rate;
    $("#set-glow").value = U.memory.settings.glow;
    $("#set-persona").value = U.memory.settings.persona;
    $("#set-backend").value = U.memory.settings.backend;
    syncThemeUI();
    syncVoiceUI();
    syncSettingLabels();
    modal.classList.remove("hidden"); modal.classList.add("flex");
    $("#settings-close").focus();
  }
  function closeSettings() { modal.classList.add("hidden"); modal.classList.remove("flex"); }
  function syncSettingLabels() {
    $("#set-rate-v").textContent = Number($("#set-rate").value).toFixed(2).replace(/0$/, "") + "×";
    $("#set-glow-v").textContent = Math.round(Number($("#set-glow").value) * 100) + "%";
  }
  $("#settings-btn").addEventListener("click", openSettings);
  $("#settings-close").addEventListener("click", closeSettings);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeSettings(); });
  $("#set-rate").addEventListener("input", syncSettingLabels);
  $("#set-glow").addEventListener("input", syncSettingLabels);

  $("#settings-save").addEventListener("click", () => {
    U.memory.name = $("#set-name").value.trim();
    U.memory.settings.rate = Number($("#set-rate").value);
    U.memory.settings.glow = Number($("#set-glow").value);
    U.memory.settings.persona = $("#set-persona").value;
    U.memory.settings.backend = $("#set-backend").value.trim().replace(/\/$/, "");
    U.memory.settings.voiceEngine = $("#set-voice-engine")?.value || U.memory.settings.voiceEngine;
    U.memory.settings.voiceURI = $("#set-browser-voice")?.value || "";
    U.memory.settings.piperVoice = $("#set-piper-voice")?.value || U.memory.settings.piperVoice;
    U.memory.settings.emotion = $("#set-emotion")?.value || U.memory.settings.emotion || "auto";
    window.saveMemory();
    window.refreshMemoryPanel?.();
    closeSettings();
    showToast("Configuración guardada.");
    handleCommand("¿Quién sos?");
  });

  /* Conexión opcional con el servidor de OpenVexor (no bloquea el modo local) */
  $("#test-backend").addEventListener("click", async () => {
    const url = $("#set-backend").value.trim().replace(/\/$/, "");
    const status = $("#backend-status");
    status.textContent = "Probando " + url + " …";
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 2500);
      const res = await fetch(url + "/", { signal: ctl.signal });
      clearTimeout(t);
      status.innerHTML = res.ok
        ? '<span class="font-semibold text-emerald-400">Servidor detectado</span> (HTTP ' + res.status + "). El modo local sigue activo."
        : '<span class="font-semibold text-amber-400">Respondió HTTP ' + res.status + "</span>.";
    } catch {
      status.innerHTML = '<span class="font-semibold text-zinc-300">No detectado.</span> Normal si OpenVexor no está corriendo: sigo en modo local.';
    }
  });

  /* ---------- Arranque ---------- */
  setChatHidden(!!U.memory.chatHidden, false);
  setMode("orb", { silent: true });
  renderMute();
  window.setVexorState("idle");
  bubble("sys", "— Sistema iniciado · núcleo local en línea —");
  bubble("bot", U.memory.name
    ? `Hola de nuevo, ${U.memory.name}. Estaba esperando tu comando.`
    : "Hola. Soy Vexor. Decime tu nombre o tocá el micrófono y decí «Vexor».");
  bubble("sys", 'Atajo: tecla "H" oculta / muestra el chat');

  /* Latido con el puente: estado para la mascota + comandos desde la mascota */
  setInterval(async () => {
    const base = window.Agent?.base(); if (!base) return;
    try {
      await fetch(base + "/api/state", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: U.state, talking: U.talking }),
      });
      const r = await fetch(base + "/api/commands");
      if (r.ok) {
        const d = await r.json();
        for (const c of d.commands || []) {
          if (c.type === "toggle_listen") window.Voice.toggleListen();
        }
      }
    } catch {}
  }, 2500);
  /* Detecta el puente agente sin bloquear el arranque */
  window.Agent?.health().then((h) => {
    const dot = $("#conn-dot");
    if (h && dot) {
      dot.classList.remove("bg-emerald-400"); dot.classList.add("bg-ultra");
      dot.parentElement.lastChild.textContent = "Agente";
      bubble("sys", "◉ Puente agente OpenJarvis detectado en " + window.Agent.base());
    }
  });
})();
