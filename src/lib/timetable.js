// Timetable lookup over mock JSON. All times are minutes since midnight.
// Every function takes `data` so it can be tested with any timetable.

export const stopById = (data, id) => data.stops.find(s => s.id === id);
export const stopName = (data, id) => stopById(data, id)?.name ?? id;
export const minutesOf = (d = new Date()) => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;

const idx = (route, stop) => route.stops.findIndex(s => s.stop === stop);

// Minutes from `nowMin` until the next vehicle of `route` reaches `stop` (null if not running).
export function nextArrival(route, stop, nowMin) {
  const i = idx(route, stop);
  if (i < 0 || nowMin < route.first) return null; // before first service of the day
  const base = route.first + route.phase + route.stops[i].offset;
  const k = Math.max(0, Math.ceil((nowMin - base) / route.headway - 1e-9));
  const arrival = base + k * route.headway;
  if (arrival > route.last + route.stops[i].offset) return null;
  return arrival - nowMin;
}

export const roundMin = m => Math.max(1, Math.round(m));

// Direct options from -> to, soonest first.
export function direct(data, from, to, nowMin, mode) {
  return data.routes
    .filter(r => (!mode || r.mode === mode) && idx(r, from) >= 0 && idx(r, to) > idx(r, from))
    .map(r => {
      const wait = nextArrival(r, from, nowMin);
      const ride = r.stops[idx(r, to)].offset - r.stops[idx(r, from)].offset;
      return wait == null ? null : { route: r, wait, ride, next: wait + r.headway, total: wait + ride };
    })
    .filter(Boolean)
    .sort((a, b) => a.wait - b.wait);
}

// Best trip: direct if possible, otherwise one change at a shared stop.
export function planTrip(data, from, to, nowMin) {
  const d = direct(data, from, to, nowMin).sort((a, b) => a.total - b.total)[0];
  if (d) return { legs: [{ route: d.route, from, to }], total: d.total, wait: d.wait };
  let best = null;
  for (const a of data.routes.filter(r => idx(r, from) >= 0)) {
    const waitA = nextArrival(a, from, nowMin);
    if (waitA == null) continue;
    for (const b of data.routes.filter(r => r !== a && idx(r, to) >= 0)) {
      for (const x of a.stops.slice(idx(a, from) + 1)) {
        if (idx(b, x.stop) < 0 || idx(b, x.stop) >= idx(b, to)) continue;
        const rideA = x.offset - a.stops[idx(a, from)].offset;
        const waitB = nextArrival(b, x.stop, nowMin + waitA + rideA);
        if (waitB == null) continue;
        const rideB = b.stops[idx(b, to)].offset - b.stops[idx(b, x.stop)].offset;
        const total = waitA + rideA + waitB + rideB;
        if (!best || total < best.total)
          best = { legs: [{ route: a, from, to: x.stop }, { route: b, from: x.stop, to }], total, wait: waitA };
      }
    }
  }
  return best;
}

export const platformAt = (route, stop) => route.stops[idx(route, stop)]?.platform ?? null;

export const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 108);

// For "which platform": the station closest to the user from which a train reaches `to`.
export function nearestStationFor(data, from, to, nowMin) {
  const origin = stopById(data, from);
  let best = null;
  for (const r of data.routes.filter(r => r.mode === 'train' && idx(r, to) > 0)) {
    for (const s of r.stops.slice(0, idx(r, to))) {
      const dist = km(origin, stopById(data, s.stop));
      const wait = nextArrival(r, s.stop, nowMin);
      if (wait != null && (!best || dist < best.dist)) best = { route: r, station: s.stop, dist, wait };
    }
  }
  return best;
}

// No route found: suggest the reachable stop closest to where the person wants to go.
export function nearestAlternative(data, from, to, nowMin) {
  const dest = stopById(data, to);
  let best = null;
  for (const r of data.routes.filter(r => idx(r, from) >= 0)) {
    const wait = nextArrival(r, from, nowMin);
    if (wait == null) continue;
    for (const s of r.stops.slice(idx(r, from) + 1)) {
      const dist = km(stopById(data, s.stop), dest);
      if (!best || dist < best.dist) best = { route: r, stop: s.stop, dist, wait };
    }
  }
  return best;
}

// Closest stop to a GPS position, so we don't have to ask "Which stop are you at?".
export function nearestStop(data, lat, lng) {
  let best = null;
  for (const s of data.stops) {
    const d = km({ lat, lng }, s);
    if (!best || d < best.km) best = { id: s.id, km: d };
  }
  return best;
}

// Pick a mode-specific answer when the person asked for one, else the soonest of anything.
export function directPreferMode(data, from, to, nowMin, mode) {
  const picked = mode ? direct(data, from, to, nowMin, mode) : [];
  return picked.length ? picked : direct(data, from, to, nowMin);
}
