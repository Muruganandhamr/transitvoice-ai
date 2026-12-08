import React, { useEffect, useRef } from 'react';

// Bottom sheet used for settings, stop picker and typing. Esc or the backdrop closes it.
export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.querySelector('button, input')?.focus();
    const onKey = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} onClick={e => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Segmented({ label, value, options, onChange }) {
  return (
    <fieldset className="seg">
      <legend>{label}</legend>
      <div className="seg-row">
        {options.map(([v, text]) => (
          <button key={v} type="button" className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function SettingsSheet({ prefs, setPrefs, tamilVoice, presenter, setPresenter, onClose }) {
  const set = (k, v) => setPrefs(p => ({ ...p, [k]: v }));
  return (
    <Sheet title="Settings" onClose={onClose}>
      <Segmented label="Text size" value={prefs.textSize} onChange={v => set('textSize', v)}
        options={[['large', 'Large'], ['xl', 'Extra large']]} />
      <Segmented label="Speaking speed" value={prefs.rate} onChange={v => set('rate', v)}
        options={[['normal', 'Normal'], ['slow', 'Slow']]} />
      <Segmented label="Tamil" value={prefs.tamil ? (prefs.speakTamil ? 'speak' : 'caption') : 'off'}
        onChange={v => setPrefs(p => ({ ...p, tamil: v !== 'off', speakTamil: v === 'speak' }))}
        options={[['off', 'Off'], ['caption', 'Show தமிழ்'], ...(tamilVoice ? [['speak', 'Speak தமிழ்']] : [])]} />
      {!tamilVoice && <p className="hint">This device has no Tamil voice, so replies are spoken in English with Tamil text on screen.</p>}
      <Segmented label="Show how it understood me" value={presenter ? 'on' : 'off'} onChange={v => setPresenter(v === 'on')}
        options={[['off', 'Off'], ['on', 'On']]} />
    </Sheet>
  );
}

export function StopSheet({ stops, current, onPick, onLocate, locating, onClose }) {
  return (
    <Sheet title="Where are you now?" onClose={onClose}>
      <button className="wide-btn primary" onClick={onLocate} disabled={locating}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm-1-7h2v3.06A8 8 0 0 1 19.94 11H23v2h-3.06A8 8 0 0 1 13 19.94V23h-2v-3.06A8 8 0 0 1 4.06 13H1v-2h3.06A8 8 0 0 1 11 4.06V1zm1 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/></svg>
        {locating ? 'Finding your nearest stop…' : 'Use my location'}
      </button>
      <div className="stop-grid">
        {stops.map(s => (
          <button key={s.id} className={s.id === current ? 'chip on' : 'chip'} aria-pressed={s.id === current} onClick={() => onPick(s.id)}>
            {s.name}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function TypeSheet({ initial = '', onSend, onClose }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  return (
    <Sheet title="Type your question" onClose={onClose}>
      <form className="type-form" onSubmit={e => { e.preventDefault(); const v = ref.current.value.trim(); if (v) onSend(v); }}>
        <input ref={ref} defaultValue={initial} placeholder="Next bus to T. Nagar" aria-label="Your question"
          autoComplete="off" enterKeyHint="send" />
        <button className="wide-btn primary" type="submit">Ask</button>
      </form>
    </Sheet>
  );
}
