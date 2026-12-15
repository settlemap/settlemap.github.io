// Weekday morning train time to Flinders Street, and the lines/routes serving each stop, from PTV's GTFS Schedule (CC BY 4.0).
import { csvLine } from './schools-near.mjs';

/** "08:05:00" -> seconds after midnight (GTFS allows hours past 24). */
export const secs = (t) => { const [h, m, s] = t.split(':').map(Number); return h * 3600 + m * 60 + (s || 0); };
export const hhmm = (s) => `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;

/** Station name as the suburb pages show it: one name for every platform, metro and V/Line alike. */
export const stationName = (n) => n.replace(/\s*\(.*\)$/, '').replace(/ Railway Station| Station.*$/i, ' Station');

/** CSV text -> array of objects keyed by header. */
export function rows(text) {
  const [head, ...lines] = text.replace(/^﻿/, '').trim().split(/\r?\n/);
  const h = csvLine(head);
  return lines.map((l) => { const r = csvLine(l), o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; });
}

/** The first Tuesday on or after `from` (YYYYMMDD) that no calendar_dates exception touches: a plain weekday. */
export function plainTuesday(calendar, dates, from) { return plainDay(calendar, dates, from, 2); }

/** The first date from `from` on weekday `dow` (0 Sunday … 6 Saturday) with no calendar exception: a normal week. */
export function plainDay(calendar, dates, from, dow) {
  const hit = new Set(dates.map((d) => d.date));
  const d = new Date(Date.UTC(+from.slice(0, 4), +from.slice(4, 6) - 1, +from.slice(6, 8)));
  for (let i = 0; i < 60; i++, d.setUTCDate(d.getUTCDate() + 1)) {
    const ymd = d.toISOString().slice(0, 10).replaceAll('-', '');
    if (d.getUTCDay() === dow && !hit.has(ymd)) return ymd;
  }
  return null;
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** service_ids running on ymd. */
export function servicesOn(calendar, dates, ymd) {
  const dn = DAYS[new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8))).getUTCDay()];
  const on = new Set(calendar.filter((c) => c[dn] === '1' && c.start_date <= ymd && c.end_date >= ymd).map((c) => c.service_id));
  for (const d of dates) if (d.date === ymd) (d.exception_type === '1' ? on.add(d.service_id) : on.delete(d.service_id));
  return on;
}

/**
 * Earliest arrival at `target` leaving `origin` at or after t0 (connection scan).
 * conns: [{trip, from, to, dep, arr}] sorted by dep. Changes need `change` seconds at the station.
 * -> {departs, arrives, changes} or null.
 */
export function earliest(conns, origin, target, t0, { change = 180, limit = 3 * 3600 } = {}) {
  const arr = new Map([[origin, t0]]), legs = new Map([[origin, 0]]), start = new Map();
  const onTrip = new Map(); // trip -> {legs, departs}
  for (const c of conns) {
    if (c.dep < t0) continue;
    if (c.dep > t0 + limit || c.dep >= (arr.get(target) ?? Infinity)) break;
    let ride = onTrip.get(c.trip);
    if (!ride) {
      const at = arr.get(c.from);
      if (at === undefined || at + (c.from === origin ? 0 : change) > c.dep) continue;
      ride = { legs: legs.get(c.from) + 1, departs: c.from === origin ? c.dep : start.get(c.from) };
      onTrip.set(c.trip, ride);
    }
    if (c.arr < (arr.get(c.to) ?? Infinity)) { arr.set(c.to, c.arr); legs.set(c.to, ride.legs); start.set(c.to, ride.departs); }
  }
  if (!arr.has(target) || origin === target) return null;
  return { departs: start.get(target), arrives: arr.get(target), changes: legs.get(target) - 1 };
}
