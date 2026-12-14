/* orb.js — Orbe neural: esfera de partículas 3D proyectada en Canvas.
   Reacciona al estado global: gira rápido al pensar, pulsa al hablar. */
(function () {
  const canvas = $("#orb-canvas"); if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, dpr = Math.min(2, window.devicePixelRatio || 1);

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  /* Distribución Fibonacci sobre la esfera */
  const N = 520, pts = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    const theta = i * 2.39996;
    pts.push({ x: Math.cos(theta) * rad, y, z: Math.sin(theta) * rad, red: i % 9 === 0, ph: Math.random() * Math.PI * 2 });
  }
  /* Chispas ígneas que se desprenden del núcleo */
  const sparks = Array.from({ length: 120 }, () => ({
    a: Math.random() * Math.PI * 2,
    r0: 0.92 + Math.random() * 0.18,
    sp: 0.00025 + Math.random() * 0.0007,
    off: Math.random(),
    squash: 0.68 + Math.random() * 0.4,
    size: 0.8 + Math.random() * 1.9,
  }));
  let rotY = 0, mx = 0, my = 0;
  window.addEventListener("pointermove", (e) => {
    mx = (e.clientX / innerWidth - 0.5) * 2;
    my = (e.clientY / innerHeight - 0.5) * 2;
  });

  const SPEEDS = { idle: 0.0028, wake: 0.007, listening: 0.005, thinking: 0.014, tool: 0.018, speaking: 0.009, done: 0.004, error: 0.001 };

  function frame(t) {
    requestAnimationFrame(frame);
    if (!canvas.classList.contains("is-active")) return;
    const U = window.U, st = U.state; const T = window.U.theme;
    const cx = W > H * 1.15 ? W * 0.63 : W / 2, cy = H / 2, R = Math.min(W, H) * 0.35;
    ctx.clearRect(0, 0, W, H);

    rotY += SPEEDS[st] ?? 0.003;
    const tilt = 0.42 + my * 0.25;
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const cosX = Math.cos(tilt + mx * 0.1), sinX = Math.sin(tilt + mx * 0.1);

    /* Factor de "plegado": se contrae al pensar, se expande al hablar */
    let fold = st === "thinking" ? 0.86 : st === "tool" ? 0.9 : 1;
    if (st === "speaking") fold = 1 + Math.sin(t * 0.012) * 0.045;
    if (st === "listening") fold = 1 + Math.sin(t * 0.006) * 0.02;

    /* Resplandor central */
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.1);
    const ga = st === "speaking" ? 0.38 : st === "listening" ? 0.28 : 0.19;
    glow.addColorStop(0, `rgba(${T.pLight},${ga})`);
    glow.addColorStop(0.35, `rgba(${T.pRgb},${ga * 0.5})`);
    glow.addColorStop(0.7, `rgba(${T.aRgb},0.07)`);
    glow.addColorStop(1, `rgba(${T.pRgb},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(cx - R * 2.1, cy - R * 2.1, R * 4.2, R * 4.2);

    /* Anillos orbitales cuando piensa, ejecuta o habla */
    if (st === "thinking" || st === "tool" || st === "speaking") {
      for (let k = 0; k < 2; k++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((t * 0.0006 * (k ? -1 : 1)) + k * 0.9);
        ctx.scale(1, 0.34 + k * 0.08);
        ctx.beginPath();
        ctx.arc(0, 0, R * (1.25 + k * 0.22), 0, Math.PI * 2);
        ctx.strokeStyle = k ? `rgba(${T.aRgb},0.45)` : `rgba(${T.pSky},0.60)`;
        ctx.lineWidth = 1.4;
        ctx.shadowColor = T.primary; ctx.shadowBlur = k ? 4 : 12;
        ctx.stroke();
        ctx.restore();
      }
      ctx.shadowBlur = 0;
    }

    /* Arcos rotos concéntricos (reactor ígneo) */
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(${T.aRgb},0.60)`;
    ctx.shadowColor = T.accent; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.14 * fold, t * 0.00045, t * 0.00045 + 2.1); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.14 * fold, t * 0.00045 + 2.8, t * 0.00045 + 3.6); ctx.stroke();
    ctx.strokeStyle = `rgba(${T.pSky},0.40)`;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.82 * fold, -t * 0.0006, -t * 0.0006 + 1.5); ctx.stroke();
    ctx.shadowBlur = 0;

    /* Wireframe lat/long de la esfera (estilo HUD OS) */
    const project = (x, y, z) => {
      const x1 = x * cosY - z * sinY, z1 = x * sinY + z * cosY;
      const y1 = y * cosX - z1 * sinX;
      return [cx + x1 * R * fold, cy + y1 * R * fold];
    };
    ctx.lineWidth = 1;
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI;
      ctx.beginPath();
      for (let j = 0; j <= 44; j++) {
        const th = (j / 44) * Math.PI * 2;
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
      for (let j = 0; j <= 44; j++) {
        const th = (j / 44) * Math.PI * 2;
        const [px, py] = project(cl * Math.cos(th), sl, cl * Math.sin(th));
        j ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = latDeg === 0 ? `rgba(${T.aRgb},0.18)` : `rgba(${T.pMid},0.09)`;
      ctx.stroke();
    }

    /* Partículas */
    for (const p of pts) {
      let x = p.x * fold, y = p.y * fold, z = p.z * fold;
      let x1 = x * cosY - z * sinY, z1 = x * sinY + z * cosY;
      let y1 = y * cosX - z1 * sinX, z2 = y * sinX + z1 * cosX;
      const depth = (z2 + 1) / 2;
      const px = cx + x1 * R, py = cy + y1 * R;
      const size = p.red ? 1.3 + depth * 3.6 : 0.8 + depth * 2.0;
      const tw = 0.75 + Math.sin(t * 0.002 + p.ph) * 0.25;
      ctx.beginPath();
      ctx.arc(px, py, size, 0, Math.PI * 2);
      if (p.red) {
        /* Nodos dorados grandes */
        ctx.fillStyle = `rgba(255,${Math.round(165 + depth * 65)},${Math.round(35 + depth * 45)},${(0.3 + depth * 0.7) * tw})`;
        ctx.shadowColor = T.accent; ctx.shadowBlur = depth * 11;
      } else {
        /* Partículas azul-blanco */
        ctx.fillStyle = `rgba(${Math.round(150 + depth * 85)},${Math.round(185 + depth * 60)},255,${(0.14 + depth * 0.8) * tw})`;
        ctx.shadowBlur = 0;
      }
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    /* Chispas que se desprenden y ascienden */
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
      ctx.beginPath();
      ctx.arc(px2, py2, s.size * (1 - cyc * 0.5), 0, Math.PI * 2);
      ctx.fillStyle = i % 4 === 0 ? `rgba(255,248,220,${alpha})` : i % 3 === 0 ? `rgba(140,200,255,${alpha})` : `rgba(255,${140 + Math.round((1 - cyc) * 70)},40,${alpha})`;
      ctx.shadowColor = i % 3 === 0 ? T.primary : T.accent; ctx.shadowBlur = 8;
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    /* Núcleo ígneo blanco-dorado */
    const coreR = R * 0.09 * fold;
    const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 2.2);
    if (st === "error") {
      coreGrad.addColorStop(0, "#fecaca"); coreGrad.addColorStop(0.4, "#ef4444"); coreGrad.addColorStop(1, "rgba(239,68,68,0)");
    } else {
      coreGrad.addColorStop(0, "#ffffff"); coreGrad.addColorStop(0.32, T.pPaleHex); coreGrad.addColorStop(0.62, `rgba(${T.pRgb},0.55)`); coreGrad.addColorStop(1, `rgba(${T.aRgb},0)`);
    }
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 2.2, 0, Math.PI * 2);
    ctx.fillStyle = coreGrad;
    ctx.shadowColor = st === "error" ? "#ef4444" : T.primary; ctx.shadowBlur = 34;
    ctx.fill(); ctx.shadowBlur = 0;
  }
  requestAnimationFrame(frame);
})();
