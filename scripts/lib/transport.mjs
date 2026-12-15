// Public transport near a suburb's centre, from PTV's GTFS Schedule (Department of Transport and Planning, CC BY 4.0).
import { km } from '../../public/lib/labels.js';
import { csvLine } from './schools-near.mjs';
import { hhmm } from './commute.mjs';

// GTFS folder -> our kind. 1 regional train, 2 metro train, 3 tram, 4 metro bus, 6 regional bus.
export const MODE = { 1: 'train', 2: 'train', 3: 'tram', 4: 'bus', 6: 'bus' };

/** stops.txt text -> [[name, lat, lng]], stations folded to one entry per name (platforms share it). */
export function parseStops(text, kind) {
  const [head, ...lines] = text.replace(/^﻿/, '').trim().split(/\r?\n/);
  const c = csvLine(head), iN = c.indexOf('stop_name'), iLa = c.indexOf('stop_lat'), iLo = c.indexOf('stop_lon');
  const seen = new Map();
  for (const r of lines.map(csvLine)) {
    let name = r[iN]?.trim(); const lat = +r[iLa], lng = +r[iLo];
    if (!name || !lat || !lng) continue;
    if (kind === 'train') {
      // Train feeds also list rail-replacement and coach stops on streets: only stations count.
      if (/replacement|bus stop/i.test(name)) continue;
      name = name.replace(/\s*\(.*\)$/, '').replace(/ Railway Station| Station.*$/i, ' Station');
      if (!/ Station$/.test(name)) continue;
    }
    const k = kind === 'train' ? name : `${name}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
    if (!seen.has(k)) seen.set(k, [name, +lat.toFixed(5), +lng.toFixed(5)]);
  }
  return [...seen.values()];
}

/**
 * stops: { train, tram, bus } lists of [name, lat, lng, lines?], and optionally
 * commute: { day, to, stations: { name: [minutes, departsSecs, changes] } } from the timetable.
 */
export function transportAnswer(at, stops) {
  const near = (list, r) => (list || []).map((s) => ({ s, d: km(at, [s[1], s[2]]) })).filter((x) => x.d <= r).sort((a, b) => a.d - b.d);
  const one = ({ s, d }) => ({ name: s[0], km: Math.round(d * 10) / 10, at: [s[1], s[2]] });
  const train = near(stops.train, 1.5), tram = near(stops.tram, 1), bus = near(stops.bus, 1);
  // Nearest stop with a timetabled route: some listed stops have no service in the timetable.
  const short = (rs) => [...new Set((rs || []).map((r) => r.split('|')[0]))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const served = (list) => { const x = list.find(({ s }) => s[3]?.length) || list[0]; return x ? { ...one(x), routes: short(x.s[3]) } : null; };
  // Every tram and bus stop in range, for the map: [name, lat, lng, km, routes]. 80 covers the busiest suburbs.
  const all = (list) => list.slice(0, 80).map(({ s, d }) => [s[0], s[1], s[2], Math.round(d * 10) / 10, s[3] || []]);
  const trains = train.slice(0, 3);
  // Details of every route at those stops (where it runs, how often, first and last), for the popups.
  const routes = {};
  if (stops.routes) {
    const add = (kind, names) => { for (const n of names || []) { const k = `${kind}:${n}`; if (stops.routes[k]) routes[k] = stops.routes[k]; } };
    trains.forEach(({ s }) => add('train', s[3])); tram.slice(0, 80).forEach(({ s }) => add('tram', s[3])); bus.slice(0, 80).forEach(({ s }) => add('bus', s[3]));
  }
  return {
    train: trains.map((x) => ({ ...one(x), lines: x.s[3] || [] })),
    tram: { stops: tram.length, nearest: served(tram), all: all(tram) },
    bus: { stops: bus.length, nearest: served(bus), all: all(bus) },
    routes, routesDay: stops.routesDay || null,
    radiusKm: { train: 1.5, tram: 1, bus: 1 }, commute: commuteFrom(at, stops), source: 'ptv-gtfs',
  };
}

/** Morning train to the city from the nearest station (within 15 km) that has one. */
function commuteFrom(at, stops) {
  const c = stops.commute;
  if (!c) return null;
  const x = (stops.train || []).filter((s) => c.stations[s[0]]).map((s) => ({ s, d: km(at, [s[1], s[2]]) })).filter((x) => x.d <= 15).sort((a, b) => a.d - b.d)[0];
  if (!x) return null;
  const [minutes, departs, changes] = c.stations[x.s[0]];
  return { from: x.s[0], km: Math.round(x.d * 10) / 10, minutes, departs: hhmm(departs), changes, to: c.to, day: c.day };
}

/**
 * One route's weekday service from its trips' first departures (seconds) on a plain Tuesday:
 * trips [{ dir, dep }] -> { first, last, every } where every is the minutes between trips from 10:00 to 15:00
 * in the busier direction (null when fewer than two run then), first and last as HH:MM.
 */
export function routeService(trips) {
  if (!trips.length) return null;
  // PTV files some trips twice, under two services that both run that day: count each departure once.
  const seen = new Set(); trips = trips.filter((t) => { const k = `${t.dir}|${t.dep}`; return !seen.has(k) && seen.add(k); });
  const deps = trips.map((t) => t.dep), byDir = new Map();
  for (const t of trips) if (t.dep >= 10 * 3600 && t.dep < 15 * 3600) byDir.set(t.dir, (byDir.get(t.dir) || 0) + 1);
  const n = Math.max(0, ...byDir.values());
  return { first: hhmm(Math.min(...deps)), last: hhmm(Math.max(...deps)), every: n >= 2 ? Math.round(300 / n) : null };
}
