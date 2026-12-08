import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findStops, parseUtterance, detectIntent } from '../src/lib/parser.js';
import { nextArrival, planTrip, direct } from '../src/lib/timetable.js';
import { respond, initialState, onSilence } from '../src/lib/dialog.js';

const data = JSON.parse(readFileSync(new URL('../src/data/transit.json', import.meta.url)));
const ctx = { data, nowMin: 8 * 60 }; // 8:00 am
const say = (s, text, confidence = 1) => respond(s, { text, confidence }, ctx);

test('fuzzy stop names all resolve to T. Nagar', () => {
  for (const q of ['T Nagar', 'Thyagaraya Nagar', 't. nagar', 'tnagar']) {
    assert.deepEqual(findStops(q, data.stops).matches[0].ids, ['t-nagar'], q);
  }
});

test('"adyar" alone is ambiguous', () => {
  assert.equal(findStops('adyar', data.stops).matches[0].ids.length, 2);
});

test('Tamil-English mix: origin/destination and intent', () => {
  const p = parseUtterance('Guindy poga entha bus', data.stops);
  assert.equal(p.destination, 'guindy');
  assert.equal(p.intent, 'next');
  assert.equal(detectIntent('which platform for the train to tambaram'), 'platform');
});

test('timetable: arrivals are relative to now and never negative', () => {
  const r = data.routes.find(r => r.id === '21G');
  for (let m = 300; m < 1300; m += 7) assert.ok(nextArrival(r, 'adyar-depot', m) >= 0);
  assert.equal(nextArrival(r, 'guindy', 480), null); // 21G doesn't serve Guindy
});

test('multi-leg plan: Adyar Depot -> Tambaram uses a change', () => {
  const trip = planTrip(data, 'adyar-depot', 'tambaram', 480);
  assert.equal(trip.legs.length, 2);
  assert.equal(trip.legs[1].to, 'tambaram');
});

test('full flow: ask, origin question, answer', () => {
  let r = say(initialState(), 'When is the next bus to T. Nagar?');
  assert.match(r.reply.speech, /Which stop are you at/);
  r = say(r.state, 'Adyar Depot');
  assert.match(r.reply.speech, /Bus 21G to T\. Nagar arrives in \d+ minutes?\. The next one is in \d+ minutes?\./);
  assert.ok(r.reply.speech.split('. ').length <= 2 + 1);
});

test('follow-ups: reminder and platform', () => {
  let r = say(initialState(), 'next bus to T Nagar from Adyar Depot');
  r = say(r.state, 'Remind me when it is two stops away');
  assert.match(r.reply.speech, /2 stops away/);
  assert.ok(r.reply.reminder);
  r = say(r.state, 'Which platform for the train to Tambaram?');
  assert.match(r.reply.speech, /Platform \d for the train to Tambaram/);
});

test('low confidence: confirm, then yes continues', () => {
  let r = say(initialState(), 'next bus to t nagar from adyar depot', 0.4);
  assert.match(r.reply.speech, /Did you say/);
  r = say(r.state, 'yes');
  assert.match(r.reply.speech, /arrives in/);
});

test('correction: "No, I said Guindy" re-runs with the new stop', () => {
  let r = say(initialState(), 'next bus to t nagar from saidapet');
  r = say(r.state, 'No, I said Guindy');
  assert.match(r.reply.speech, /Guindy/);
});

test('ambiguous stop asks which one', () => {
  let r = say(initialState(), 'next bus to guindy from adyar');
  assert.match(r.reply.speech, /Adyar Depot or Adyar Signal/);
  r = say(r.state, 'signal');
  assert.match(r.reply.speech, /arrives in|Take/);
});

test('two silences show the tap-button fallback', () => {
  let r = onSilence(initialState());
  assert.equal(r.reply.chips, undefined);
  r = onSilence(r.state);
  assert.equal(r.reply.chips.length, 8);
});

test('no bus found: honest message + nearest alternative', () => {
  const night = { data, nowMin: 3 * 60 };
  const r = respond(initialState(), { text: 'next bus to t nagar from adyar depot', confidence: 1 }, night);
  assert.match(r.reply.speech, /couldn't find a bus on that route right now/);
});

// ---- v1.0 additions ----
import { nearestStop } from '../src/lib/timetable.js';

test('GPS: nearest stop is found, and a pre-filled origin skips "Which stop are you at?"', () => {
  assert.equal(nearestStop(data, 13.0070, 80.2570).id, 'adyar-depot');
  const r = say(initialState('adyar-depot'), 'When is the next bus to T. Nagar?');
  assert.match(r.reply.speech, /Bus 21G to T\. Nagar arrives in/);
});

test('asking for a metro prefers the metro', () => {
  const r = say(initialState('central'), 'next metro to Airport');
  assert.equal(r.reply.card.mode, 'metro');
  assert.match(r.reply.speech, /Blue Line metro to Airport/);
});

test('"Mambalam" (the real station name) resolves to T. Nagar', () => {
  assert.deepEqual(findStops('mambalam', data.stops).matches[0].ids, ['t-nagar']);
});

test('help and thanks get short, friendly replies', () => {
  assert.match(say(initialState(), 'what can I ask').reply.speech, /next bus to T\. Nagar/);
  assert.match(say(initialState(), 'nandri').reply.speech, /Safe journey/);
});

test('every answer carries a Tamil caption', () => {
  const r = say(initialState('adyar-depot'), 'T. Nagar bus eppo varum?');
  assert.match(r.reply.ta, /தி\. நகர்/);
  assert.equal(r.reply.card.kind, 'next');
});

test('answer card lists other options and a fare', () => {
  const r = say(initialState('egmore'), 'next to T Nagar');
  assert.ok(r.reply.card.fare > 0);
  assert.ok(Array.isArray(r.reply.card.options));
});
