// "Arrive by 9 am" from every Victorian suburb to a short list of places people commute to
// (content/commute-destinations.json), by public transport on one plain weekday: trains, trams and buses together,
// with walks of up to 300 m between stops and up to 1.2 km at each end. Reads PTV's GTFS Schedule
// (CC BY 4.0; GTFS_ZIP=data/gtfs.zip reuses a download) and writes data/commute-vic.json:
// { day, arriveBy, dests: [{ id, en, zh, at }], suburbs: { id: [[minutes, leave, kind, route, legs] | null per dest] } }.
// Monthly, with transport.mjs.
import { readFile, readdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeBoth } from './lib/derived.mjs';
import { MODE } from './lib/transport.mjs';
import { rows, secs, hhmm, plainDay, servicesOn } from './lib/commute.mjs';
import { csvLine } from './lib/schools-near.mjs';
import { reverseScan, bestFrom, nearPairs, kmBetween, walkSecs } from './lib/reach.mjs';

// SLOT picks the arrival: 7, 8, 9 (the default, unsuffixed files) or 10 on a weekday, or sat (9 am on a Saturday).
const SLOT = process.env.SLOT || '9', SAT = SLOT === 'sat', SUF = SLOT === '9' ? '' : `-${SLOT}`;
const ARRIVE = (SAT ? 9 : +SLOT) * 3600, FROM = ARRIVE - 4 * 3600, ARR = `${String(ARRIVE / 3600).padStart(2, '0')}:00`, MAX_MIN = 150, HOME_KM = 1.2, DEST_KM = 1;
const zip = process.env.GTFS_ZIP || new URL('../data/gtfs.zip', import.meta.url).pathname;
const { dests } = JSON.parse(await readFile(new URL('../content/commute-destinations.json', import.meta.url), 'utf8'));
const dir = await mkdtemp(join(tmpdir(), 'reach-'));

const stopAt = [], stopIdx = new Map(), tripInfo = [], conns = [];
let day = null;
try {
  for (const [m, kind] of Object.entries(MODE)) {
    const d = join(dir, m);
    execFileSync('sh', ['-c', `unzip -p "$1" "$2/google_transit.zip" > "$3/in.zip" && mkdir -p "$4" && unzip -oq "$3/in.zip" -d "$4"`, 'sh', zip, m, dir, d]);
    const txt = (f) => readFile(join(d, f), 'utf8');
    for (const r of rows(await txt('stops.txt'))) {
      if (!+r.stop_lat) continue;
      stopIdx.set(`${m}:${r.stop_id}`, stopAt.length); stopAt.push([+r.stop_lat, +r.stop_lon]);
    }
    const route = new Map(rows(await txt('routes.txt')).filter((r) => !/replacement/i.test(r.route_short_name)).map((r) => [r.route_id, r.route_short_name || r.route_long_name]));
    const cal = rows(await txt('calendar.txt')), dates = rows(await txt('calendar_dates.txt').catch(() => 'service_id,date,exception_type'));
    day ??= plainDay(cal, dates, cal.map((c) => c.start_date).sort()[0], SAT ? 6 : 2);
    const on = servicesOn(cal, dates, day), tripIdx = new Map();
    for (const t of rows(await txt('trips.txt'))) if (on.has(t.service_id) && route.has(t.route_id)) { tripIdx.set(t.trip_id, tripInfo.length); tripInfo.push([kind, route.get(t.route_id)]); }
    let h, prev = null;
    for await (const l of createInterface({ input: createReadStream(join(d, 'stop_times.txt')) })) {
      const r = csvLine(l.replace(/^﻿/, ''));
      if (!h) { h = Object.fromEntries(r.map((k, i) => [k, i])); continue; }
      const trip = tripIdx.get(r[h.trip_id]); if (trip === undefined) { prev = null; continue; }
      const stop = stopIdx.get(`${m}:${r[h.stop_id]}`), seq = +r[h.stop_sequence], dep = secs(r[h.departure_time] || r[h.arrival_time]), arr = secs(r[h.arrival_time] || r[h.departure_time]);
      if (prev && prev.trip === trip && prev.seq < seq && stop !== undefined && prev.dep >= FROM && arr <= ARRIVE) conns.push([prev.dep, arr, prev.stop, stop, trip]);
      prev = stop === undefined ? null : { trip, seq, stop, dep };
    }
    await rm(d, { recursive: true, force: true });
    console.log(`mode ${m}: ${conns.length} connections so far`);
  }
} finally { await rm(dir, { recursive: true, force: true }); }

conns.sort((a, b) => b[0] - a[0]);
const foot = new Map();
for (const [i, j, w] of nearPairs(stopAt, 0.3)) { (foot.get(i) || foot.set(i, []).get(i)).push([j, w]); (foot.get(j) || foot.set(j, []).get(j)).push([i, w]); }
console.log(`${stopAt.length} stops, ${conns.length} connections, ${foot.size} stops with a walk to another`);

// Stops near a point, by a coarse grid over the stops.
const G = 0.02, grid = new Map();
stopAt.forEach((p, i) => { const k = `${Math.floor(p[0] / G)},${Math.floor(p[1] / G)}`; (grid.get(k) || grid.set(k, []).get(k)).push(i); });
function near(at, km) {
  const out = [], gy = Math.floor(at[0] / G), gx = Math.floor(at[1] / G);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const i of grid.get(`${gy + dy},${gx + dx}`) || []) { const d = kmBetween(at, stopAt[i]); if (d <= km) out.push([i, walkSecs(d)]); }
  return out;
}

