import React, { useRef, useState, useEffect, useCallback } from 'react';
import data from './data/transit.json';
import { respond, onSilence, initialState, CONFIDENCE_MIN } from './lib/dialog.js';
import { minutesOf, nearestStop, stopName } from './lib/timetable.js';
import { POPULAR, R } from './lib/reply.js';
import { TAMIL_LEXICON, norm } from './lib/parser.js';
import {
  listen, speak, stopListening, stopSpeaking, speechSupported, recognitionSupported,
  hasVoice, warmVoices, tone, buzz
} from './lib/speech.js';
import { loadPrefs, savePrefs, loadRecents, addRecent } from './lib/store.js';
import RouteBoard, { ModeTag } from './components/RouteBoard.jsx';
import { SettingsSheet, StopSheet, TypeSheet } from './components/Sheets.jsx';
import Presenter from './components/Presenter.jsx';

// Demo helpers: ?time=08:30 pretends it is 8:30 am, ?near=adyar-depot sets the current stop,
// ?demo=1 makes reminders fire fast, ?present=1 opens the "How it understood you" panel.
const params = new URLSearchParams(window.location.search);
const nowMinutes = () => {
  const t = params.get('time');
  if (t && /^\d{1,2}:\d{2}$/.test(t)) { const [h, m] = t.split(':').map(Number); return h * 60 + m + new Date().getSeconds() / 60; }
  return minutesOf(new Date());
};
const SECONDS_PER_MIN = params.has('demo') ? 4 : 60;
const CHENNAI_ONE_URL = import.meta.env.VITE_CHENNAI_ONE_URL || 'https://play.google.com/store/search?q=Chennai%20One%20CUMTA&c=apps';
const EXAMPLES = ['Next bus to T. Nagar', 'How do I go to Tambaram?', 'Next metro to Airport', 'T. Nagar bus eppo varum?'];

function decisionOf(reply) {
  if (reply.choices?.[0] === 'Yes') return 'Not sure what was said, so it asked to confirm instead of guessing.';
  if (reply.choices) return 'Two stops sound alike, so it asked which one.';
  if (reply.ask === 'origin') return 'Starting stop missing, so it asked one short question.';
  if (reply.ask === 'destination') return 'Destination missing, so it asked where to go.';
  if (reply.reminder) return `Set an alert for when ${reply.reminder.id} is ${reply.reminder.stopsAway} stops away.`;
  const k = reply.card?.kind;
  if (k === 'next') return `Picked the soonest of ${1 + (reply.card.options?.length || 0)} matching routes.`;
  if (k === 'plan') return reply.card.legs.length > 1 ? 'No direct route, so it planned one change.' : 'Planned a direct trip.';
  if (k === 'platform') return 'Found the platform at the nearest station.';
  if (k === 'none') return 'Nothing runs on that route now, so it said so and offered the closest option.';
  return 'Asked the person to try again.';
}

