// Thin wrapper around the browser Web Speech API (recognition + synthesis).
// Keeping it separate means we can swap in another speech provider later
// without touching the parser, timetable or dialog code.

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

export const speechSupported = () => Boolean(SR) && 'speechSynthesis' in window;

let rec = null;
let silenceTimer = null;

export function stopListening() {
  clearTimeout(silenceTimer);
  if (rec) { rec.onresult = rec.onend = rec.onerror = null; try { rec.abort(); } catch { /* ignore */ } rec = null; }
}

// Calls onResult(text, confidence) once, or onSilence() after 5 seconds of nothing.
export function listen({ onResult, onSilence, onError, silenceMs = 5000 }) {
  stopListening();
  rec = new SR();
  rec.lang = 'en-IN';
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  let done = false;
  const finish = fn => (...a) => { if (done) return; done = true; clearTimeout(silenceTimer); fn?.(...a); };
  rec.onresult = e => {
    const alts = Array.from(e.results[0]);
    // Prefer the alternative with the highest confidence
    const best = alts.sort((a, b) => b.confidence - a.confidence)[0];
    finish(onResult)(best.transcript, best.confidence || 0.9); // some browsers report 0; treat as fairly confident
  };
  rec.onerror = e => finish(e.error === 'no-speech' ? onSilence : onError)(e.error);
  rec.onend = () => finish(onSilence)();
  silenceTimer = setTimeout(() => { finish(onSilence)(); stopListening(); }, silenceMs);
  rec.start();
}

export function speak(text, onEnd) {
  window.speechSynthesis.cancel();
  if (!text) return onEnd?.();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-IN';
  u.rate = 0.9; // slightly slower for clarity
  const v = window.speechSynthesis.getVoices().find(v => v.lang === 'en-IN');
  if (v) u.voice = v;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  window.speechSynthesis.speak(u);
}

export const stopSpeaking = () => window.speechSynthesis?.cancel();
