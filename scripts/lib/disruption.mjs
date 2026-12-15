// Train disruptions in plain words: which stretch of a line an alert covers (from which station to which), what
// kind of change it is, and the line drawn simply. Shared by scripts/lines-vic.mjs, scripts/disruptions-vic.mjs
// and their tests.

/** Station name as people say it: "Flinders Street Station" -> "Flinders Street". */
export const plainStation = (s) => String(s || '').replace(/\s+(railway\s+)?station\b.*$/i, '').replace(/\s*\(.*\)\s*$/, '').trim();
const norm = (s) => plainStation(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Ramer-Douglas-Peucker on [lng, lat] points: keeps the line's shape with far fewer points. */
export function simplify(pts, tol = 0.0002) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1e-12;
    let best = -1, far = 0;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > far) { far = d; best = i; }
    }
    if (far > tol) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Index of the station named in text on this line, or -1. Longest name first, so "North Melbourne" beats "Melbourne". */
export function findStation(text, stations) {
  const t = ` ${norm(text)} `;
  let hit = -1, len = 0;
  stations.forEach((s, i) => { const n = norm(s.n); if (n && n.length > len && t.includes(` ${n} `)) { hit = i; len = n.length; } });
  return hit;
}

// "between North Melbourne and Newport", "from Newport to Werribee", "Moorabbin and Frankston".
const PAIRS = [/\bbetween\s+(.+?)\s+and\s+(.+?)(?:\s+(?:stations?|from|until|on|due|this|tonight|each)\b|[,.;:()]|$)/i,
  /\bfrom\s+(.+?)\s+to\s+(.+?)(?:\s+(?:stations?|from|until|on|due|this|tonight|each)\b|[,.;:()]|$)/i];

/**
 * Which stretch of the line an alert covers: { a, b, how } as indexes into stations (a <= b), how saying where it
 * came from: 'stops' (PTV listed the stations), 'title' (named in the headline) or 'one' (a single station).
 * null when the alert names no station on this line: then it is about the whole line, and we say so rather than guess.
 */
export function span({ title = '', stops = [] }, stations) {
  const idx = [...new Set(stops)].map((c) => stations.findIndex((s) => s.c === c)).filter((i) => i >= 0);
  for (const re of PAIRS) {
    const m = title.match(re);
    if (!m) continue;
    const i = findStation(m[1], stations), j = findStation(m[2], stations);
    if (i >= 0 && j >= 0 && i !== j) return { a: Math.min(i, j), b: Math.max(i, j), how: 'title' };
  }
  if (idx.length > 1) return { a: Math.min(...idx), b: Math.max(...idx), how: 'stops' };
  const one = idx.length ? idx[0] : findStation(title, stations);
  return one >= 0 ? { a: one, b: one, how: 'one' } : null;
}

/** What kind of change, from PTV's own headline words: bus (buses replace trains), delay, cancel, works, station, other. */
export function kindOf(title = '') {
  const t = title.toLowerCase();
  if (/buses?\s+replac|replacement bus|coaches?\s+replac/.test(t)) return 'bus';
  if (/\bdelay|running late|suspended|no trains|not running/.test(t)) return /suspended|no trains|not running/.test(t) ? 'stop' : 'delay';
  if (/cancel|altered|reduced/.test(t)) return 'cancel';
  if (/car park|car space|parkiteer|bike cage|lift|escalator|toilet|entrance|ramp|footbridge|access|platform/.test(t)) return 'station';
  if (/works|maintenance|upgrade/.test(t)) return 'works';
  return 'other';
}

const text = (t) => t?.translation?.find((x) => !x.language || /^en/i.test(x.language))?.text?.trim() || t?.translation?.[0]?.text?.trim() || '';
// Replacement-bus route ids (vic-02-WER-R) belong to the line they replace.
const mainRid = (rid) => String(rid || '').replace(/^(aus:vic:vic-02-[A-Z]+)-R:$/, '$1:');

/**
 * Service-alert entities -> the disruptions on now or starting within `ahead` seconds, in PTV's own words plus
 * what we can read from them: kind, lines, and on train lines the stretch from station to station.
 * rid maps train route ids to line names; lines is lines-vic.json's lines.
 */
export function disruptions(entities, nowSec, { rid = {}, lines = {}, ahead = 2 * 86400 } = {}) {
  const out = [];
  for (const e of entities || []) {
    const a = e.alert;
    if (!a) continue;
    const per = (a.activePeriod || []).map((p) => [+p.start || 0, +p.end || 0]);
    const win = per.find(([s, f]) => s <= nowSec + ahead && (!f || f >= nowSec));
    if (per.length && !win) continue;
    // Began months ago with no end: a new normal (a stop moved), not a disruption.
    if (win && win[0] && !win[1] && nowSec - win[0] > 120 * 86400) continue;
    const title = text(a.headerText);
    if (!title) continue;
    const ie = a.informedEntity || [], keys = new Set(), stops = new Set();
    for (const x of ie) {
      const m = /^aus:vic:vic-0([23])-([^:]+):$/.exec(mainRid(x.routeId));
      if (m?.[1] === '2' && rid[mainRid(x.routeId)]) keys.add(`train:${rid[mainRid(x.routeId)]}`);
      else if (m?.[1] === '3' && /^\d+[a-z]?$/i.test(m[2])) keys.add(`tram:${m[2]}`);
      if (x.stopId) stops.add(x.stopId);
    }
    if (!keys.size) continue;
    const spans = {};
    for (const k of keys) {
      const l = k.startsWith('train:') && lines[k.slice(6)];
      if (!l) continue;
      const sp = span({ title, stops: [...stops] }, l.stations.map(([c, n]) => ({ c, n })));
      if (sp) spans[k.slice(6)] = sp;
    }
    const desc = text(a.descriptionText);
    out.push({ id: String(e.id), lines: [...keys].sort(), kind: kindOf(title), title, desc, hours: dailyHours(desc), start: win?.[0] ? new Date(win[0] * 1000).toISOString() : null,
      end: win?.[1] ? new Date(win[1] * 1000).toISOString() : null, now: !win || win[0] <= nowSec, spans, link: text(a.url) || 'https://www.ptv.vic.gov.au/disruptions/' });
  }
  // On now before coming up; then by how much of the network it hits.
  return out.sort((x, y) => Number(y.now) - Number(x.now) || ({ stop: 0, bus: 1, delay: 2, cancel: 3, works: 4, other: 5, station: 6 }[x.kind] - { stop: 0, bus: 1, delay: 2, cancel: 3, works: 4, other: 5, station: 6 }[y.kind]) || (x.start || '').localeCompare(y.start || ''));
}

const clock = (s) => {
  const m = /^(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)$/i.exec(s.trim());
  if (!m) return null;
  return ((+m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + (+m[2] || 0);
};
/**
 * Works that run only part of each day, as PTV writes them: "7.45pm to last service each night" -> { from: 1185,
 * to: null } in minutes after midnight (to null = last service, about 1am). PTV's active period covers the whole
 * span, so without this a nightly closure reads as on all day. null when the notice gives no daily hours.
 */
export function dailyHours(desc = '') {
  const m = /(\d{1,2}(?:[.:]\d{2})?\s*[ap]m)\s+(?:to|until|-|–)\s+(last service|\d{1,2}(?:[.:]\d{2})?\s*[ap]m)\s+(?:each|every)\s+(?:night|evening|day)/i.exec(desc);
  if (!m) return null;
  const from = clock(m[1]), to = /last/i.test(m[2]) ? null : clock(m[2]);
  return from == null ? null : { from, to };
}