export default function App() {
  const canSpeak = speechSupported();
  const [prefs, setPrefs] = useState(() => {
    const p = loadPrefs();
    const near = params.get('near');
    return near && data.stops.some(s => s.id === near) ? { ...p, origin: near } : p;
  });
  const dialog = useRef(initialState(prefs.origin));
  const last = useRef({ speech: '', ta: '' });
  const [phase, setPhase] = useState('idle'); // idle | listening | thinking | speaking
  const [partial, setPartial] = useState('');
  const [heard, setHeard] = useState(null); // { text, source }
  const [view, setView] = useState({ card: null, speech: '', ta: '', error: canSpeak ? '' : R.unsupported().error, chips: null, choices: null, reminder: null, receivedAt: 0 });
  const [now, setNow] = useState(nowMinutes());
  const [reminder, setReminder] = useState(null); // { id, mode, stopsAway, at, fired }
  const [recents, setRecents] = useState(loadRecents);
  const [sheet, setSheet] = useState(null); // settings | stop | type
  const [presenter, setPresenter] = useState(params.has('present'));
  const [trace, setTrace] = useState(null);
  const [locating, setLocating] = useState(false);
  const [tamilVoice, setTamilVoice] = useState(hasVoice('ta-IN'));
  const reminderTimer = useRef(null);

  useEffect(() => { savePrefs(prefs); }, [prefs]);
  useEffect(() => { dialog.current = { ...dialog.current, slots: { ...dialog.current.slots, origin: prefs.origin } }; }, [prefs.origin]);
  useEffect(() => { warmVoices(() => setTamilVoice(hasVoice('ta-IN'))); }, []);
  useEffect(() => { const t = setInterval(() => setNow(nowMinutes()), 5000); return () => clearInterval(t); }, []);
  useEffect(() => () => { stopListening(); stopSpeaking(); clearTimeout(reminderTimer.current); }, []);
  useEffect(() => {
    const onKey = e => { if (e.key.toLowerCase() === 'p' && e.target.tagName !== 'INPUT') setPresenter(v => !v); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const rate = prefs.rate === 'slow' ? 0.8 : 0.95;
  const say = useCallback((reply, onEnd) => {
    const useTamil = prefs.tamil && prefs.speakTamil && tamilVoice && reply.ta;
    speak(useTamil ? reply.ta : reply.speech, { lang: useTamil ? 'ta-IN' : 'en-IN', rate, onEnd });
  }, [prefs.tamil, prefs.speakTamil, tamilVoice, rate]);

  const scheduleReminder = useCallback(r => {
    clearTimeout(reminderTimer.current);
    const at = Date.now() + r.inMin * SECONDS_PER_MIN * 1000;
    setReminder({ ...r, at, fired: false });
    reminderTimer.current = setTimeout(() => {
      setReminder(x => x && { ...x, fired: true });
      tone('alert'); buzz([300, 150, 300]);
      speak(`${r.mode === 'bus' ? 'Bus' : ''} ${r.id} is ${r.stopsAway} stops away. Get ready.`, { rate });
    }, Math.max(0, at - Date.now()));
  }, [rate]);

  const show = useCallback((reply, meta) => {
    if (reply.speech) last.current = { speech: reply.speech, ta: reply.ta, reply };
    setView(v => ({
      card: reply.card ?? (reply.error || reply.listen ? (reply.ask || reply.choices ? null : v.card) : v.card),
      speech: reply.speech, ta: reply.ta || '', error: reply.error || '',
      chips: reply.chips || null, choices: reply.choices || null, receivedAt: nowMinutes()
    }));
    if (reply.card?.kind === 'next' || reply.card?.kind === 'plan') {
      setRecents(addRecent({ from: reply.card.from || reply.card.legs?.[0]?.from, to: reply.card.to }));
    }
    if (reply.reminder) scheduleReminder(reply.reminder);
    if (meta) {
      const s = dialog.current.slots;
      const words = norm(meta.text).split(' ').filter(w => TAMIL_LEXICON[w]);
      setTrace({
        ...meta, intent: s.intent,
        from: typeof s.origin === 'string' ? stopName(data, s.origin) : Array.isArray(s.origin) ? 'unclear' : null,
        fromGps: s.origin && s.origin === prefs.origin,
        to: typeof s.destination === 'string' ? stopName(data, s.destination) : Array.isArray(s.destination) ? 'unclear' : null,
        mode: s.mode, tamil: words.map(w => `${w} = ${TAMIL_LEXICON[w]}`), decision: decisionOf(reply)
      });
    }
    if (!reply.speech) return setPhase('idle');
    setPhase('speaking');
    say(reply, () => (reply.listen && recognitionSupported() ? startListening() : setPhase('idle')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say, scheduleReminder, prefs.origin]);

  const handle = useCallback((text, confidence = 1, source = 'voice') => {
    const t0 = performance.now();
    if (source !== 'action') setHeard({ text, source });
    setPartial('');
    const out = respond(dialog.current, { text, confidence }, { data, nowMin: nowMinutes() });
    dialog.current = out.state;
    const ms = Math.max(1, Math.round(performance.now() - t0));
    show(out.reply, { text, confidence, source, ms });
  }, [show]);

  function startListening() {
    if (!recognitionSupported()) { setSheet('type'); return; }
    stopSpeaking();
    tone('start'); buzz(30);
    setPartial('');
    setPhase('listening');
    listen({
      onPartial: setPartial,
      onResult: (text, conf) => { tone('end'); handle(text, conf, 'voice'); },
      onSilence: () => { setPartial(''); const out = onSilence(dialog.current); dialog.current = out.state; show(out.reply); },
      onError: err => {
        setPhase('idle'); setPartial('');
        setView(v => ({
          ...v, chips: POPULAR,
          error: err === 'not-allowed' || err === 'service-not-allowed'
            ? 'The microphone is blocked. Allow it from the lock icon in the address bar, or type your question.'
            : err === 'network'
              ? 'Voice needs an internet connection. Type your question or tap a stop.'
              : 'The microphone did not start. Type your question or tap a stop.'
        }));
      }
    });
  }

  const micTap = () => {
    if (phase === 'listening') { stopListening(); setPhase('idle'); setPartial(''); return; }
    startListening();
  };

  const startOver = () => {
    stopListening(); stopSpeaking();
    dialog.current = initialState(prefs.origin);
    last.current = { speech: '', ta: '' };
    setHeard(null); setPartial(''); setTrace(null); setPhase('idle');
    setView({ card: null, speech: '', ta: '', error: '', chips: null, choices: null, receivedAt: 0 });
  };
  const again = () => { if (last.current.speech) { setPhase('speaking'); say(last.current, () => setPhase('idle')); } };

  const pickOrigin = id => { setPrefs(p => ({ ...p, origin: id })); setSheet(null); };
  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLocating(false);
        const n = nearestStop(data, pos.coords.latitude, pos.coords.longitude);
        if (n && n.km < 3) pickOrigin(n.id);
        else setView(v => ({ ...v, error: 'You are not near a stop we cover yet. Pick your stop from the list.' }));
      },
      () => { setLocating(false); setView(v => ({ ...v, error: 'Location is off. Pick your stop from the list.' })); },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const cancelReminder = () => { clearTimeout(reminderTimer.current); setReminder(null); };
  const remindLeft = reminder && !reminder.fired ? Math.max(0, Math.ceil((reminder.at - Date.now()) / 1000 / SECONDS_PER_MIN)) : 0;

  const elapsed = Math.max(0, now - view.receivedAt);
  const card = view.card;
  const hasAnswer = Boolean(card || view.speech || heard);
  const caption = prefs.tamil ? view.ta : '';
  const rideCard = card && (card.kind === 'next' || card.kind === 'plan' || card.kind === 'platform');

  return (
    <div className={`shell text-${prefs.textSize} ${presenter ? 'with-presenter' : ''}`}>
      <main className="app">
        <header className="top">
          <button className="origin-pill" onClick={() => setSheet('stop')} aria-label={`Your stop: ${prefs.origin ? stopName(data, prefs.origin) : 'not set'}. Change`}>
            <span className={`dot ${prefs.origin ? 'set' : ''}`} aria-hidden="true" />
            {prefs.origin ? <>At <b>{stopName(data, prefs.origin)}</b></> : 'Set your stop'}
          </button>
          <button className="icon-btn" onClick={() => setSheet('settings')} aria-label="Settings">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 7h10.2a3 3 0 0 1 5.6 0H21v2h-2.2a3 3 0 0 1-5.6 0H3V7zm13 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM3 15h2.2a3 3 0 0 1 5.6 0H21v2H10.8a3 3 0 0 1-5.6 0H3v-2zm5 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>
          </button>
        </header>

        {reminder && (
          <div className={`reminder ${reminder.fired ? 'fired' : ''}`} role={reminder.fired ? 'alert' : 'status'}>
            <p>{reminder.fired
              ? <><b>{reminder.id} is {reminder.stopsAway} stops away.</b> Get ready.</>
              : <>Alert set for <b>{reminder.id}</b>, about {remindLeft} min</>}</p>
            <button onClick={cancelReminder}>{reminder.fired ? 'Done' : 'Cancel'}</button>
          </div>
        )}

        <div className="stage">
          {!hasAnswer && (
            <section className="home">
              <h1>Where do you want to go?</h1>
              <p className="lede">Tap the mic and ask, like you would ask the conductor.</p>
              <div className="examples" role="group" aria-label="Try saying">
                {EXAMPLES.map(e => <button key={e} className="example" onClick={() => handle(e, 1, 'tap')}>“{e}”</button>)}
              </div>
              {recents.length > 0 && (
                <div className="recents">
                  <h2>Recent trips</h2>
                  {recents.map(r => (
                    <button key={`${r.from}>${r.to}`} className="recent" onClick={() => handle(`next bus to ${r.to} from ${r.from}`, 1, 'tap')}>
                      {r.from} <span aria-hidden="true">to</span> <b>{r.to}</b>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {hasAnswer && (
            <section className="convo">
              {heard && phase !== 'listening' && (
                <button className="heard" onClick={() => setSheet('type')} aria-label={`You said ${heard.text}. Tap to fix it`}>
                  <span className="heard-label">You said</span>
                  <span className="heard-text">“{heard.text}”</span>
                  <span className="heard-fix">Fix</span>
                </button>
              )}

              {!card && view.speech && (
                <p className="question">{view.speech}{caption && <span className="ta block">{caption}</span>}</p>
              )}

              {view.choices && (
                <div className="choices">
                  {view.choices.map(c => <button key={c} className="choice" onClick={() => handle(c, 1, 'tap')}>{c}</button>)}
                </div>
              )}

              {<RouteBoard card={card} elapsed={elapsed} tamil={prefs.tamil} caption={rideCard ? caption : ''} />}

              {rideCard && (
                <>
                  <p className="facts">
                    {card.fare != null && <span>About ₹{card.fare}</span>}
                    {card.from && <span>From {card.from}</span>}
                    <span className="sched">Timetable estimate, not live</span>
                  </p>
                  <div className="actions">
                    {card.kind === 'next' && !reminder && (
                      <button className="btn" onClick={() => handle('remind me when it is two stops away', 1, 'action')}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.5-2.5h-5A2.5 2.5 0 0 0 12 22zm7-6V11a7 7 0 0 0-5.5-6.8V3h-3v1.2A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2z"/></svg>
                        Alert me
                      </button>
                    )}
                    <button className="btn" onClick={again}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>
                      Say it again
                    </button>
                    <a className="btn ticket" href={CHENNAI_ONE_URL} target="_blank" rel="noreferrer">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6zm6 2v2h2V8H9zm0 3v2h2v-2H9zm0 3v2h2v-2H9z"/></svg>
                      Buy ticket in Chennai One
                    </a>
                  </div>
                  {card.options?.length > 0 && (
                    <div className="others">
                      <h2>Other ways</h2>
                      {card.options.map(o => (
                        <div className="other" key={o.id}>
                          <ModeTag mode={o.mode} />
                          <b>{o.id}</b>
                          <span>in {Math.max(1, Math.round(o.wait - elapsed))} min</span>
                          <span className="dim">{Math.round(o.ride)} min ride</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {view.error && <p className="error" role="alert">{view.error}</p>}

              {view.chips && (
                <div className="fallback">
                  <h2>Or tap where you want to go</h2>
                  <div className="stop-grid">
                    {view.chips.map(c => <button key={c} className="chip" onClick={() => handle(`to ${c}`, 1, 'tap')}>{c}</button>)}
                  </div>
                </div>
              )}
            </section>
          )}

          {!hasAnswer && view.error && <p className="error" role="alert">{view.error}</p>}
        </div>

        <footer className="dock">
          {phase === 'listening' && (
            <p className="live" aria-live="polite">{partial ? `“${partial}”` : 'Listening… speak now'}</p>
          )}
          {phase === 'speaking' && <p className="live speaking">Speaking… tap the mic to interrupt</p>}
          <div className="dock-row">
            <button className="dock-side" onClick={() => setSheet('type')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 6h18v12H3V6zm2 2v2h2V8H5zm3 0v2h2V8H8zm3 0v2h2V8h-2zm3 0v2h2V8h-2zm3 0v2h2V8h-2zM5 11v2h2v-2H5zm3 0v2h2v-2H8zm3 0v2h2v-2h-2zm3 0v2h2v-2h-2zm3 0v2h2v-2h-2zM7 14v2h10v-2H7z"/></svg>
              Type
            </button>
            <button className={`mic ${phase}`} onClick={micTap}
              aria-label={phase === 'listening' ? 'Stop listening' : 'Tap and ask your question'} aria-pressed={phase === 'listening'}>
              {phase === 'listening'
                ? <span className="bars" aria-hidden="true"><i /><i /><i /><i /></span>
                : <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z" /></svg>}
            </button>
            <button className="dock-side" onClick={startOver} disabled={!hasAnswer}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg>
              Start over
            </button>
          </div>
          <p className="mic-hint">{phase === 'listening' ? 'Tap to stop' : 'Tap to speak'}</p>
        </footer>
      </main>

      {presenter && <Presenter trace={trace} onClose={() => setPresenter(false)} />}

      {sheet === 'settings' && (
        <SettingsSheet prefs={prefs} setPrefs={setPrefs} tamilVoice={tamilVoice} presenter={presenter}
          setPresenter={setPresenter} onClose={() => setSheet(null)} />
      )}
      {sheet === 'stop' && (
        <StopSheet stops={data.stops} current={prefs.origin} onPick={pickOrigin} onLocate={locate}
          locating={locating} onClose={() => setSheet(null)} />
      )}
      {sheet === 'type' && (
        <TypeSheet initial={heard?.source === 'voice' ? heard.text : ''} onClose={() => setSheet(null)}
          onSend={v => { setSheet(null); stopListening(); handle(v, 1, 'typed'); }} />
      )}
    </div>
  );
}

export { CONFIDENCE_MIN };
