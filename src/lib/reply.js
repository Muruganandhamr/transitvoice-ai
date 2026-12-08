// Reply builder: turns timetable results into
//   speech -> one or two short English sentences (spoken first)
//   ta     -> the same message in simple Tamil (caption, and spoken if a Tamil voice exists)
//   card   -> structured data the UI draws as a big route board
// Rule: every spoken reply is at most two sentences. No timetables.
import { stopName, stopById, roundMin, platformAt } from './timetable.js';

const mins = m => `${roundMin(m)} ${roundMin(m) === 1 ? 'minute' : 'minutes'}`;
const label = r =>
  r.mode === 'bus' ? `Bus ${r.id}` : r.mode === 'metro' ? `The ${r.id} metro` : `The ${r.id.replace(' Local', '')} train`;
export const short = r => (r.mode === 'bus' ? r.id : r.mode === 'metro' ? r.id : r.id.split('-')[0] + ' local');
const ta = (data, id) => stopById(data, id)?.ta ?? stopName(data, id);
const taMode = m => ({ bus: 'பேருந்து', train: 'ரயில்', metro: 'மெட்ரோ' }[m]);

export const POPULAR = ['Adyar Depot', 'T. Nagar', 'Guindy', 'Tambaram', 'Saidapet', 'Mylapore', 'Egmore', 'Central'];

const opt = o => ({ mode: o.route.mode, id: short(o.route), wait: o.wait, ride: o.ride, fare: o.route.fare });

export const R = {
  welcome: () => ({ speech: '', card: null }),
  askOrigin: () => ({
    speech: 'Which stop are you at? You can say a stop name or a nearby landmark.',
    ta: 'நீங்கள் எந்த நிறுத்தத்தில் இருக்கிறீர்கள்?', listen: true, ask: 'origin'
  }),
  askDestination: () => ({
    speech: 'Where do you want to go? Say a stop name.',
    ta: 'எங்கே போக வேண்டும்? நிறுத்தத்தின் பெயரைச் சொல்லுங்கள்.', listen: true, ask: 'destination'
  }),
  disambiguate: (data, ids) => ({
    speech: `Do you mean ${ids.map(i => stopName(data, i)).join(' or ')}?`,
    ta: `${ids.map(i => ta(data, i)).join(' அல்லது ')}?`,
    listen: true, choices: ids.map(i => stopName(data, i))
  }),
  confirm: (data, id) => ({
    speech: `Did you say ${stopName(data, id)}? Say yes or no.`,
    ta: `${ta(data, id)} என்று சொன்னீர்களா? ஆம் அல்லது இல்லை.`,
    listen: true, choices: ['Yes', 'No']
  }),
  retry: () => ({ speech: 'Okay. Please say it again.', ta: 'சரி. மீண்டும் சொல்லுங்கள்.', listen: true }),
  notUnderstood: () => ({
    speech: "Sorry, I didn't catch a stop name. Please say it again.",
    ta: 'மன்னிக்கவும், புரியவில்லை. மீண்டும் சொல்லுங்கள்.', listen: true
  }),
  silence: () => ({
    speech: "I couldn't hear you. Please speak a little closer, or tap a stop below.",
    ta: 'கேட்கவில்லை. மைக் அருகில் பேசுங்கள்.'
  }),
  unsupported: () => ({
    speech: '', error: 'Voice is not available in this browser. Type your question or tap a stop. For voice, open this page in Chrome.'
  }),
  needBusFirst: () => ({
    speech: 'Ask me about a bus first, then I can remind you.',
    ta: 'முதலில் ஒரு பேருந்தைப் பற்றிக் கேளுங்கள்.'
  }),
  thanks: () => ({ speech: 'You are welcome. Safe journey!', ta: 'நன்றி. பாதுகாப்பான பயணம்!' }),
  help: () => ({
    speech: 'Ask me things like: when is the next bus to T. Nagar, or how do I go to Tambaram.',
    ta: '"தி. நகர் பஸ் எப்போ வரும்?" என்று கேளுங்கள்.',
    card: { kind: 'help' }
  }),

  next(data, best, dest, others = []) {
    const r = best.route;
    return {
      speech: `${label(r)} to ${stopName(data, dest)} arrives in ${mins(best.wait)}. The next one is in ${mins(best.next)}.`,
      ta: `${ta(data, dest)} செல்ல ${short(r)} ${taMode(r.mode)} ${roundMin(best.wait)} நிமிடத்தில் வரும். அடுத்தது ${roundMin(best.next)} நிமிடத்தில்.`,
      card: {
        kind: 'next', ...opt(best), next: best.next, to: stopName(data, dest),
        from: stopName(data, best.from), options: others.slice(0, 2).map(opt)
      }
    };
  },

  plan(data, trip) {
    const [a, b] = trip.legs;
    const speech = b
      ? `Take ${a.route.mode} ${short(a.route)} to ${stopName(data, a.to)}, then the ${b.route.mode} to ${stopName(data, b.to)}.`
      : `Take ${a.route.mode} ${short(a.route)} to ${stopName(data, a.to)}.`;
    const taSpeech = b
      ? `${short(a.route)} ${taMode(a.route.mode)} எடுத்து ${ta(data, a.to)} செல்லுங்கள். பிறகு ${taMode(b.route.mode)} மூலம் ${ta(data, b.to)}.`
      : `${short(a.route)} ${taMode(a.route.mode)} எடுத்து ${ta(data, a.to)} செல்லுங்கள்.`;
    return {
      speech, ta: taSpeech,
      card: {
        kind: 'plan', total: trip.total, wait: trip.wait, to: stopName(data, trip.legs.at(-1).to),
        fare: trip.legs.reduce((s, l) => s + (l.route.fare || 0), 0),
        legs: trip.legs.map(l => ({ mode: l.route.mode, id: short(l.route), from: stopName(data, l.from), to: stopName(data, l.to) }))
      }
    };
  },

  platform(data, hit, dest, sameStop) {
    const p = platformAt(hit.route, hit.station);
    const lead = sameStop ? '' : `The nearest station is ${stopName(data, hit.station)}. `;
    return {
      speech: `${lead}Platform ${p} for the train to ${stopName(data, dest)}, in ${mins(hit.wait)}.`,
      ta: `${ta(data, dest)} ரயில்: நடைமேடை ${p}, ${roundMin(hit.wait)} நிமிடத்தில்.`,
      card: {
        kind: 'platform', mode: 'train', id: short(hit.route), platform: p, wait: hit.wait,
        to: stopName(data, dest), station: stopName(data, hit.station), fare: hit.route.fare
      }
    };
  },

  reminder(route, stopsAway, wait) {
    return {
      speech: `Okay. I will remind you when ${route.mode} ${short(route)} is ${stopsAway} stops away.`,
      ta: `${short(route)} ${stopsAway} நிறுத்தம் தொலைவில் வரும்போது நினைவூட்டுகிறேன்.`,
      reminder: { id: short(route), mode: route.mode, stopsAway, inMin: Math.max(0.2, wait - stopsAway * 2) }
    };
  },

  notFound(data, alt) {
    return {
      speech: alt
        ? `I couldn't find a bus on that route right now. The nearest I can find goes to ${stopName(data, alt.stop)}.`
        : "I couldn't find a bus on that route right now.",
      ta: 'இந்த வழியில் இப்போது பேருந்து இல்லை.',
      card: alt
        ? { kind: 'none', mode: alt.route.mode, id: short(alt.route), wait: alt.wait, to: stopName(data, alt.stop) }
        : { kind: 'none' }
    };
  }
};
