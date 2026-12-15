// Driving and cycling times to the same places as the public transport commute: the common destinations
// (commute-vic-<mode>.json) and every point of the 1 km grid (commute-at-<mode>/). Read from a local OSRM server
// (https://project-osrm.org) built on OpenStreetMap (ODbL), so no key and no outside service:
//   MODE=car  OSRM=http://localhost:5101 node scripts/commute-road.mjs
//   MODE=bike OSRM=http://localhost:5102 node scripts/commute-road.mjs
// Car times are free-flowing traffic: OSRM has no congestion, and the page says so. Run commute-to.mjs first
// (this reuses its grid and suburb order). Monthly at most, laptop only; see docs/data-sources.md.
import { readFile, readdir, writeFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { writeBoth } from './lib/derived.mjs';
import { kmBetween } from './lib/reach.mjs';

const MODE = process.env.MODE, OSRM = process.env.OSRM;
if (!['car', 'bike'].includes(MODE) || !OSRM) throw new Error('set MODE=car|bike and OSRM=http://host:port');
// Beyond these a trip is not a daily commute; the grid files stay small. Cycling also skips suburbs too far to ride.
const MAX_MIN = MODE === 'car' ? 120 : 90, MAX_KM = MODE === 'car' ? 120 : 35, BATCH = 40;

const idx = JSON.parse(await readFile(new URL('../data/commute-at/index.json', import.meta.url), 'utf8'));
const { dests } = JSON.parse(await readFile(new URL('../content/commute-destinations.json', import.meta.url), 'utf8'));
const subDir = new URL('../data/suburbs/vic/', import.meta.url).pathname, centre = new Map();
for (const f of (await readdir(subDir)).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  const r = JSON.parse(await readFile(join(subDir, f), 'utf8'));
  if (r.centre) centre.set(r.id.split('/')[1], r.centre);
}
// Only suburbs inside the area osrm-build.sh clips the map to; outside it a road would snap to the wrong place.
const CLIP = [-39.0, 143.2, -36.9, 146.6], inClip = ([la, ln]) => la > CLIP[0] && la < CLIP[2] && ln > CLIP[1] && ln < CLIP[3];
const subs = idx.subs.map((id, i) => ({ i, id, at: centre.get(id) })).filter((s) => s.at && inClip(s.at));

// One table call: every suburb near any of these targets -> each target, minutes (null if no route).
async function table(targets) {
  const src = subs.filter((s) => targets.some((t) => kmBetween(s.at, t) <= MAX_KM));
  if (!src.length) return { src, min: [] };
  const pts = [...src.map((s) => s.at), ...targets].map(([la, ln]) => `${ln.toFixed(5)},${la.toFixed(5)}`).join(';');
  const q = `sources=${src.map((_, i) => i).join(';')}&destinations=${targets.map((_, j) => src.length + j).join(';')}`;
  const res = await fetch(`${OSRM}/table/v1/driving/${pts}?${q}`);
  const j = await res.json();
  if (j.code !== 'Ok') throw new Error(`osrm ${j.code}: ${j.message || ''}`);
  return { src, min: j.durations.map((row) => row.map((s) => (s == null ? null : Math.max(1, Math.round(s / 60))))) };
}

// Common destinations: suburbs -> [minutes | null per destination], as commute-vic.json.
const out = Object.fromEntries(subs.map((s) => [s.id, dests.map(() => null)]));
const t = await table(dests.map((d) => d.at));
t.src.forEach((s, a) => dests.forEach((_, b) => { const m = t.min[a][b]; if (m != null && m <= MAX_MIN) out[s.id][b] = m; }));
await writeBoth(`commute-vic-${MODE}.json`, JSON.stringify({ mode: MODE, dests: dests.map(({ id, en, zh, at }) => ({ id, en, zh, at })), suburbs: out }));

// Grid: commute-at-<mode>/<cell>.json is flat [subIndex, minutes, ...]; the index is commute-at's, so cells match.
const dirs = [`../data/commute-at-${MODE}/`, `../content/derived/commute-at-${MODE}/`].map((p) => new URL(p, import.meta.url));
for (const d of dirs) { await rm(d, { recursive: true, force: true }); await mkdir(d, { recursive: true }); }
const t0 = Date.now();
for (let c0 = 0; c0 < idx.cells.length; c0 += BATCH) {
  const cells = idx.cells.slice(c0, c0 + BATCH), r = await table(cells);
  for (let b = 0; b < cells.length; b++) {
    const flat = [];
    r.src.forEach((s, a) => { const m = r.min[a][b]; if (m != null && m <= MAX_MIN) flat.push(s.i, m); });
    for (const d of dirs) await writeFile(new URL(`${c0 + b}.json`, d), JSON.stringify(flat));
  }
  if (c0 % 400 === 0) console.log(`${MODE} grid ${c0}/${idx.cells.length} (${Math.round((Date.now() - t0) / 1000)} s)`);
}
const index = JSON.stringify({ mode: MODE, cells: idx.cells, subs: idx.subs });
for (const d of dirs) await writeFile(new URL('index.json', d), index);
console.log(`${MODE}: ${idx.cells.length} points`);
