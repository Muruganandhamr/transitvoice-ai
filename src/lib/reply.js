// Reply builder: turns results into short spoken sentences + a big on-screen card.
// Rule: every reply is at most two sentences. Show only number, minutes, destination.
import { stopName, roundMin, platformAt } from './timetable.js';

const mins = m => `${roundMin(m)} ${roundMin(m) === 1 ? 'minute' : 'minutes'}`;
const label = r => (r.mode === 'bus' ? `Bus ${r.id}` : `The ${r.id.replace(' Local', '')} train`);
const short = r => (r.mode === 'bus' ? r.id : r.id.split('-')[0] + ' local');

export const POPULAR = ['Adyar Depot', 'T. Nagar', 'Guindy', 'Tambaram', 'Saidapet', 'Mylapore', 'Egmore', 'Central'];

export const R = {
  welcome: () => ({ speech: '', card: null }),
  askOrigin: () => ({ speech: 'Which stop are you at? You can say a stop name or a nearby landmark.', listen: true }),
  askDestination: () => ({ speech: 'Where do you want to go? Say a stop name.', listen: true }),
  disambiguate: (data, ids) => ({
    speech: `Do you mean ${ids.map(i => stopName(data, i)).join(' or ')}?`, listen: true
  }),
  confirm: (data, id) => ({ speech: `Did you say ${stopName(data, id)}? Say yes or no.`, listen: true }),
  retry: () => ({ speech: 'Okay. Please say it again.', listen: true }),
  notUnderstood: () => ({ speech: "Sorry, I didn't catch that. Please say it again.", listen: true }),
  silence: () => ({ speech: "I couldn't hear you. Please speak a little closer or tap the mic and try again." }),
  unsupported: () => ({
    speech: '', error: 'Voice is not supported in this browser. Tap a stop below, or open this page in Chrome.'
  }),
  needBusFirst: () => ({ speech: 'Ask me about a bus first, then I can remind you.' }),

  next(data, opt, dest) {
    const r = opt.route;
    return {
      speech: `${label(r)} to ${stopName(data, dest)} arrives in ${mins(opt.wait)}. The next one is in ${mins(opt.next)}.`,
      card: { title: short(r), big: `${roundMin(opt.wait)} min`, sub: `to ${stopName(data, dest)}`, more: `Next in ${roundMin(opt.next)} min` }
    };
  },
  plan(data, trip) {
    const [a, b] = trip.legs;
    const speech = b
      ? `Take ${a.route.mode} ${short(a.route)} to ${stopName(data, a.to)}, then the ${b.route.mode} to ${stopName(data, b.to)}.`
      : `Take ${a.route.mode} ${short(a.route)} to ${stopName(data, a.to)}.`;
    return {
      speech,
      card: { title: trip.legs.map(l => short(l.route)).join(' → '), big: `${roundMin(trip.total)} min`, sub: `to ${stopName(data, trip.legs.at(-1).to)}`, more: `First one in ${roundMin(trip.wait)} min` }
    };
  },
  platform(data, hit, dest, sameStop) {
    const p = platformAt(hit.route, hit.station);
    const lead = sameStop ? '' : `The nearest station is ${stopName(data, hit.station)}. `;
    return {
      speech: `${lead}Platform ${p} for the train to ${stopName(data, dest)}, in ${mins(hit.wait)}.`.slice(0, 220),
      card: { title: `Platform ${p}`, big: `${roundMin(hit.wait)} min`, sub: `train to ${stopName(data, dest)}`, more: sameStop ? '' : `at ${stopName(data, hit.station)}` }
    };
  },
  reminder(route, stopsAway, wait) {
    return {
      speech: `Okay. I will remind you when ${route.mode} ${short(route)} is ${stopsAway} stops away.`,
      card: { title: short(route), big: `${stopsAway} stops`, sub: 'I will alert you', more: '' },
      reminder: { id: short(route), stopsAway, inMin: Math.max(0.2, wait - stopsAway * 2) }
    };
  },
  notFound(data, alt) {
    return {
      speech: alt
        ? `I couldn't find a bus on that route right now. The nearest I can find goes to ${stopName(data, alt.stop)}.`
        : "I couldn't find a bus on that route right now.",
      card: { title: 'No bus found', big: alt ? short(alt.route) : '—', sub: alt ? `goes to ${stopName(data, alt.stop)}` : 'Try another stop', more: alt ? `in ${roundMin(alt.wait)} min` : '' }
    };
  }
};
