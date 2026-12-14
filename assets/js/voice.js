/* voice.js — Voz de Vexor: síntesis (TTS) en español y
   reconocimiento con palabra clave "Vexor" (Chrome). */
window.Voice = (() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null, wantListen = false, speaking = false;

  function pickSpanishVoice() {
    const voices = speechSynthesis.getVoices();
    return voices.find((v) => /^es([-_]|$)/i.test(v.lang) && /google|microsoft|helena|sabina|pablo|jorge|monica|paulina/i.test(v.name))
        || voices.find((v) => /^es([-_]|$)/i.test(v.lang))
        || voices.find((v) => /^es/i.test(v.lang)) || null;
  }
  if ("speechSynthesis" in window) {
    speechSynthesis.onvoiceschanged = pickSpanishVoice;
    pickSpanishVoice();
  }

  /* Habla con la voz configurada; mueve boca/orbe vía U.talking */
  function speak(text) {
    const U = window.U;
    const done = () => {
      speaking = false; U.talking = false;
      if (U.state === "speaking") window.setVexorState("done");
      setTimeout(() => { if (U.state === "done") window.setVexorState("idle"); }, 1600);
      if (wantListen && !U.muted) startRecognition();
    };
    if (U.muted || !("speechSynthesis" in window)) { done(); return Promise.resolve(); }
    speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text.replace(/\s+/g, " ").trim());
    utt.lang = "es-ES";
    const v = pickSpanishVoice(); if (v) utt.voice = v;
    utt.rate = U.memory.settings.rate || 1;
    utt.pitch = 0.82; // grave, metálico
    utt.onstart = () => { speaking = true; U.talking = true; window.setVexorState("speaking"); stopRecognition(); };
    utt.onend = done; utt.onerror = done;
    speechSynthesis.speak(utt);
    return new Promise((res) => utt.addEventListener("end", res, { once: true }));
  }

  function stopSpeaking() {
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
        const wake = heard.match(/(vexor|bexor|ultron)/);
        if (wake) {
          const cmd = heard.slice(heard.indexOf(wake[0]) + wake[0].length).replace(/^[,\s:]+/, "").trim();
          window.setVexorState("wake");
          if (final && cmd) {
            stopRecognition();
            window.dispatchEvent(new CustomEvent("vexor:command", { detail: cmd }));
          } else if (!final) {
            window.setVexorState("listening");
          }
        }
      };
      recognition.onend = () => {
        window.U.listening = false;
        $("#mic-btn")?.classList.remove("is-listening");
        $("#mic-btn")?.setAttribute("aria-pressed", "false");
        $("#mic-hint")?.classList.add("hidden");
        if (wantListen && !speaking && !window.U.muted) {
          setTimeout(() => {
            if (wantListen && !speaking && !window.U.muted) {
              try { recognition.start(); } catch {}
            }
          }, 350);
        } else if (window.U.state === "listening") window.setVexorState("idle");
      };
      recognition.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          wantListen = false;
          showToast("Permiso de micrófono denegado. Podés escribirme abajo.", "err");
        }
      };
    }
    try {
      recognition.start();
      window.U.listening = true;
      $("#mic-btn")?.classList.add("is-listening");
      $("#mic-btn")?.setAttribute("aria-pressed", "true");
      $("#mic-hint")?.classList.remove("hidden");
      window.setVexorState("listening");
    } catch {}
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

  return { speak, stopSpeaking, toggleListen, get supported() { return !!SR; } };
})();
