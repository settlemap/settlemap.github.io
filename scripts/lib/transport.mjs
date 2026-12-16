// Public transport near a suburb's centre, from PTV's GTFS Schedule (Department of Transport and Planning, CC BY 4.0).
import { inOutline } from '../../public/lib/in-outline.js';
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
export { inOutline };

export function transportAnswer(at, stops, outline = null) {
  const near = (list, r) => (list || []).map((s) => ({ s, d: km(at, [s[1], s[2]]) })).filter((x) => x.d <= r).sort((a, b) => a.d - b.d);
  const one = ({ s, d }) => ({ name: s[0], km: Math.round(d * 10) / 10, at: [s[1], s[2]] });
  const tram = near(stops.tram, 1), bus = near(stops.bus, 1);
  // Stations: every one inside the suburb, and those within 1.5 km of its centre, nearest first.
  const train = (stops.train || []).map((s) => ({ s, d: km(at, [s[1], s[2]]), in: inOutline(outline, [s[1], s[2]]) })).filter((x) => x.d <= 1.5 || x.in).sort((a, b) => a.d - b.d);
  // For the map: every stop inside the suburb as well as those within 1 km of its centre, so a large suburb
  // shows the stops at its edges too. The counts above stay "within 1 km" for the transport card.
  const wide = (list) => (list || []).map((s) => ({ s, d: km(at, [s[1], s[2]]) })).filter((x) => x.d <= 1 || inOutline(outline, [x.s[1], x.s[2]])).sort((a, b) => a.d - b.d);
  const tramMap = outline ? wide(stops.tram) : tram, busMap = outline ? wide(stops.bus) : bus;
  // Nearest stop with a timetabled route: some listed stops have no service in the timetable.
  const short = (rs) => [...new Set((rs || []).map((r) => r.split('|')[0]))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const served = (list) => { const x = list.find(({ s }) => s[3]?.length) || list[0]; return x ? { ...one(x), routes: short(x.s[3]) } : null; };
  // Every tram and bus stop in range, for the map: [name, lat, lng, km, routes]. 400 covers the largest suburbs (the CBD).
  // Tram stops add a 1 when the platform is level (step-free).
  const level = new Set(stops.level || []), flat = (s) => level.has(`${s[1].toFixed(4)}|${s[2].toFixed(4)}`);
  const all = (list, kind) => list.slice(0, 400).map(({ s, d }) => [s[0], s[1], s[2], Math.round(d * 10) / 10, s[3] || [], ...(kind === 'tram' && flat(s) ? [1] : [])]);
  // Every station inside the suburb (the CBD has a dozen), then the nearest outside it, up to 12 in all.
  const trains = [...train.filter((x) => x.in), ...train.filter((x) => !x.in).slice(0, 3)].sort((a, b) => a.d - b.d).slice(0, 12);
  // Details of every route at those stops (where it runs, how often, first and last), for the popups.
  const routes = {};
  if (stops.routes) {
    const add = (kind, names) => { for (const n of names || []) { const k = `${kind}:${n}`; if (stops.routes[k]) routes[k] = stops.routes[k]; } };
    trains.forEach(({ s }) => add('train', s[3])); tramMap.slice(0, 400).forEach(({ s }) => add('tram', s[3])); busMap.slice(0, 400).forEach(({ s }) => add('bus', s[3]));
    // A train line's times at one station, not across the whole line: a station inside the suburb first, then the
    // one where the line runs most often (East Richmond sees one Belgrave train a day, Richmond all of them), then
    // the nearest.
    const gap = (v) => v?.every || v?.pk || 999;
    for (const k of Object.keys(routes).filter((x) => x.startsWith('train:'))) {
      const line = k.slice(6);
      const st = trains.filter(({ s }) => stops.stationSvc?.[s[0]]?.[line])
        .sort((a, b) => (b.in ? 1 : 0) - (a.in ? 1 : 0) || gap(stops.stationSvc[a.s[0]][line]) - gap(stops.stationSvc[b.s[0]][line]) || a.d - b.d)[0];
      if (st) routes[k] = [{ ...routes[k][0], ...stops.stationSvc[st.s[0]][line], at: st.s[0] }];
      // No weekday train of this line stops at any station here (Pakenham trains now run through the Metro Tunnel,
      // not Richmond): its whole-line times would mislead, so it is left out.
      else if (stops.stationSvc) delete routes[k];
    }
  }
  return {
    train: trains.map((x) => ({ ...one(x), lines: x.s[3] || [], ...(x.in ? { in: true } : {}) })),
    tram: { stops: tram.length, level: tram.filter(({ s }) => flat(s)).length, nearest: served(tram), all: all(tramMap, 'tram') },
    bus: { stops: bus.length, nearest: served(bus), all: all(busMap) },
    routes, routesDay: stops.routesDay || null,
    radiusKm: { train: 1.5, tram: 1, bus: 1 }, commute: commuteFrom(at, stops, outline), source: 'ptv-gtfs',
  };
}

/** Morning train to the city from a station inside the suburb, else the nearest one within 15 km. */
// A station inside the suburb comes first: Richmond's ride starts at Richmond, not at East Richmond next door.
function commuteFrom(at, stops, outline = null) {
  const c = stops.commute;
  if (!c) return null;
  // Flinders Street itself is in the suburb: there is no ride to the city to speak of.
  if (outline && (stops.train || []).some((s) => s[0] === c.to && inOutline(outline, [s[1], s[2]]))) return null;
  // Of several stations inside the suburb, the quickest ride.
  const x = (stops.train || []).filter((s) => c.stations[s[0]]).map((s) => ({ s, d: km(at, [s[1], s[2]]), in: inOutline(outline, [s[1], s[2]]) }))
    .filter((x) => x.d <= 15 || x.in).sort((a, b) => (b.in ? 1 : 0) - (a.in ? 1 : 0) || (a.in ? c.stations[a.s[0]][0] - c.stations[b.s[0]][0] : 0) || a.d - b.d)[0];
  if (!x) return null;
  const [minutes, departs, changes] = c.stations[x.s[0]];
  return { from: x.s[0], km: Math.round(x.d * 10) / 10, minutes, departs: hhmm(departs), changes, to: c.to, day: c.day };
}

/**
 * One route's weekday service from its trips' first departures (seconds) on a plain Tuesday:
 * trips [{ dir, dep }] -> { first, last, every } where every is the minutes between trips from 10:00 to 15:00
 * in the busier direction (null when fewer than two run then), first and last as HH:MM; pk and ev the same for
 * 7–9 am and 7–10 pm.
 */
/**
 * The busiest of several days of one kind: lists { tue0: [...], tue1: [...], ... } and prefix 'tue' -> the
 * longest list (its normal timetable, not a night of works), or [] when none ran.
 */
/**
 * A route's long name without PTV's dated notes ("… via Narre Warren (until 14 Novmeber 2026)", "(From 25 October
 * 2026)"): they go stale as soon as the date passes, and the timetable itself says whether the route runs.
 */
export function routeName(n) {
  return String(n || '').replace(/\s*\([^)]*\b(?:until|from)\b[^)]*\d{4}\)/gi, '').trim();
}

