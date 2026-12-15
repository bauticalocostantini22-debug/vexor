/* core.js — Estado global, memoria persistente y utilidades compartidas */
window.$ = (s, r = document) => r.querySelector(s);
window.$$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- Memoria local (solo en este navegador) ---------- */
const MEM_KEY = "vexor_memory_v1";
const OLD_MEM_KEY = "ultron_memory_v2";
const defaultMemory = {
  name: "",
  notes: [],
  mode: "orb",
  auto: false,
  chatHidden: false,
  muted: false,
  commandsCount: 0,
  settings: { rate: 1, glow: 1, persona: "clasico", backend: "http://127.0.0.1:8767", voiceEngine: "browser", voiceURI: "", piperVoice: "es_ES-davefx-medium", emotion: "auto", theme: { preset: "azul-dorado", primary: "#2f7bff", accent: "#e8b84b" } },
};
let memory;
try {
  memory = { ...defaultMemory, ...(JSON.parse(localStorage.getItem(MEM_KEY) || localStorage.getItem(OLD_MEM_KEY)) || {}) };
  memory.settings = { ...defaultMemory.settings, ...(memory.settings || {}) };
} catch { memory = structuredClone(defaultMemory); }
if (memory.settings.backend === "http://127.0.0.1:8000") memory.settings.backend = "http://127.0.0.1:8767";
const saveMemory = () => { try { localStorage.setItem(MEM_KEY, JSON.stringify(memory)); } catch {} };

/* ---------- Estado vivo del sistema ---------- */
window.U = {
  state: "idle",           // idle | wake | listening | thinking | tool | speaking | done | error
  talking: false,          // true mientras la voz suena (mueve boca/orbe)
  mode: memory.mode || "orb",
  auto: !!memory.auto,
  muted: !!memory.muted,
  listening: false,        // reconocimiento activo
  metrics: { cpu: 18, ram: 42, net: 12, core: 36 },
  startedAt: Date.now(),
  memory,
};
window.saveMemory = saveMemory;

/* ---------- Tema de colores personalizable (CSS vars + JS/canvas) ---------- */
function hexToRgb(hex) {
  const h = (hex || "#2f7bff").replace("#", "");
  return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
}
function mixWhite(hex, f) {
  return hexToRgb(hex).map((c) => Math.round(c + (255 - c) * f));
}
function rgbToHex(rgb) {
  return "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("");
}
window.applyTheme = function (theme = {}) {
  const primary = theme.primary || "#2f7bff";
  const accent = theme.accent || "#e8b84b";
  const p = hexToRgb(primary), a = hexToRgb(accent);
  window.U.theme = {
    preset: theme.preset || "custom", primary, accent,
    pRgb: p.join(","), aRgb: a.join(","),
    pLight: mixWhite(primary, 0.5).join(","), pMid: mixWhite(primary, 0.28).join(","), pSky: mixWhite(primary, 0.62).join(","),
    pPaleHex: rgbToHex(mixWhite(primary, 0.78)),
  };
  const root = document.documentElement.style;
  root.setProperty("--ultra", primary);
  root.setProperty("--ultra-rgb", p.join(" "));
  root.setProperty("--gold", accent);
  root.setProperty("--gold-rgb", a.join(" "));
  memory.settings.theme = { preset: window.U.theme.preset, primary, accent };
  window.saveMemory();
};
window.applyTheme(memory.settings.theme);

/* ---------- Toasts ---------- */
window.showToast = function (msg, type = "ok") {
  const wrap = $("#toast-wrap"); if (!wrap) return;
  const el = document.createElement("div");
  el.className = "animate-pop flex items-center gap-3 rounded-xl border px-4 py-3 shadow-2xl shadow-black/60 backdrop-blur " +
    (type === "ok" ? "border-ultra/40 bg-[#14161d]/95 text-white" : "border-red-500/50 bg-[#14161d]/95 text-white");
  el.innerHTML = '<span class="h-2 w-2 shrink-0 rounded-full ' + (type === "ok" ? "bg-ultra" : "bg-red-500") + '"></span><p class="text-sm font-medium">' + msg + "</p>";
  wrap.appendChild(el);
  setTimeout(() => { el.style.transition = "opacity .3s"; el.style.opacity = "0"; setTimeout(() => el.remove(), 320); }, 3000);
};

/* ---------- Máquina de estados ---------- */
const STATE_LABELS = {
  idle: "En espera", wake: "Activado", listening: "Escuchando", thinking: "Pensando",
  tool: "Ejecutando", speaking: "Hablando", done: "Listo", error: "Error",
};
const STATE_COLORS = {
  idle: "#8498b8", wake: "#e8b84b", listening: "#59c2ff", thinking: "#e8b84b",
  tool: "#e8b84b", speaking: "#2f7bff", done: "#34d399", error: "#ef4444",
};
window.setVexorState = function (state) {
  window.U.state = state;
  const label = STATE_LABELS[state] || state;
  const T = window.U.theme || {};
  const color = state === "speaking" ? T.primary : state === "listening" ? T.pPaleHex : (state === "wake" || state === "thinking" || state === "tool") ? T.accent : (STATE_COLORS[state] || "#9aa0ae");
  const text = $("#status-text"), dot = $("#status-dot"), stage = $("#stage-state");
  if (text) text.textContent = label;
  [dot].forEach((d) => { if (d) { d.style.background = color; d.style.boxShadow = `0 0 10px ${color}`; d.classList.toggle("live-dot", state === "listening" || state === "speaking"); } });
  if (stage) stage.textContent = label;
  /* Modo automático: cara al escuchar/hablar, orbe al pensar/ejecutar */
  if (window.U.auto && window.applyAutoMode) {
    if (state === "listening" || state === "speaking" || state === "wake") window.applyAutoMode("face");
    else if (state === "thinking" || state === "tool") window.applyAutoMode("orb");
  }
};
