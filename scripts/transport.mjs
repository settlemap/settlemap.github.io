// PTV stops for the suburb pages: downloads PTV's GTFS Schedule (data.vic / opendata.transport.vic.gov.au, CC BY 4.0,
// about 300 MB), keeps only stop names and positions per mode, and writes data/transport-vic.json { train, tram, bus }.
// Set GTFS_ZIP to use a file already on disk. Monthly: stops change rarely.
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { writeBoth } from './lib/derived.mjs';
import { join } from 'node:path';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { readFile } from 'node:fs/promises';
import { parseStops, MODE, routeService, busiest, routeName } from './lib/transport.mjs';
import { rows, secs, stationName, plainTuesday, servicesOn, earliest } from './lib/commute.mjs';
import { csvLine } from './lib/schools-near.mjs';
import { buildLines } from './lib/lines.mjs';

// Stops are stored at 5 decimals: key on that rounded value so the raw and stored positions agree.
const r4 = (v) => (+(+v).toFixed(5)).toFixed(4);
const keyOf = (kind, name, lat, lng) => kind === 'train' ? stationName(name.trim()) : `${name.trim()}|${r4(lat)}|${r4(lng)}`;

// stop_times is up to 1 GB: read it line by line, keeping only what each mode needs.
async function eachStopTime(file, fn) {
  let h;
  for await (const l of createInterface({ input: createReadStream(file) })) {
    const r = csvLine(l.replace(/^\uFEFF/, ''));
    if (!h) { h = Object.fromEntries(r.map((k, i) => [k, i])); continue; }
    fn(r[h.trip_id], r[h.stop_id], r[h.departure_time], r[h.arrival_time], +r[h.stop_sequence]);
  }
}

