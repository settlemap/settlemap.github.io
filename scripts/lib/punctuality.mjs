// Train and tram punctuality from Transport Victoria's GTFS Realtime trip updates, sampled every update run.
// Each sample counts the trips running at that moment and how many are late, the way PTV's own figures do:
// a train is late at 5 minutes (on time = within 4:59), a tram at 6 (within 5:59). A trip is counted once
// per sample, so a long trip weighs a little more than a short one; the page says "checked every 15 minutes".
// Days are kept for KEEP days and summed per line, split into weekday peaks and the rest.

export const KEEP = 28;
const LATE = { train: 300, tram: 360 };
// Weekday 7–9 am and 4–7 pm, Melbourne time.
export const isPeak = (dow, hour) => dow >= 1 && dow <= 5 && ((hour >= 7 && hour < 9) || (hour >= 16 && hour < 19));

/** Melbourne date (YYYY-MM-DD), weekday 0–6 and hour for an epoch in ms. */
export function melbNow(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), hour: +p.hour % 24 };
}

/**
 * Decoded trip-update entities -> { key: [running, late, cancelled] }. keyOf(routeId) gives 'train:Mernda' or
 * 'tram:86' (null skips the route). A trip is running once its first update is past its first stop: trips that
 * haven't left yet carry a delay of 0 and would make every line look on time. Cancelled trips count apart.
 */
export function sample(entities, kind, keyOf) {
  const out = {};
  for (const e of entities || []) {
    const tu = e.tripUpdate, key = tu && keyOf(tu.trip?.routeId);
    if (!key) continue;
    const c = (out[key] ??= [0, 0, 0]);
    const rel = tu.trip?.scheduleRelationship;
    if (rel === 3 || rel === 'CANCELED') { c[2]++; continue; }
    const s = tu.stopTimeUpdate?.[0], delay = s?.arrival?.delay ?? s?.departure?.delay;
    if (delay == null || !(s.stopSequence > 1)) continue;
    c[0]++; if (delay >= LATE[kind]) c[1]++;
  }
  for (const k of Object.keys(out)) if (!out[k][0] && !out[k][2]) delete out[k];
  return out;
}

/** Adds one sample into store.days[day][key][band] (band 'p' peak or 'o' other) and drops days older than KEEP. */
export function addSample(store, { day, peak }, counts) {
  const days = (store.days ??= {}), d = (days[day] ??= {}), band = peak ? 'p' : 'o';
  for (const [k, v] of Object.entries(counts)) {
    const x = ((d[k] ??= {})[band] ??= [0, 0, 0]);
    for (let i = 0; i < 3; i++) x[i] += v[i];
  }
  const keep = Object.keys(days).sort().slice(-KEEP);
  for (const k of Object.keys(days)) if (!keep.includes(k)) delete days[k];
  return store;
}

/**
 * store.days -> { key: { n, on, pk, cancel, days } }: on = share on time over all samples (0–100), pk = the same
 * at weekday peaks (null with fewer than 30 peak samples), cancel = cancelled share of trips seen, days = days
 * with any sample for that line.
 */
export function summary(days) {
  const sum = {};
  for (const d of Object.values(days || {})) for (const [k, b] of Object.entries(d)) {
    const s = (sum[k] ??= { all: [0, 0, 0], p: [0, 0, 0], days: 0 }); s.days++;
    for (const band of ['p', 'o']) for (let i = 0; i < 3; i++) { s.all[i] += b[band]?.[i] || 0; if (band === 'p') s.p[i] += b.p?.[i] || 0; }
  }
  const pct = (late, n) => Math.round(100 * (1 - late / n));
  const out = {};
  for (const [k, s] of Object.entries(sum)) {
    if (!s.all[0]) continue;
    out[k] = { n: s.all[0], on: pct(s.all[1], s.all[0]), pk: s.p[0] >= 30 ? pct(s.p[1], s.p[0]) : null,
      cancel: Math.round((1000 * s.all[2]) / (s.all[0] + s.all[2])) / 10, days: s.days };
  }
  return out;
}

/** GTFS-R route id -> 'tram:86' for trams, or the train line from the static timetable's map (rid). */
export function routeKey(rid, trainNames) {
  const m = /^aus:vic:vic-0([23])-([^:]+):$/.exec(rid || '');
  if (!m) return null;
  if (m[1] === '3') return /^\d+[a-z]?$/i.test(m[2]) ? `tram:${m[2]}` : null;
  return trainNames?.[rid] ? `train:${trainNames[rid]}` : null;
}