const subDir = new URL('../data/suburbs/vic/', import.meta.url).pathname;
const subs = [];
for (const f of (await readdir(subDir)).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  const r = JSON.parse(await readFile(join(subDir, f), 'utf8'));
  if (r.centre) subs.push([r.id.split('/')[1], r.centre, near(r.centre, HOME_KM)]);
}

// DEBUG_AT="lat,lng" prints the trip from DEBUG_FROM (a suburb id) to that point and stops: for checking a result.
if (process.env.DEBUG_AT) {
  const at = process.env.DEBUG_AT.split(',').map(Number), sub = subs.find(([id]) => id === process.env.DEBUG_FROM);
  for (const r of [0.5, 0.8, 1]) { const b = bestFrom(sub[2], reverseScan(conns, new Map(near(at, r)), foot, ARRIVE)); console.log(r, 'km:', b && Math.round((ARRIVE - b.leave) / 60), 'min', b && tripInfo[b.trip], 'legs', b?.legs); }
  process.exit(0);
}
const out = Object.fromEntries(subs.map(([id]) => [id, []]));
for (const dst of dests) {
  const scan = reverseScan(conns, new Map(near(dst.at, DEST_KM)), foot, ARRIVE);
  let n = 0;
  for (const [id, at, home] of subs) {
    const walk = walkSecs(kmBetween(at, dst.at));
    const b = bestFrom(home, scan);
    let v = null;
    if (kmBetween(at, dst.at) <= 1.5 && (!b || ARRIVE - walk >= b.leave)) v = [Math.round(walk / 60), hhmm(ARRIVE - walk), 'walk', '', 0];
    else if (b && ARRIVE - b.leave <= MAX_MIN * 60) { const [kind, r] = b.trip == null ? ['walk', ''] : tripInfo[b.trip]; v = [Math.round((ARRIVE - b.leave) / 60), hhmm(b.leave), kind, r, b.legs]; }
    if (v) n++;
    out[id].push(v);
  }
  console.log(`${dst.id}: ${n} of ${subs.length} suburbs within ${MAX_MIN} min`);
}
await writeBoth(`commute-vic${SUF}.json`, JSON.stringify({ day, arriveBy: ARR, dests: dests.map(({ id, en, zh, at }) => ({ id, en, zh, at })), suburbs: out }));

// Any place, not only the list: the same scan to points on a 1 km grid over Melbourne and Geelong, kept where
// a stop is within 1 km. A reader's address or map pick uses the nearest point (at most ~0.7 km away).
// Written as commute-at/index.json { day, arriveBy, cells: [[lat, lng]], subs: [id], routes: ['kind|route'] }
// and commute-at/<cell>.json: flat [subIndex, minutes, legs, routeIndex, ...] for suburbs within GRID_MAX minutes.
const GRID_KM = 1, GRID_MAX = 120, BOX = [-38.45, 144.2, -37.45, 145.65];
const cells = [];
for (let lat = BOX[0]; lat <= BOX[2]; lat += GRID_KM / 111) {
  const dLng = GRID_KM / (111 * Math.cos(lat * Math.PI / 180));
  for (let lng = BOX[1]; lng <= BOX[3]; lng += dLng) if (near([lat, lng], DEST_KM).length) cells.push([+lat.toFixed(5), +lng.toFixed(5)]);
}
const routes = [], routeIdx = new Map(), rid = (k) => routeIdx.get(k) ?? (routeIdx.set(k, routes.length), routes.push(k), routes.length - 1);
const { mkdir } = await import('node:fs/promises');
const outDirs = [`../data/commute-at${SUF}/`, `../content/derived/commute-at${SUF}/`].map((p) => new URL(p, import.meta.url));
for (const d of outDirs) { await rm(d, { recursive: true, force: true }); await mkdir(d, { recursive: true }); }
const t0 = Date.now();
for (let c = 0; c < cells.length; c++) {
  const at = cells[c], scan = reverseScan(conns, new Map(near(at, DEST_KM)), foot, ARRIVE), flat = [];
  subs.forEach(([, sAt, home], i) => {
    const km = kmBetween(sAt, at), walk = walkSecs(km), b = bestFrom(home, scan);
    if (km <= 1.5 && (!b || ARRIVE - walk >= b.leave)) flat.push(i, Math.round(walk / 60), 0, rid('walk|'));
    else if (b && ARRIVE - b.leave <= GRID_MAX * 60) { const [kind, r] = b.trip == null ? ['walk', ''] : tripInfo[b.trip]; flat.push(i, Math.round((ARRIVE - b.leave) / 60), b.legs, rid(`${kind}|${r}`)); }
  });
  const text = JSON.stringify(flat);
  for (const d of outDirs) await writeFile(new URL(`${c}.json`, d), text);
  if (c % 100 === 0) console.log(`grid ${c}/${cells.length} (${Math.round((Date.now() - t0) / 1000)} s)`);
}
const idx = JSON.stringify({ day, arriveBy: ARR, cells, subs: subs.map(([id]) => id), routes });
for (const d of outDirs) await writeFile(new URL('index.json', d), idx);
console.log(`grid: ${cells.length} points`);
