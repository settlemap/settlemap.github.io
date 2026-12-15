// Train and tram punctuality from Transport Victoria's GTFS Realtime trip updates, sampled every update run.
// Each sample counts the trips running at that moment and how many are late, the way PTV's own figures do:
// a train is late at 5 minutes (on time = within 4:59), a tram at 6 (within 5:59). A trip is counted once
// per sample, so a long trip weighs a little more than a short one; the page says "checked every 15 minutes".
// Samples go into four times of week (weekday morning peak, weekday evening peak, the rest of the weekday,
// the weekend). Days are kept for KEEP days; each month's totals are kept for MONTHS months, so a line's summer
// can be set against its winter. Nobody has to take PTV's word for it: this is our own count from the live feed.

export const KEEP = 28;
export const MONTHS = 24;
// PTV counts a bus as on time up to 5:59 late, like a tram. A bus delay over an hour is a broken prediction
// in the bus feed far more often than a real one, so it is left out rather than counted late.
const LATE = { train: 300, tram: 360, bus: 360 };
export const MAX_DELAY = { bus: 3600 };
// How late, in minutes, as a histogram instead of every trip: [≤1, ≤3, ≤5, ≤10, ≤20, more]. Enough to read off
// a reliability buffer ("9 times in 10, no more than 5 min late", the measure TfL and the US FHWA use) while the
// file stays the same size however many trips are counted. Early running counts in the first bucket.
export const EDGES = [1, 3, 5, 10, 20];
const bucket = (sec) => { const m = sec / 60, i = EDGES.findIndex((e) => m <= e); return i < 0 ? EDGES.length : i; };
const blank = () => [0, 0, 0, 0, 0, 0, 0, 0, 0];
// Weekday 7–9 am and 4–7 pm, Melbourne time.
export const isPeak = (dow, hour) => dow >= 1 && dow <= 5 && ((hour >= 7 && hour < 9) || (hour >= 16 && hour < 19));
/** Time of week: 'am' (weekday 7–9), 'pm' (weekday 16–19), 'wd' (other weekday hours) or 'we' (Saturday, Sunday). */
export const bandOf = (dow, hour) => (dow === 0 || dow === 6 ? 'we' : hour >= 7 && hour < 9 ? 'am' : hour >= 16 && hour < 19 ? 'pm' : 'wd');
export const BANDS = ['am', 'pm', 'wd', 'we'];

/** Melbourne date (YYYY-MM-DD), weekday 0–6 and hour for an epoch in ms. */
export function melbNow(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, dow: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), hour: +p.hour % 24 };
}

/**
 * Decoded trip-update entities -> { key: [running, late, cancelled, ...6 delay buckets] }. keyOf(routeId) gives 'train:Mernda' or
 * 'tram:86' (null skips the route). A trip is running once its first update is past its first stop: trips that
 * haven't left yet carry a delay of 0 and would make every line look on time. Cancelled trips count apart.
 * odd, when given, collects [key, minutes, tripId] for trips over 20 minutes late, so big figures can be checked.
 */
export function sample(entities, kind, keyOf, odd = null) {
  const out = {};
  for (const e of entities || []) {
    const tu = e.tripUpdate, key = tu && keyOf(tu.trip?.routeId, tu.trip?.tripId);
    if (!key) continue;
    const c = (out[key] ??= blank());
    const rel = tu.trip?.scheduleRelationship;
    if (rel === 3 || rel === 'CANCELED') { c[2]++; continue; }
    const s = tu.stopTimeUpdate?.[0], delay = s?.arrival?.delay ?? s?.departure?.delay;
    if (delay == null || !(s.stopSequence > 1) || Math.abs(delay) > (MAX_DELAY[kind] ?? Infinity)) continue;
    c[0]++; if (delay >= LATE[kind]) c[1]++; c[3 + bucket(delay)]++;
    if (odd && delay > 1200) odd.push([key, Math.round(delay / 60), tu.trip?.tripId || '']);
  }
  for (const k of Object.keys(out)) if (!out[k][0] && !out[k][2]) delete out[k];
  return out;
}