export function busiest(lists, prefix) {
  let best = [];
  for (const [k, v] of Object.entries(lists)) if (k.startsWith(prefix) && /\d$/.test(k) && v.length > best.length) best = v;
  return best;
}

export function routeService(trips) {
  if (!trips.length) return null;
  // PTV files some trips twice, under two services that both run that day: count each departure once.
  const seen = new Set(); trips = trips.filter((t) => { const k = `${t.dir}|${t.dep}`; return !seen.has(k) && seen.add(k); });
  const deps = trips.map((t) => t.dep);
  // Minutes between trips in the busier direction over [from, to) hours; null when fewer than two run.
  const every = (from, to) => {
    const byDir = new Map();
    for (const t of trips) if (t.dep >= from * 3600 && t.dep < to * 3600) byDir.set(t.dir, (byDir.get(t.dir) || 0) + 1);
    const n = Math.max(0, ...byDir.values());
    return n >= 2 ? Math.round(((to - from) * 60) / n) : null;
  };
  // First: the earliest from 4 am, so a Saturday's Night Network trips (Friday night, after midnight) do not read
  // as the day's first service.
  const day = deps.filter((d) => d >= 4 * 3600);
  return { first: hhmm(Math.min(...(day.length ? day : deps))), last: hhmm(Math.max(...deps)), every: every(10, 15), pk: every(7, 9), ev: every(19, 22) };
}