const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const dir = await mkdtemp(join(tmpdir(), 'gtfs-'));
try {
  let zip = process.env.GTFS_ZIP;
  if (!zip) {
    const pkg = (await (await fetch('https://discover.data.vic.gov.au/api/3/action/package_show?id=gtfs-schedule', { headers: UA })).json()).result;
    const res = await fetch(pkg.resources[0].url, { headers: UA, signal: AbortSignal.timeout(900e3) });
    if (!res.ok) throw new Error(`gtfs ${res.status}`);
    zip = join(dir, 'gtfs.zip');
    await pipeline(Readable.fromWeb(res.body), createWriteStream(zip));
  }
  const out = { train: [], tram: [], bus: [], level: [] };
  const lines = new Map(); // stop key -> Set of line/route names
  const conns = []; let day = null;
  // Route details for the stop popups: kind:number -> [{ name: 'Box Hill - Mitcham via …', first, last, every }].
  const routeInfo = {};
  for (const [m, kind] of Object.entries(MODE)) {
    const inner = join(dir, `${m}.zip`), d = join(dir, m);
    execFileSync('sh', ['-c', `unzip -p "$1" "$2/google_transit.zip" > "$3" && unzip -oq "$3" -d "$4"`, 'sh', zip, m, inner, d]);
    const txt = (f) => readFile(join(d, f), 'utf8');
    const stopsTxt = await txt('stops.txt');
    out[kind].push(...parseStops(stopsTxt, kind));
    // Tram stops with a level platform (PTV's wheelchair_boarding 1): step-free for wheelchairs and prams.
    if (kind === 'tram') out.level = rows(stopsTxt).filter((r) => r.wheelchair_boarding === '1').map((r) => `${(+r.stop_lat).toFixed(4)}|${(+r.stop_lon).toFixed(4)}`);
    const stopKey = new Map(rows(stopsTxt).map((r) => [r.stop_id, keyOf(kind, r.stop_name, r.stop_lat, r.stop_lon)]));
    // Train lines by their short name (Alamein, Seymour); tram and bus by route number. Replacement buses are not lines.
    const route = new Map(rows(await txt('routes.txt')).filter((r) => !/replacement/i.test(r.route_short_name)).map((r) => [r.route_id, r.route_short_name || r.route_long_name]));
    const trips = rows(await txt('trips.txt')), tripRoute = new Map();
    const longName = new Map(rows(await txt('routes.txt')).map((r) => [r.route_id, r.route_long_name]));
    // PTV's own line colours (route_color / route_text_color), so a line looks the same here as on the network map.
    const colour = new Map(rows(await txt('routes.txt')).filter((r) => /^[0-9A-F]{6}$/i.test(r.route_color || '')).map((r) => [r.route_id, [`#${r.route_color}`, /^[0-9A-F]{6}$/i.test(r.route_text_color || '') ? `#${r.route_text_color}` : '#FFFFFF']]));
    // Tram and bus routes are keyed number|name: PTV splits one route over several route_ids, and the same number
    // can be another town's route (903 in Melbourne and in Albury). Train lines stay by name.
    // GTFS Realtime names train lines by route id only; punctuality.mjs reads this to put a name on them.
    if (kind === 'train') for (const [rid, n] of route) if (/^aus:vic:vic-02-/.test(rid)) (out.rid ??= {})[rid] = n;
    const lineKey = (rid) => (kind === 'train' ? route.get(rid) : `${route.get(rid)}|${longName.get(rid) || ''}`);
    for (const t of trips) if (route.has(t.route_id)) tripRoute.set(t.trip_id, lineKey(t.route_id));
    // One plain Tuesday shared by every mode: the commute (trains) and each route's service.
    const cal = rows(await txt('calendar.txt')), dates = rows(await txt('calendar_dates.txt').catch(() => 'service_id,date,exception_type'));
    day ??= plainTuesday(cal, dates, cal.map((c) => c.start_date).sort()[0]);
    const on = servicesOn(cal, dates, day);
    // The weekend in the same week, for each route's Saturday and Sunday service.
    const wk = (n) => { const d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8) + n)); return d.toISOString().slice(0, 10).replaceAll('-', ''); };
    // Four weeks of Tuesdays, Saturdays and Sundays. Planned works come as their own short-lived services, not as
    // calendar exceptions, so one "plain" Tuesday can still be a night with buses replacing trains. Each route and
    // station later keeps the day of each kind with the most trips: its normal timetable.
    const tags = [];
    for (let w = 0; w < 4; w++) for (const [p, n] of [['tue', 0], ['sat', 4], ['sun', 5]]) tags.push([`${p}${w}`, servicesOn(cal, dates, wk(n + 7 * w))]);
    const dayOf = (t) => tags.filter(([, set]) => set.has(t.service_id)).map(([g]) => g);
    const runTrips = new Map(trips.filter((t) => dayOf(t).length && tripRoute.has(t.trip_id)).map((t) => [t.trip_id, t]));
    const running = kind === 'train' ? new Set([...runTrips.values()].filter((t) => on.has(t.service_id)).map((t) => t.trip_id)) : null;
    const firstDep = new Map(); // trip -> [seq, dep secs] of its first stop
    // Trains: each line's departures at each station, so a station's frequency counts only the trains that stop
    // there (short runs that start further in, or skip it, made outer stations look busier than they are).
    const atStation = new Map();
    let prev = null;
    await eachStopTime(join(d, 'stop_times.txt'), (trip, stop, dep, arr, seq) => {
      if (runTrips.has(trip) && dep) { const f = firstDep.get(trip); if (!f || seq < f[0]) firstDep.set(trip, [seq, secs(dep)]); }
      const r = tripRoute.get(trip), k = stopKey.get(stop);
      if (kind === 'train' && r && k && dep && runTrips.has(trip)) {
        const t = runTrips.get(trip), key = `${k}\u0000${r}`;
        if (!atStation.has(key)) atStation.set(key, {});
        const a = atStation.get(key);
        for (const dd of dayOf(t)) (a[dd] ??= []).push({ dir: t.direction_id, dep: secs(dep) });
      }
      if (r && k) { if (!lines.has(k)) lines.set(k, new Set()); lines.get(k).add(r); }
      if (running?.has(trip) && k) {
        if (prev && prev.trip === trip && prev.seq < seq && prev.k !== k) conns.push({ trip: `${m}:${trip}`, from: prev.k, to: k, dep: secs(prev.dep), arr: secs(arr) });
        prev = { trip, seq, k, dep };
      }
    });
    // Per route (by route_id, so two towns' route 1 stay apart), then filed under kind:number.
    const perRoute = new Map();
    for (const [trip, [, dep]] of firstDep) {
      const t = runTrips.get(trip), k = tripRoute.get(trip);
      if (!perRoute.has(k)) perRoute.set(k, { rid: t.route_id });
      const a = perRoute.get(k);
      for (const d of dayOf(t)) (a[d] ??= []).push({ dir: t.direction_id, dep });
    }
    const wkEnd = (l) => { const v = routeService(l); return v && { first: v.first, last: v.last, every: v.every }; };
    for (const [k, v] of perRoute) {
      const { rid } = v, [tue, sat, sun] = ['tue', 'sat', 'sun'].map((p) => busiest(v, p));
      const svc = routeService(tue);
      if (svc) routeInfo[`${kind}:${k}`] = [{ name: routeName(longName.get(rid)), ...svc, sat: wkEnd(sat), sun: wkEnd(sun), ...(colour.has(rid) ? { c: colour.get(rid)[0], tc: colour.get(rid)[1] } : {}) }];
    }
    for (const [key, v] of atStation) {
      const [tue, sat, sun] = ['tue', 'sat', 'sun'].map((p) => busiest(v, p));
      const svc = routeService(tue); if (!svc) continue;
      const [st, line] = key.split('\u0000');
      ((out.stationSvc ??= {})[st] ??= {})[line] = { ...svc, sat: wkEnd(sat), sun: wkEnd(sun) };
    }
    // Metro lines in station order with their track, for the disruptions page.
    if (m === '2') { const ls = await buildLines(d); if (Object.keys(ls).length < 15) throw new Error('too few metro lines'); await writeBoth('lines-vic.json', JSON.stringify({ updated: new Date().toISOString(), lines: ls })); }
    await rm(d, { recursive: true, force: true });
  }
  console.log(`routes: ${Object.keys(routeInfo).length} with weekday service`);
  // Metro and regional trains share station names: keep one each.
  out.train = [...new Map(out.train.map((s) => [s[0], s])).values()];
  for (const kind of ['train', 'tram', 'bus']) for (const s of out[kind]) { const l = lines.get(keyOf(kind, s[0], s[1], s[2]) ?? ''); s.push(l ? [...l].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : []); }
  // Every station's best ride to Flinders Street leaving from 8:00, then the latest train that still arrives as early.
  conns.sort((a, b) => a.dep - b.dep);
  const commute = {}, T0 = 8 * 3600, CITY = 'Flinders Street Station';
  for (const [name] of out.train) {
    let r = earliest(conns, name, CITY, T0);
    for (let n; r && (n = earliest(conns, name, CITY, r.departs + 60)) && n.arrives === r.arrives; ) r = n;
    if (r) commute[name] = [Math.round((r.arrives - r.departs) / 60), r.departs, r.changes];
  }
  out.commute = { day, to: CITY, stations: commute };
  out.routes = routeInfo; out.routesDay = day;
  // The live Worker (ops/live) names train lines with the same map; it is deployed by hand, so keep its copy current.
  await writeFile(new URL('../ops/live/rid.json', import.meta.url), `${JSON.stringify(out.rid || {}, null, 1)}\n`);
  console.log(`commute: ${Object.keys(commute).length} stations reach ${CITY} on ${day}`);
    if (out.train.length < 150 || out.bus.length < 10000) throw new Error(`too few stops: ${out.train.length} train, ${out.bus.length} bus`);
  await writeBoth('transport-vic.json', JSON.stringify({ updated: new Date().toISOString(), ...out }));
  console.log(`transport: ${out.train.length} stations, ${out.tram.length} tram stops, ${out.bus.length} bus stops`);
} finally { await rm(dir, { recursive: true, force: true }); }