/** Adds one sample into store.days[day][key][band] and store.months[YYYY-MM][key]; drops old days and months. */
export function addSample(store, { day, band }, counts) {
  const days = (store.days ??= {}), d = (days[day] ??= {}), months = (store.months ??= {}), m = (months[day.slice(0, 7)] ??= {});
  for (const [k, v] of Object.entries(counts)) {
    // Days keep the histogram; months only the three counts, so two years of months stay small.
    const x = ((d[k] ??= {})[band] ??= blank()), y = (m[k] ??= [0, 0, 0]);
    for (let i = 0; i < x.length; i++) x[i] += v[i] || 0;
    for (let i = 0; i < 3; i++) y[i] += v[i] || 0;
  }
  const keepM = Object.keys(months).sort().slice(-MONTHS);
  for (const k of Object.keys(months)) if (!keepM.includes(k)) delete months[k];
  const keep = Object.keys(days).sort().slice(-KEEP);
  for (const k of Object.keys(days)) if (!keep.includes(k)) delete days[k];
  return store;
}

const pct = (late, n) => Math.round(100 * (1 - late / n));
/** Histogram buckets -> the smallest edge (minutes) that 90% of trips are within, or null past the last edge. */
export function p90(h) {
  const n = h.reduce((a, b) => a + b, 0);
  if (!n) return undefined;
  let c = 0;
  for (let i = 0; i < h.length; i++) { c += h[i]; if (c >= 0.9 * n) return EDGES[i] ?? null; }
  return null;
}
// A share needs this many running trips counted before it is shown: fewer swing too much on one bad day.
export const MIN_N = 30;

/**
 * store -> { key: { n, on, p90, cancel, days, bands: { am: { on, p90 }, pm, wd, we }, months: { 'YYYY-MM': on } } }:
 * on = share of running trips on time over the last KEEP days (0–100); p90 = minutes late that 9 trips in 10
 * stay within (null: more than the last edge); each band the same for that time of week (null under MIN_N);
 * cancel = cancelled share of trips seen (%); months only those with MIN_N or more.
 */
export function summary(store) {
  const sum = {};
  for (const d of Object.values(store?.days || {})) for (const [k, b] of Object.entries(d)) {
    const s = (sum[k] ??= { all: blank(), b: {}, days: 0 }); s.days++;
    for (const band of BANDS) {
      const v = b[band]; if (!v) continue;
      const t = (s.b[band] ??= blank());
      for (let i = 0; i < t.length; i++) { t[i] += v[i] || 0; s.all[i] += v[i] || 0; }
    }
  }
  const out = {};
  for (const [k, s] of Object.entries(sum)) {
    if (!s.all[0]) continue;
    const bands = Object.fromEntries(BANDS.map((b) => [b, s.b[b]?.[0] >= MIN_N ? { on: pct(s.b[b][1], s.b[b][0]), p90: p90(s.b[b].slice(3)) ?? null } : null]));
    const months = {};
    for (const [mo, m] of Object.entries(store.months || {})) if (m[k]?.[0] >= MIN_N) months[mo] = pct(m[k][1], m[k][0]);
    out[k] = { n: s.all[0], on: pct(s.all[1], s.all[0]), p90: s.all[0] >= MIN_N ? p90(s.all.slice(3)) ?? null : undefined, cancel: Math.round((1000 * s.all[2]) / (s.all[0] + s.all[2])) / 10, days: s.days, bands, months };
  }
  return out;
}

/**
 * GTFS-R route id -> 'tram:86' for trams, the train line from the static timetable's map (rid), or for buses
 * 'bus:903' from the trip id ('18-903--1-MF7-…'): the bus feed's route ids ('vic:18903:_:H:aus') don't match the
 * timetable's. Only Melbourne's numbered routes (all-digit ids); regional towns reuse route numbers.
 */
export function routeKey(rid, trainNames, tripId) {
  const b = /^vic:\d{4,6}:/.test(rid || '') && /^\d{1,2}-(\d{1,4})-/.exec(tripId || '');
  if (b) return `bus:${b[1]}`;
  const m = /^aus:vic:vic-0([23])-([^:]+):$/.exec(rid || '');
  if (!m) return null;
  if (m[1] === '3') return /^\d+[a-z]?$/i.test(m[2]) ? `tram:${m[2]}` : null;
  return trainNames?.[rid] ? `train:${trainNames[rid]}` : null;
}

/** Keeps the last `max` trips seen over 20 minutes late, stamped with the sample time, newest last. */
export function addOdd(store, at, odd, max = 300) {
  const list = (store.odd ??= []);
  for (const o of odd) list.push([at, ...o]);
  if (list.length > max) list.splice(0, list.length - max);
  return store;
}
