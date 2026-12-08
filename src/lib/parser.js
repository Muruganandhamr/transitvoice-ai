// Intent + stop parsing. Pure functions, no browser APIs, easy to unit test.

export const norm = (s = '') =>
  s.toLowerCase().replace(/[.,!?'"]/g, ' ').replace(/\s+/g, ' ').trim();

// Tamil words we understand (romanised), mapped to what they mean.
export const TAMIL_LEXICON = {
  eppo: 'when', varum: 'will come', enga: 'where', entha: 'which',
  poga: 'to go', irundhu: 'from', aam: 'yes', ama: 'yes', sari: 'yes',
  illa: 'no', illai: 'no', venam: 'no', nyabagam: 'remind', nandri: 'thank you',
  eppadi: 'how', nadaimedai: 'platform'
};

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, irandu: 2, moonu: 3 };
const SKIP = new Set(['to', 'the', 'bus', 'next', 'when', 'from', 'for', 'at', 'in', 'near', 'train',
  'which', 'platform', 'how', 'do', 'go', 'get', 'me', 'remind', 'stops', 'away', 'is', 'my', 'i', 'said',
  'eppo', 'varum', 'enga', 'entha', 'poga', 'yes', 'no', 'illa', 'sari', 'please', 'will', 'can', 'what', 'time',
  'metro', 'local', 'reach', 'take', 'should', 'there', 'going', 'want', 'need', 'help', 'thanks', 'nandri', 'eppadi']);

export function lev(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
const sim = (a, b) => 1 - lev(a, b) / Math.max(a.length, b.length);

// Fuzzy-match stop names inside an utterance. Longest phrases claimed first.
// "T Nagar", "Thyagaraya Nagar", "t. nagar" all resolve to t-nagar.
// A phrase matching several stops equally (e.g. "adyar") is returned as ambiguous.
export function findStops(text, stops, threshold = 0.8) {
  const tokens = norm(text).split(' ').filter(Boolean);
  const claimed = Array(tokens.length).fill(false);
  const found = [];
  for (let size = 3; size >= 1; size--) {
    for (let i = 0; i + size <= tokens.length; i++) {
      if (claimed.slice(i, i + size).some(Boolean)) continue;
      const phrase = tokens.slice(i, i + size).join(' ');
      if (phrase.length < 3 || (size === 1 && SKIP.has(phrase))) continue;
      const scored = stops.map(s => ({
        id: s.id,
        score: Math.max(...[s.name.toLowerCase().replace(/\./g, ''), ...s.aliases].map(a => sim(phrase, a)))
      })).filter(x => x.score >= threshold).sort((a, b) => b.score - a.score);
      if (!scored.length) continue;
      const ids = scored.filter(x => x.score >= scored[0].score - 0.04).map(x => x.id);
      for (let k = i; k < i + size; k++) claimed[k] = true;
      found.push({ start: i, end: i + size, ids, score: scored[0].score });
    }
  }
  return { tokens, matches: found.sort((a, b) => a.start - b.start) };
}

const ORIGIN_BEFORE = new Set(['from', 'at', 'in', 'near']);
const DEST_BEFORE = new Set(['to', 'for', 'towards']);
const DEST_AFTER = new Set(['poga', 'pogum', 'poganum', 'kku']);
const ORIGIN_AFTER = new Set(['irundhu']);

export const isYes = t => /^(yes|yeah|yep|yup|ya|aam|aama|ama|sari|ok|okay|correct|right)\b/.test(t);
export const isNo = t => /^(no|nope|illa|illai|venam|wrong)\b/.test(t);

export function detectIntent(t) {
  if (/^(start over|cancel|reset|restart)\b/.test(t)) return 'reset';
  if (/^(thank you|thanks|thank u|nandri|super|ok thanks)\b/.test(t)) return 'thanks';
  if (/\b(what can (i|you) (say|ask|do)|help me|^help$|how does this work)\b/.test(t)) return 'help';
  if (/\b(remind|alert|stops? away|nyabagam)\b/.test(t)) return 'remind';
  if (/\b(platform|nadaimedai)\b/.test(t)) return 'platform';
  if (/\b(how (do|can|to) i (go|get|reach)|plan|route|eppadi)\b/.test(t)) return 'plan';
  return 'next'; // "when", "next", "eppo varum", "entha bus" all land here
}

export function parseStopsAway(t) {
  const m = t.match(/\b(\d|one|two|three|four|five|irandu|moonu)\b(?=.*\b(stop|stops)\b)/);
  if (!m) return 2;
  return Number(m[1]) || WORDS[m[1]] || 2;
}

// Which kind of vehicle the person asked for, if any ("next metro to Airport").
export function detectMode(t) {
  if (/\bmetro\b/.test(t)) return 'metro';
  if (/\b(train|local|railway|rail)\b/.test(t)) return 'train';
  if (/\bbus\b/.test(t)) return 'bus';
  return null;
}

// Full parse: intent + which stop is the origin / destination (if marked).
export function parseUtterance(text, stops) {
  const t = norm(text);
  const { tokens, matches } = findStops(t, stops);
  const out = { text: t, intent: detectIntent(t), mode: detectMode(t), origin: null, destination: null, unmarked: [], matches };
  for (const m of matches) {
    const before = tokens[m.start - 1], before2 = tokens[m.start - 2], after = tokens[m.end];
    const value = m.ids.length === 1 ? m.ids[0] : m.ids; // array = ambiguous
    if (ORIGIN_BEFORE.has(before) || ORIGIN_BEFORE.has(before2) || ORIGIN_AFTER.has(after)) out.origin = value;
    else if (DEST_BEFORE.has(before) || DEST_BEFORE.has(before2) || DEST_AFTER.has(after)) out.destination = value;
    else out.unmarked.push(value);
  }
  // Unmarked stops: first one fills destination, then origin.
  for (const v of out.unmarked) {
    if (!out.destination) out.destination = v;
    else if (!out.origin) out.origin = v;
  }
  return out;
}
