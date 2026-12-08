// Dialog engine: a pure function. (state, what the user said) -> (new state, reply).
// No browser APIs here, so the whole conversation can be tested in Node.
import { parseUtterance, findStops, isYes, isNo, norm, parseStopsAway } from './parser.js';
import { directPreferMode, planTrip, nearestAlternative, nearestStationFor, nextArrival } from './timetable.js';
import { R, POPULAR } from './reply.js';

export const CONFIDENCE_MIN = 0.6;

// `origin` can be pre-filled from GPS (nearest stop), so we skip "Which stop are you at?".
export const initialState = (origin = null) => ({
  slots: { intent: null, origin, destination: null, mode: null }, // stop id, or array of ids if ambiguous
  pending: null, // {type:'slot'|'confirm'|'disambiguate', ...}
  last: null,    // last bus answer, used by "remind me"
  failures: 0
});

const withChips = (s, reply) => (s.failures >= 2 ? { ...reply, chips: POPULAR } : reply);
const fail = (s, reply) => { const n = { ...s, failures: s.failures + 1 }; return { state: n, reply: withChips(n, reply) }; };
const ok = (state, reply) => ({ state: { ...state, failures: 0 }, reply });

// Called by the UI when nothing was heard for 5 seconds.
export function onSilence(state) {
  return fail(state, R.silence());
}

export function respond(state, { text, confidence = 1 }, ctx) {
  const { data, nowMin } = ctx;
  const t = norm(text);
  if (!t) return onSilence(state);
  const p = parseUtterance(t, data.stops);

  if (p.intent === 'reset') return ok(initialState(), R.welcome());
  if (p.intent === 'thanks' && !p.matches.length) return ok(state, R.thanks());
  if (p.intent === 'help' && !p.matches.length) return ok({ ...state, pending: null }, R.help());

  // 1. Waiting for yes/no on a low-confidence guess
  if (state.pending?.type === 'confirm') {
    if (isYes(t)) return run({ ...state, pending: null, slots: state.pending.slots }, ctx);
    if (isNo(t) && !p.matches.length) return ok({ ...state, pending: null }, R.retry());
  }

  // 2. Correction: "No, I said Guindy" -> discard the last result, re-run with the new stop
  if ((isNo(t) || /\bi said\b/.test(t)) && p.matches.length) {
    const fix = p.matches[0].ids.length === 1 ? p.matches[0].ids[0] : p.matches[0].ids;
    const base = state.pending?.type === 'confirm' ? state.pending.slots : state.slots;
    const slot = state.pending?.slot ?? (base.destination ? 'destination' : 'origin');
    return run({ ...state, pending: null, last: null, slots: { ...base, [slot]: fix } }, ctx);
  }

  // 3. Waiting for the user to pick between two similar stops
  if (state.pending?.type === 'disambiguate') {
    const hit = findStops(t, data.stops).matches.find(m => m.ids.length === 1 && state.pending.options.includes(m.ids[0]));
    if (!hit) return fail(state, R.disambiguate(data, state.pending.options));
    return run({ ...state, pending: null, slots: { ...state.slots, [state.pending.slot]: hit.ids[0] } }, ctx);
  }

  // 4. Low confidence: never guess, repeat back what we think we heard
  if (confidence < CONFIDENCE_MIN) {
    const m = p.matches[0];
    if (!m) return fail(state, R.notUnderstood());
    return ok({ ...state, pending: { type: 'confirm', slots: buildSlots(state, p) } }, R.confirm(data, m.ids[0]));
  }

  // 5. Answering a question we just asked ("Which stop are you at?")
  if (state.pending?.type === 'slot') {
    if (!p.matches.length) return fail(state, state.pending.slot === 'origin' ? R.askOrigin() : R.askDestination());
    const v = p.matches[0].ids.length === 1 ? p.matches[0].ids[0] : p.matches[0].ids;
    return run({ ...state, pending: null, slots: { ...state.slots, [state.pending.slot]: v } }, ctx);
  }

  // 6. A fresh question
  if (!p.matches.length && p.intent !== 'remind') return fail(state, R.notUnderstood());
  return run({ ...state, slots: buildSlots(state, p) }, ctx);
}

// Origin carries over between questions (the person is still at the same stop).
function buildSlots(state, p) {
  return {
    intent: p.intent,
    origin: p.origin ?? state.slots.origin,
    destination: p.intent === 'remind' ? state.slots.destination : p.destination,
    stopsAway: parseStopsAway(p.text),
    mode: p.mode ?? (p.intent === 'platform' ? 'train' : null)
  };
}

function run(state, ctx) {
  const { data, nowMin } = ctx;
  const { intent, origin, destination } = state.slots;

  if (intent === 'remind') {
    if (!state.last) return ok(state, R.needBusFirst());
    const rep = R.reminder(state.last.route, state.slots.stopsAway ?? 2, state.last.wait);
    return ok(state, rep);
  }
  if (!destination) return ask(state, 'destination', R.askDestination());
  if (!origin) return ask(state, 'origin', R.askOrigin());
  for (const slot of ['destination', 'origin']) {
    const v = state.slots[slot];
    if (Array.isArray(v)) {
      return ok({ ...state, pending: { type: 'disambiguate', slot, options: v } }, R.disambiguate(data, v));
    }
  }

  if (intent === 'platform') {
    const hit = nearestStationFor(data, origin, destination, nowMin);
    if (!hit) return ok(state, R.notFound(data, nearestAlternative(data, origin, destination, nowMin)));
    return ok(state, R.platform(data, hit, destination, hit.station === origin));
  }
  if (intent === 'plan') {
    const trip = planTrip(data, origin, destination, nowMin);
    if (!trip) return ok(state, R.notFound(data, nearestAlternative(data, origin, destination, nowMin)));
    return ok({ ...state, last: lastFrom(trip.legs[0], trip.wait) }, R.plan(data, trip));
  }
  // intent === 'next'
  const [best, ...others] = directPreferMode(data, origin, destination, nowMin, state.slots.mode);
  if (best) return ok({ ...state, last: lastFrom({ route: best.route }, best.wait) }, R.next(data, { ...best, from: origin }, destination, others));
  const trip = planTrip(data, origin, destination, nowMin);
  if (trip) return ok({ ...state, last: lastFrom(trip.legs[0], trip.wait) }, R.plan(data, trip));
  return ok(state, R.notFound(data, nearestAlternative(data, origin, destination, nowMin)));
}

const lastFrom = (leg, wait) => ({ route: leg.route, wait });
const ask = (state, slot, reply) => ok({ ...state, pending: { type: 'slot', slot } }, reply);
export { nextArrival };
