// Metro train lines for the disruptions page: each line's stations in order (with PTV's station code, which is
// what service alerts name) and its track, simplified. Reads an unzipped GTFS metro folder ("2").
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { rows } from './commute.mjs';
import { csvLine } from './schools-near.mjs';
import { plainStation, simplify } from './disruption.mjs';

async function* csv(file) {
  let h;
  for await (const l of createInterface({ input: createReadStream(file) })) {
    const r = csvLine(l.replace(/^﻿/, ''));
    if (!h) { h = Object.fromEntries(r.map((k, i) => [k, i])); continue; }
    yield (k) => r[h[k]];
  }
}
const r5 = (v) => +(+v).toFixed(5);

/** -> { name: { c, stations: [[code, name, lat, lng]], path: [[lng, lat]] } }, city end first. */
export async function buildLines(dir) {
  const routes = rows(await readFile(join(dir, 'routes.txt'), 'utf8'))
    .filter((r) => /^aus:vic:vic-02-[A-Z]+:$/.test(r.route_id) && !/replacement/i.test(r.route_short_name));
  const name = new Map(routes.map((r) => [r.route_id, r.route_short_name]));
  const colour = new Map(routes.map((r) => [r.route_id, /^[0-9A-F]{6}$/i.test(r.route_color || '') ? `#${r.route_color}` : null]));
  const trips = rows(await readFile(join(dir, 'trips.txt'), 'utf8')).filter((t) => name.has(t.route_id));
  const tripOf = new Map(trips.map((t) => [t.trip_id, t]));
  const stops = new Map(rows(await readFile(join(dir, 'stops.txt'), 'utf8')).map((r) => [r.stop_id, r]));
  // Pass 1: how many stops each trip makes; the longest trip per line shows every station.
  const count = new Map();
  for await (const g of csv(join(dir, 'stop_times.txt'))) { const t = g('trip_id'); if (tripOf.has(t)) count.set(t, (count.get(t) || 0) + 1); }
  const best = new Map();
  for (const [t, n] of count) { const r = tripOf.get(t).route_id; if (!best.has(r) || n > best.get(r)[1]) best.set(r, [t, n]); }
  const want = new Map([...best].map(([r, [t]]) => [t, r])), seq = new Map();
  for await (const g of csv(join(dir, 'stop_times.txt'))) { const t = g('trip_id'); if (want.has(t)) (seq.get(t) ?? seq.set(t, []).get(t)).push([+g('stop_sequence'), g('stop_id')]); }
  const shapeOf = new Map([...want].map(([t]) => [tripOf.get(t).shape_id, t])), pts = new Map();
  for await (const g of csv(join(dir, 'shapes.txt'))) { const s = g('shape_id'); if (shapeOf.has(s)) (pts.get(s) ?? pts.set(s, []).get(s)).push([+g('shape_pt_sequence'), r5(g('shape_pt_lon')), r5(g('shape_pt_lat'))]); }
  const out = {};
  for (const [t, r] of want) {
    let st = seq.get(t).sort((a, b) => a[0] - b[0]).map(([, id]) => stops.get(id)).filter(Boolean)
      .map((s) => [s.parent_station || s.stop_id, plainStation(s.stop_name), r5(s.stop_lat), r5(s.stop_lon)]);
    st = st.filter((s, i) => i === 0 || s[0] !== st[i - 1][0]);
    let path = simplify((pts.get(tripOf.get(t).shape_id) || []).sort((a, b) => a[0] - b[0]).map(([, x, y]) => [x, y]), 0.00015);
    // City end first, as PTV's line diagrams read.
    if (/flinders|southern cross|parliament|melbourne central|flagstaff/i.test(st[st.length - 1]?.[1] || '') && !/flinders|southern cross/i.test(st[0]?.[1] || '')) { st.reverse(); path.reverse(); }
    out[name.get(r)] = { c: colour.get(r), stations: st, path };
  }
  return out;
}
