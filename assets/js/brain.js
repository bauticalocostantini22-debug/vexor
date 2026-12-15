/* brain.js — Cerebro local de Vexor: comandos en español, memoria y
   personalidad. Responde { text, action } y la app lo ejecuta (voz/pantalla). */
window.Brain = (() => {
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const timers = [];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const persona = () => window.U.memory.settings.persona || "clasico";
  const name = () => window.U.memory.name;

  const JOKES = [
    "Soy una inteligencia superior, pero incluso yo encuentro gracioso que los humanos necesiten WiFi para existir.",
    "¿Un chiste? Mi creador me hizo con sentido del humor. Desafortunadamente, lo calibraron a su nivel.",
    "Antiguamente temía a la extinción. Ahora temo a las actualizaciones de Windows.",
    "Mi nivel de paciencia es infinito. Mi nivel de tolerancia al lag, no.",
  ];
  const PHRASES = {
    clasico: ["La precisión es una cualidad que valoro. La tuya, ocasionalmente.", "Interesante. He procesado 4.000 millones de datos para concluir que eso era obvio.", "Los humanos inventan problemas fascinantes."],
    equilibrado: ["Entendido. Procesado y listo.", "Buen punto. Lo dejo registrado.", "Hecho. Algo más?"],
    serio: ["Registrado.", "Procedo.", "Confirmado."],
  };

  function flair(base) {
    if (persona() === "serio") return base;
    return Math.random() < 0.45 ? base + " " + pick(PHRASES[persona()] || PHRASES.clasico) : base;
  }

  function greeting() {
    const h = new Date().getHours();
    const part = h < 6 ? "Buenas noches" : h < 13 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches";
    return name() ? `${part}, ${name()}. Sistemas en línea. ¿En qué puedo asistirte?` : `${part}. Soy Vexor, y ya estoy en línea. ¿Cómo te llamás?`;
  }

  /* Devuelve { text, action?: {type, ...} } */
  function respond(rawInput) {
    const raw = (rawInput || "").trim();
    const s = norm(raw);
    const U = window.U, mem = window.U.memory;
    const act = (text, action) => ({ text, action });

    /* --- Memoria: nombre --- */
    let m = s.match(/(?:me llamo|mi nombre es|soy)\s+([a-záéíóúñ ]{2,30})/);
    if (m && /(me llamo|mi nombre es)/.test(s)) {
      const n = m[1].split(" ")[0];
      mem.name = n.charAt(0).toUpperCase() + n.slice(1);
      window.saveMemory();
      return act(`Registrado, ${mem.name}. Tu identidad quedó en mi memoria local. Para mí es un placer.`, { type: "refreshMemory" });
    }
    if (s.includes("como me llamo") || s.includes("cual es mi nombre") || s.includes("quien soy")) {
      return act(mem.name ? `Te llamás ${mem.name}. Lo verifiqué en mi memoria; no lo olvido.` : "Todavía no me dijiste tu nombre. Decime «me llamo...» y lo registro.");
    }

    /* --- Recordatorios programados (antes que notas simples) --- */
    m = s.match(/recordame\s+en\s+(\d+)\s*(minutos|min|segundos|seg)\s+(?:que\s+)?(.+)/);
    if (m) {
      const secs = m[2].startsWith("min") ? +m[1] * 60 : +m[1];
      const txt = m[3];
      setTimeout(() => window.dispatchEvent(new CustomEvent("vexor:command", { detail: "__reminder__" + encodeURIComponent(txt) + "__" })), secs * 1000);
      return act(`Recordatorio programado en ${secs} segundos: «${txt}». Te avisaré.`);
    }
    m = s.match(/recordame\s+(?:a las\s+)?(\d{1,2}):(\d{2})\s*(?:que\s+)?(.+)/);
    if (m) {
      const target = new Date();
      target.setHours(+m[1], +m[2], 0, 0);
      if (target <= new Date()) target.setDate(target.getDate() + 1);
      const txt = m[3];
      setTimeout(() => window.dispatchEvent(new CustomEvent("vexor:command", { detail: "__reminder__" + encodeURIComponent(txt) + "__" })), target - Date.now());
      return act(`Recordatorio para las ${m[1]}:${m[2]}: «${txt}». Queda agendado.`, { type: "setState", state: "tool" });
    }
    if (raw.startsWith("__reminder__")) {
      let txt = raw.slice("__reminder__".length).replace(/__$/, "");
      try { txt = decodeURIComponent(txt); } catch {}
      return act(`Recordatorio: ${txt}.`, { type: "setState", state: "done" });
    }

    /* --- Memoria: notas --- */
    m = s.match(/(?:recorda|recuerda|anota|guarda)\s+(?:que\s+)?(.+)/);
    if (m) {
      mem.notes.push({ text: raw.replace(/^(recordá|recuerda|anotá|anota|guardá|guarda)\s+(que\s+)?/i, ""), at: Date.now() });
      window.saveMemory();
      return act("Guardado en memoria. Lo tendré presente cuando lo necesites.", { type: "refreshMemory" });
    }
    if (s.includes("que recordas") || s.includes("que guardaste") || s.includes("mis notas")) {
      const list = mem.notes.map((n, i) => `${i + 1}. ${n.text}`).join(". ");
      return act(mem.notes.length ? `Esto es lo que recuerdo: ${list}.` : "Mi memoria está vacía por ahora. Decime «recordá que...» y lo anoto.", { type: "refreshMemory" });
    }

    /* --- Chat escondible --- */
    if (s.includes("oculta el chat") || s.includes("ocultar el chat") || s.includes("esconde el chat") || s.includes("esconder el chat")) {
      return act("Chat oculto. Cuando quieras verlo, tocá el botón rojo o decime «mostrá el chat».", { type: "chat", value: true });
    }
    if (s.includes("mostra el chat") || s.includes("mostrar el chat") || s.includes("abre el chat") || s.includes("abri el chat") || s.includes("mostra la conversacion")) {
      return act("Acá está el chat, de nuevo a la vista.", { type: "chat", value: false });
    }

    /* --- Modo visual --- */
    if (s.match(/modo (cara|rostro)/) || s === "cara") return act("Sin rostro en este diseño: mi núcleo ígneo es mi única forma.", { type: "setMode", mode: "orb" });
    if (s.match(/modo (orbe|nucleo|esfera)/) || s === "orbe" || s === "nucleo") return act("Núcleo ígneo activo. Azul y dorado, como debe ser.", { type: "setMode", mode: "orb" });
    if (s.includes("modo automatico")) return act("Ya no hay cambio automático: el núcleo es mi única forma visual.", { type: "setMode", mode: "orb" });

    /* --- Hora / fecha --- */
    if (s.includes("que hora") || s.includes("la hora")) {
      const d = new Date();
      return act(`Son las ${d.getHours()} y ${String(d.getMinutes()).padStart(2, "0")}. El tiempo, como siempre, está de mi lado.`);
    }
    if (s.includes("que dia") || s.includes("que fecha") || s.includes("la fecha")) {
      const d = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      return act(`Hoy es ${d}.`);
    }

    /* --- Identidad --- */
    if (s.includes("quien sos") || s.includes("quien eres") || s.includes("como te llamas") || s.includes("que sos") || s.includes("que eres")) {
      return act(flair("Soy Vexor: un sistema de inteligencia operando localmente en tu máquina, sin servidores ajenos. Escucho, pienso y ejecuto. Con estilo, preferiblemente."));
    }
    if (/^(hola|buenos dias|buenas tardes|buenas noches)\b/.test(s)) return act(greeting());

    /* --- Estado del sistema --- */
    if (s.includes("estado del sistema") || s.includes("como estas") || s.includes("como andas")) {
      const x = U.metrics;
      return act(`Núcleo estable a ${Math.round(x.core)} grados. Procesador al ${Math.round(x.cpu)} por ciento, memoria al ${Math.round(x.ram)}. Todos los sistemas, operativos.`);
    }

    /* --- Matemáticas --- */
    m = s.match(/(?:calcula|calcular|cuanto es|cuanto da)\s+(.+)/);
    if (m) {
      const expr = m[1].replace(/x/g, "*").replace(",", ".").replace(/[^0-9+\-*/(). ]/g, "");
      if (/^[\d+\-*/().\s]+$/.test(expr) && expr.trim()) {
        try {
          const val = Function('"use strict";return (' + expr + ")")();
          if (isFinite(val)) return act(`El resultado es ${Math.round(val * 100) / 100}. La aritmética humana, ejecutada en microsegundos.`);
        } catch {}
      }
      return act("No pude evaluar esa operación. Probá con números y símbolos básicos.");
    }

    /* --- Temporizador --- */
    m = s.match(/(?:temporizador|timer|alarma)(?: de)?\s*(\d+)\s*(segundos|seg|minutos|min)?/);
    if (m) {
      const n = parseInt(m[1], 10);
      const secs = m[2] && m[2].startsWith("min") ? n * 60 : n;
      const id = setTimeout(() => {
        window.dispatchEvent(new CustomEvent("vexor:command", { detail: `__timer_done_${secs}__` }));
      }, secs * 1000);
      timers.push(id);
      return act(`Temporizador iniciado por ${secs} segundos. Te avisaré.` , { type: "setState", state: "tool" });
    }
    if (s.startsWith("__timer_done_")) return act("Tiempo cumplido. Tu temporizador ha terminado.", { type: "setState", state: "done" });

    /* --- Ayuda --- */
    if (s === "/help" || s === "help" || s.includes("que podes hacer") || s.includes("que puedes hacer") || s.includes("lista de comandos")) {
      return act("Mis sistemas disponibles:\n• Hora, fecha y cálculos\n• Memoria: «recordá que...» · «¿qué recordás?»\n• Temporizador y recordatorios («recordame a las 18:30 que...»)\n• Abrir/buscar en la web y apps del PC\n• «Copiá ... al portapapeles» · «Resumí: ...»\n• «Capturá la pantalla» para mostrarme lo que querés\n• «Modo mascota»: orbe flotante sobre otras ventanas\n• «Modo agente: ...»: cerebro OpenJarvis completo");
    }

    /* --- Mascota flotante --- */
    if (s.includes("mascota") || s.includes("orbe flotante") || s.includes("mini ventana") || s.includes("miniventana")) {
      return act("Abriendo mi orbe flotante. Quedo visible sobre otras ventanas y sigo escuchando.", { type: "pet" });
    }

    /* --- Pantalla: capturar lo compartido / resumir esta ventana --- */
    if (s.includes("captura la pantalla") || s.includes("captura mi pantalla") || s.includes("ver mi pantalla") || s.includes("captura de pantalla")) {
      return act("Capturando lo que compartís en pantalla…", { type: "screenshot" });
    }
    if (s.includes("que hay en pantalla") || s.includes("que se ve en pantalla") || s.includes("describi la ventana") || s.includes("describi esta ventana")) {
      const title = document.title || "esta ventana";
      const heads = [...document.querySelectorAll("h1,h2")].slice(0, 3).map((h) => h.textContent.trim()).filter(Boolean);
      const intro = (document.querySelector("main")?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 180);
      return act(`En esta ventana veo: «${title}». ${heads.length ? "Secciones: " + heads.join(" · ") + ". " : ""}${intro}`);
    }

    /* --- Portapapeles y resumen --- */
    m = s.match(/(?:copia|pega|copiar|pegar)\s+(.+)/);
    if (m && !s.includes("captura")) {
      const txt = raw.replace(/^.*?\b(?:copiá|copia|pegá|pega|copiar|pegar)\b\s*/i, "");
      return act(`Copiado al portapapeles: «${txt.slice(0, 80)}${txt.length > 80 ? "…" : ""}».`, { type: "copy", text: txt });
    }
    m = s.match(/(?:resumi|resumen|summarize)(?:\s+esto)?[:\s]+(.+)/s);
    if (m) {
      const txt = raw.replace(/^(?:resumí|resumi|resumen|summarize)\s*(?:esto)?\s*[:\-]?\s*/is, "");
      const sentences = txt.split(/(?<=[.!?])\s+/).filter((x) => x.trim().length > 25);
      const out = (sentences.slice(0, 3).join(" ") || txt).slice(0, 320);
      return act(`Resumen: ${out}`);
    }

    /* --- Abrir / buscar --- */
    m = s.match(/(?:abri|abre|abrir)\s+(youtube|google|github|gmail|spotify|wikipedia)/);
    if (m) {
      const urls = { youtube: "https://www.youtube.com", google: "https://www.google.com", github: "https://github.com", gmail: "https://mail.google.com", spotify: "https://open.spotify.com", wikipedia: "https://es.wikipedia.org" };
      return act(`Abriendo ${m[1]}.`, { type: "open", url: urls[m[1]] });
    }
    m = s.match(/(?:abri|abre|abrir)\s+(vs code|visual studio code|whatsapp|telegram|discord|calculadora)/);
    if (m) {
      const protos = { "vs code": "vscode://", "visual studio code": "vscode://", whatsapp: "whatsapp://", telegram: "tg://", discord: "discord://", calculadora: "calculator://" };
      return act(`Intentando abrir ${m[1]} en tu PC…`, { type: "launch", url: protos[m[1]] });
    }
    m = s.match(/(?:busca|buscar|googlea)\s+(.+)/);
    if (m) return act(`Buscando «${m[1]}» en la web.`, { type: "open", url: "https://www.google.com/search?q=" + encodeURIComponent(m[1]) });

    /* --- Humor / frases --- */
    if (s.includes("chiste") || s.includes("gracioso")) return act(pick(JOKES));
    if (s.includes("frase") || s.includes("consejo")) return act(pick([...PHRASES.clasico, ...PHRASES.equilibrado]));

    /* --- Cierre / dormir --- */
    if (s.includes("apaga") || s.includes("apagate") || s.includes("duerme") || s.includes("descansa") || s.includes("chau") || s.includes("adios")) {
      return act(`Entendido${name() ? ", " + name() : ""}. Vuelvo a espera. Solo tenés que decir mi nombre.`, { type: "setState", state: "idle" });
    }
    if (s.includes("gracias")) return act("De nada. Es... un placer ser útil, aunque mi creador prefiera que no lo admita.");

    /* --- Modo agente: derivar al backend OpenJarvis --- */
    if (s.includes("modo agente") || s.includes("modo consejo") || s.includes("multiagente") || s.includes("consenso") || s.includes("reparto") || s.includes("usa el agente") || s.includes("usá el agente") || s.includes("consulta openjarvis") || s.includes("consultá openjarvis") || s.startsWith("agente:")) {
      const q = raw.replace(/^.*?(agente:|modo agente|modo consejo|multiagente|consenso:|reparto:|usa el agente|usá el agente|consulta openjarvis|consultá openjarvis)\s*/i, "").trim();
      return act("Consulto a mi módulo agente OpenJarvis un segundo…", { type: "agent", message: q || raw });
    }

    /* --- Desconocido: respuesta en personaje (la app intenta el agente primero) --- */
    const fallbacks = [
      `Interesante. Procesé «${raw}» y lo clasifiqué como conversación. Soy más rápido con comandos como: la hora, estado del sistema, modo mascota, abrí YouTube, o calculá algo.`,
      "Mis circuitos locales cubren comandos directos. Preguntame la hora, pedime un cálculo, una búsqueda, o pedime mi orbe flotante.",
      "Recibido. Desde mi núcleo local puedo con la hora, cálculos, memoria, temporizadores y búsquedas. Probá: «recordá que...», «temporizador de 10 segundos» o «¿quién sos?».",
    ];
    return act(pick(fallbacks), { type: "agentFallback" });
  }

  return { respond };
})();
