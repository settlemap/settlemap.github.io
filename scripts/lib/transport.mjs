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
  const served = (list) => { const x = list.find(({ s }) => s[3]?.length) || list[0]; return x ? { ...one(x), routes: x.s[3] || [] } : null; };
  return {
    train: train.slice(0, 3).map((x) => ({ ...one(x), lines: x.s[3] || [] })),
    tram: { stops: tram.length, nearest: served(tram) },
    bus: { stops: bus.length, nearest: served(bus) },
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
