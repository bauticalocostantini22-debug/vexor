/* voice.js — Voz de Vexor: síntesis (TTS) en español y
   reconocimiento con palabra clave "Vexor" (Chrome). */
window.Voice = (() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null, wantListen = false, speaking = false;

  const MALE_RE = /pablo|jorge|alvaro|álvaro|manuel|enrique|diego|carlos|raul|raúl|javier|fernando|miguel|alejandro|roberto|hugo|david|pedro|antonio/i;
  const FEMALE_RE = /sabina|helena|mónica|monica|maría|maria|paulina|lupe|valentina|isabella|lucía|lucia|elena|carmen|camila|sofía|sofia|beatriz/i;
  let currentAudio = null, wakeUntil = 0, lastErrToast = 0;

  function listVoices() {
    return "speechSynthesis" in window ? speechSynthesis.getVoices() : [];
  }
  function pickSpanishVoice() {
    const sel = window.U?.memory?.settings?.voiceURI || "";
    const scored = listVoices()
      .filter((v) => /^es([-_]|$)/i.test(v.lang))
      .map((v) => {
        let sc = 0;
        if (v.voiceURI === sel) sc += 1000;
        if (MALE_RE.test(v.name)) sc += 50;
        if (FEMALE_RE.test(v.name)) sc -= 60;
        if (/es-ES/i.test(v.lang)) sc += 15;
        if (/google/i.test(v.name)) sc += 12;
        if (/microsoft/i.test(v.name)) sc += 10;
        return { v, sc };
      })
      .sort((a, b) => b.sc - a.sc);
    return scored[0]?.v || listVoices()[0] || null;
  }
  if ("speechSynthesis" in window) {
    speechSynthesis.onvoiceschanged = () => {
      pickSpanishVoice();
      window.dispatchEvent(new CustomEvent("vexor:voices"));
    };
    pickSpanishVoice();
  }

  /* ---------- Emociones al hablar: sorpresa, confusión, enojo, alegría ---------- */
  const EMOTIONS = {
    neutral: { pitch: 0.95, rate: 1 },
    sorpresa: { pitch: 1.28, rate: 1.1 },
    confusion: { pitch: 1.08, rate: 0.92 },
    enojo: { pitch: 0.72, rate: 1.14 },
    alegria: { pitch: 1.18, rate: 1.06 },
  };
  function detectEmotion(text, hint) {
    const forced = window.U?.memory?.settings?.emotion;
    if (forced && forced !== "auto") return EMOTIONS[forced] ? forced : "neutral";
    if (hint) return hint === "alerta" ? "sorpresa" : hint;
    const t = text.toLowerCase();
    if (/inaceptable|ridículo|ridiculo|absurdo|estoy harto|basta ya|jamás|nunca más/.test(t)) return "enojo";
    if (/¡|increíble|increible|imposible|no puede ser|sorprendente|no lo puedo creer/.test(t)) return "sorpresa";
    if (/\bhmm\b|¿eh\?|no entiendo|no comprendo|me confunde|no pude|sin conexión|sin conexion|no responde|disculp|perdón|perdon/.test(t)) return "confusion";
    if (/jaja|gracioso|genial|encantado|qué bueno|que bueno|felicidades|excelente/.test(t)) return "alegria";
    return "neutral";
  }
  function applyEmotionText(text, emotion) {
    let out = text;
    if (emotion === "confusion" && !/^hmm/i.test(out)) out = "Hmm... " + out;
    if (emotion === "sorpresa" && out.endsWith(".") && !out.startsWith("¡")) out = "¡" + out.slice(0, -1) + "!";
    return out;
  }

  function markSpeakingStart() {
    speaking = true; window.U.talking = true;
    window.setVexorState("speaking"); stopRecognition();
  }
  async function speakPiper(text, U, done, emotion = "neutral") {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 20000);
      const r = await fetch((window.Agent?.base() || "http://127.0.0.1:8767") + "/api/tts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice: U.memory.settings.piperVoice || "es_ES-davefx-medium", emotion }),
        signal: ctl.signal,
      });
      clearTimeout(t);
      if (!r.ok) throw new Error("tts " + r.status);
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      currentAudio = audio;
      audio.onended = () => { URL.revokeObjectURL(url); currentAudio = null; done(); };
      audio.onerror = () => { URL.revokeObjectURL(url); currentAudio = null; done(); };
      markSpeakingStart();
      await audio.play();
      return true;
    } catch { return false; }
  }
  function speakBrowser(text, U, done, emotion = "neutral") {
    if (!("speechSynthesis" in window)) { done(); return Promise.resolve(); }
    speechSynthesis.cancel();
    const emo = EMOTIONS[emotion] || EMOTIONS.neutral;
    const baseRate = U.memory.settings.rate || 1;
    const voice = pickSpanishVoice();
    const parts = text.match(/[^.!?]+[.!?…]+["']?\s*|[^.!?]+$/g)?.map((s) => s.trim()).filter(Boolean) || [text];
    return new Promise((resolve) => {
      let i = 0;
      const next = () => {
        if (i >= parts.length) { done(); resolve(); return; }
        const sentence = parts[i];
        const isLast = i === parts.length - 1;
        const utt = new SpeechSynthesisUtterance(sentence);
        utt.lang = "es-ES";
        if (voice) utt.voice = voice;
        let pitch = emo.pitch;
        let rate = emo.rate * baseRate;
        if (emotion === "sorpresa") pitch = Math.min(1.5, pitch + i * 0.07);
        if (emotion === "confusion" && isLast) pitch = Math.min(1.45, pitch + 0.18);
        if (emotion === "enojo") pitch = Math.max(0.6, pitch - i * 0.03);
        if (emotion === "alegria") rate *= 1 + i * 0.02;
        utt.pitch = pitch;
        utt.rate = rate;
        utt.onstart = markSpeakingStart;
        utt.onend = () => { i++; next(); };
        utt.onerror = () => { i++; next(); };
        speechSynthesis.speak(utt);
        if (i === 0) markSpeakingStart();
      };
      next();
    });
  }

  /* Habla con el motor elegido (Piper local o navegador); mueve orbe vía U.talking */
  function speak(text, hint) {
    const U = window.U;
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      speaking = false; U.talking = false;
      if (U.state === "speaking") window.setVexorState("done");
      setTimeout(() => { if (U.state === "done") window.setVexorState("idle"); }, 1600);
      if (wantListen && !U.muted) startRecognition();
    };
    const clean = text.replace(/\s+/g, " ").trim();
    if (U.muted) { done(); return Promise.resolve(); }
    stopSpeaking();
    const emotion = detectEmotion(clean, hint);
    const prepared = applyEmotionText(clean, emotion);
    if (U.memory.settings.voiceEngine === "piper") {
      return speakPiper(prepared, U, done, emotion).then((ok) => { if (!ok) return speakBrowser(prepared, U, done, emotion); });
    }
    return speakBrowser(prepared, U, done, emotion);
  }

  function stopSpeaking() {
    if (currentAudio) { try { currentAudio.pause(); } catch {} currentAudio = null; }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    speaking = false; window.U.talking = false;
  }

  /* ---------- Reconocimiento con wake word ---------- */
  function startRecognition() {
    if (!SR || !wantListen || speaking) return;
    if (!recognition) {
      recognition = new SR();
      recognition.lang = "es-AR";
      recognition.interimResults = true;
      recognition.continuous = true;
      recognition.maxAlternatives = 1;

      recognition.onresult = (e) => {
        let interim = "", final = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) final += r[0].transcript;
          else interim += r[0].transcript;
        }
        const heard = (final || interim).toLowerCase();
        window.U.heardText = heard;
        window.dispatchEvent(new CustomEvent("vexor:heard", { detail: { interim, final } }));
        const WAKE_RE = /(vexor|bexor|ve\s*xor|vesor|besor|vexer|bexer|vector|ultron)/;
        const wake = heard.match(WAKE_RE);
        if (wake) {
          /* Escucha activa tras la palabra clave: 7 s para decir el comando */
          wakeUntil = Date.now() + 7000;
          window.setVexorState(final ? "wake" : "listening");
          if (final) {
            const low = final.toLowerCase();
            const m2 = low.match(WAKE_RE);
            const cmd = m2 ? final.slice(m2.index + m2[0].length).replace(/^[,\s:]+/, "").trim() : "";
            if (cmd) {
              wakeUntil = 0;
              stopRecognition();
              window.dispatchEvent(new CustomEvent("vexor:command", { detail: cmd }));
            } else {
              window.setVexorState("listening");
            }
          }
        } else if (final && Date.now() < wakeUntil) {
          /* Dijo “Vexor”, hizo una pausa y ahora el comando llega en un segmento nuevo */
          wakeUntil = 0;
          const cmd = final.trim();
          if (cmd) {
            stopRecognition();
            window.dispatchEvent(new CustomEvent("vexor:command", { detail: cmd }));
          }
        }
      };
      recognition.onend = () => {
        window.U.listening = false;
        $("#mic-btn")?.classList.remove("is-listening");
        $("#mic-btn")?.setAttribute("aria-pressed", "false");
        $("#mic-hint")?.classList.add("hidden");
        if (wantListen && !speaking && !window.U.muted) {
          setTimeout(() => startRecognition(), 350);
        } else if (window.U.state === "listening") window.setVexorState("idle");
      };
      recognition.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          wantListen = false;
          showToast("Permiso de micrófono denegado. Podés escribirme abajo.", "err");
        } else if (e.error === "audio-capture") {
          wantListen = false;
          showToast("No se detectó un micrófono. Conectá uno y tocá el botón rojo.", "err");
        } else if (e.error === "network" && Date.now() - lastErrToast > 10000) {
          lastErrToast = Date.now();
          showToast("La escucha de Chrome necesita internet. Revisá tu conexión o escribime abajo.", "err");
        }
      };
    }
    try { recognition.start(); } catch {}
    window.U.listening = true;
    $("#mic-btn")?.classList.add("is-listening");
    $("#mic-btn")?.setAttribute("aria-pressed", "true");
    $("#mic-hint")?.classList.remove("hidden");
    if (window.U.state !== "speaking") window.setVexorState("listening");
  }

  function stopRecognition() {
    try { recognition && recognition.stop(); } catch {}
  }

  function toggleListen() {
    const U = window.U;
    if (speaking) { stopSpeaking(); showToast("Interrumpido. Te escucho."); return; }
    if (U.muted) { showToast("Estoy en silencio. Activá la voz para escucharme.", "err"); return; }
    if (!SR) { showToast("Este navegador no soporta reconocimiento de voz. Usá Chrome o escribime.", "err"); return; }
    wantListen = !wantListen;
    if (wantListen) { startRecognition(); showToast("Escuchando. Decí «Vexor» y tu comando."); }
    else { stopRecognition(); window.setVexorState("idle"); }
  }

  return { speak, stopSpeaking, toggleListen, listVoices, pickSpanishVoice, get supported() { return !!SR; } };
})();
