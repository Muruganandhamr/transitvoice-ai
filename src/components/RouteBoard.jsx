import React from 'react';
import { roundMin } from '../lib/timetable.js';

const MODE = { bus: 'Bus', train: 'Train', metro: 'Metro' };
const MODE_TA = { bus: 'பேருந்து', train: 'ரயில்', metro: 'மெட்ரோ' };

export function ModeTag({ mode, tamil }) {
  return (
    <span className={`mode mode-${mode}`}>
      <ModeIcon mode={mode} />
      {MODE[mode]}{tamil && <span className="ta"> {MODE_TA[mode]}</span>}
    </span>
  );
}

export function ModeIcon({ mode }) {
  if (mode === 'bus') return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-1 1.7V20h-2.5v-2h-11v2H4v-2.3A2 2 0 0 1 3 16V6a2 2 0 0 1 2-2zm0 2v5h14V6H5zm2 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm10 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/></svg>
  );
  if (mode === 'metro') return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2c4 0 7 .5 7 4v9.5a3.5 3.5 0 0 1-2.4 3.3L18 21h-2.2l-1.3-2h-5l-1.3 2H6l1.4-2.2A3.5 3.5 0 0 1 5 15.5V6c0-3.5 3-4 7-4zM7 7v4h10V7H7zm1.5 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm7 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/></svg>
  );
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2c4.4 0 8 .6 8 4.5V16a3 3 0 0 1-3 3l1.5 2H16l-1.5-2h-5L8 21H5.5L7 19a3 3 0 0 1-3-3V6.5C4 2.6 7.6 2 12 2zM6 7v3h5V7H6zm7 0v3h5V7h-5zM7.5 13.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/></svg>
  );
}

// Minutes left, counted down live from when the answer arrived.
const left = (wait, elapsed) => Math.max(0, wait - elapsed);
function Minutes({ value }) {
  const m = Math.round(value);
  if (m <= 0) return <span className="board-min">Now</span>;
  return <span className="board-min">{m}<small> min</small></span>;
}

export default function RouteBoard({ card, elapsed, tamil, caption }) {
  if (!card) return null;

  if (card.kind === 'help') return (
    <section className="panel help" aria-live="polite">
      <p className="panel-title">You can ask</p>
      <ul>
        <li>“When is the next bus to T. Nagar?”</li>
        <li>“How do I go to Tambaram?”</li>
        <li>“Which platform for the train to Guindy?”</li>
        <li>“Next metro to Airport”</li>
        <li>“Koyambedu bus eppo varum?”</li>
      </ul>
    </section>
  );

  if (card.kind === 'none') return (
    <section className="board board-none" aria-live="polite">
      <p className="board-headline">No direct ride right now</p>
      {card.id && (
        <p className="board-sub">Closest option: {MODE[card.mode]} {card.id} to {card.to}, in {roundMin(card.wait)} min</p>
      )}
      {caption && <p className="board-ta ta">{caption}</p>}
    </section>
  );

  if (card.kind === 'plan') return (
    <section className="board" aria-live="polite">
      <div className="board-top">
        <span className="board-kicker">{card.legs.length > 1 ? 'One change' : 'Direct'}</span>
        <span className="board-dest">to {card.to}</span>
      </div>
      <div className="board-main">
        <span className="board-min">{roundMin(card.total)}<small> min trip</small></span>
      </div>
      <ol className="legs">
        {card.legs.map((l, i) => (
          <li key={i}>
            <ModeTag mode={l.mode} tamil={tamil} />
            <span className="leg-text"><b>{l.id}</b> from {l.from} to {l.to}</span>
          </li>
        ))}
      </ol>
      <p className="board-sub">First one leaves in {Math.max(1, Math.round(left(card.wait, elapsed)))} min</p>
      {caption && <p className="board-ta ta">{caption}</p>}
    </section>
  );

  // next | platform
  return (
    <section className={`board board-${card.mode}`} aria-live="polite">
      <div className="board-top">
        <ModeTag mode={card.mode} tamil={tamil} />
        <span className="board-dest">to {card.to}</span>
      </div>
      <div className="board-main">
        <span className="board-route" aria-label={`Route ${card.id}`}>{card.id}</span>
        <Minutes value={left(card.wait, elapsed)} />
      </div>
      {card.kind === 'platform' ? (
        <p className="board-sub board-platform">Platform {card.platform}{card.station ? ` at ${card.station}` : ''}</p>
      ) : (
        <p className="board-sub">Next one in {Math.max(1, Math.round(left(card.next, elapsed)))} min</p>
      )}
      {caption && <p className="board-ta ta">{caption}</p>}
    </section>
  );
}
