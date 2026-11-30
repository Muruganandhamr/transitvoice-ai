import React, { useRef, useState, useEffect, useCallback } from 'react';
import data from './data/transit.json';
import { respond, onSilence, initialState } from './lib/dialog.js';
import { minutesOf } from './lib/timetable.js';
import { POPULAR, R } from './lib/reply.js';
import { listen, speak, stopListening, stopSpeaking, speechSupported } from './lib/speech.js';

// Demo helpers: ?time=08:30 pretends it is 8:30 am; ?demo=1 shortens reminder waits.
const params = new URLSearchParams(window.location.search);
const nowMinutes = () => {
  const t = params.get('time');
  if (t && /^\d{1,2}:\d{2}$/.test(t)) { const [h, m] = t.split(':').map(Number); return h * 60 + m + new Date().getSeconds() / 60; }
  return minutesOf(new Date());
};
const SECONDS_PER_MIN = params.has('demo') ? 4 : 60;

export default function App() {
  const supported = speechSupported();
  const dialog = useRef(initialState());
  const lastSpeech = useRef('');
  const [phase, setPhase] = useState('idle'); // idle | listening | speaking
  const [view, setView] = useState({ card: null, speech: '', error: supported ? '' : R.unsupported().error, chips: supported ? null : POPULAR });
  const [alert, setAlert] = useState(null);

  useEffect(() => () => { stopListening(); stopSpeaking(); }, []);

  const show = useCallback((reply) => {
    lastSpeech.current = reply.speech || lastSpeech.current;
    setView(v => ({ card: reply.card ?? (reply.error ? null : v.card), speech: reply.speech, error: reply.error || '', chips: reply.chips || null }));
    if (reply.reminder) {
      const { id, stopsAway, inMin } = reply.reminder;
      setTimeout(() => {
        const msg = `${id} is ${stopsAway} stops away. Get ready.`;
        setAlert(msg);
        speak(msg);
      }, inMin * SECONDS_PER_MIN * 1000);
    }
    setPhase('speaking');
    speak(reply.speech, () => (reply.listen && supported ? startListening() : setPhase('idle')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handle = useCallback((text, confidence = 1) => {
    const out = respond(dialog.current, { text, confidence }, { data, nowMin: nowMinutes() });
    dialog.current = out.state;
    show(out.reply);
  }, [show]);

  function startListening() {
    if (!supported) return show(R.unsupported());
    stopSpeaking();
    setAlert(null);
    setPhase('listening');
    listen({
      onResult: (text, conf) => handle(text, conf),
      onSilence: () => { const out = onSilence(dialog.current); dialog.current = out.state; show(out.reply); },
      onError: () => show(R.unsupported())
    });
  }

  const startOver = () => {
    stopListening(); stopSpeaking();
    dialog.current = initialState(); lastSpeech.current = '';
    setAlert(null); setPhase('idle'); setView({ card: null, speech: '', error: '', chips: null });
  };
  const again = () => lastSpeech.current && (setPhase('speaking'), speak(lastSpeech.current, () => setPhase('idle')));

  const micLabel = phase === 'listening' ? 'Listening…' : 'Tap and speak';

  return (
    <main className="app">
      {alert && <div className="alert" role="alert">{alert}</div>}

      <h1 className="prompt">{view.card ? '' : 'Ask me about your bus or train.'}</h1>

      {view.card && (
        <section className="answer" aria-live="polite">
          <div className="answer-title">{view.card.title}</div>
          <div className="answer-big">{view.card.big}</div>
          <div className="answer-sub">{view.card.sub}</div>
          {view.card.more && <div className="answer-sub dim">{view.card.more}</div>}
          <div className="note">Based on the schedule, not live tracking</div>
        </section>
      )}

      {!view.card && view.speech && phase !== 'listening' && <p className="line">{view.speech}</p>}
      {view.error && <p className="line error">{view.error}</p>}

      <button className={`mic ${phase === 'listening' ? 'on' : ''}`} onClick={startListening}
        aria-label="Tap the microphone and ask your question" disabled={!supported}>
        <svg viewBox="0 0 24 24" width="72" height="72" fill="currentColor" aria-hidden="true">
          <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z" />
        </svg>
      </button>
      <div className="mic-label">{micLabel}</div>

      {view.chips && (
        <div className="chips" role="group" aria-label="Popular stops">
          {view.chips.map(c => <button key={c} className="chip" onClick={() => handle(c)}>{c}</button>)}
        </div>
      )}

      <div className="actions">
        <button className="secondary" onClick={again} disabled={!lastSpeech.current}>Say it again</button>
        <button className="secondary" onClick={startOver}>Start over</button>
      </div>
    </main>
  );
}
