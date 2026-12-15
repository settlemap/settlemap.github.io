// Satellite fire hotspots for all of Australia from Digital Earth Australia (Geoscience Australia, CC BY 4.0).
// The feed covers three days and is large (~150 MB), so we keep the last 24 hours, confidence >= 50,
// and one strongest detection per ~2 km grid cell.
// Writes data/hotspots.json { updated, source, points: [[lat, lon, powerMW, hoursAgo, state, seen]] }.
// hoursAgo is counted from `updated` (the moment this run read the feed); `seen` is the satellite observation
// time itself, in Unix seconds, so the page can count "h ago" from the reader's now: (Date.now()/1000 - seen) / 3600.
import { writeFile } from 'node:fs/promises';
import { atLeast } from './lib/guard.mjs';

const FEED = 'https://hotspots.dea.ga.gov.au/data/recent-hotspots.json';
const res = await fetch(FEED, { headers: { 'User-Agent': 'SafeMapAustralia/1.0 (+https://safemapaustralia.github.io)' }, signal: AbortSignal.timeout(5 * 60e3) }); // ~150 MB
if (!res.ok) throw new Error(`hotspots HTTP ${res.status}`);
const { features } = await res.json();

const now = Date.now(), cells = new Map();
for (const { properties: p } of features) {
  const age = (now - Date.parse(p.datetime)) / 36e5;
  if (!(age >= 0 && age < 24) || p.confidence < 50) continue;
  // The feed also covers PNG, Indonesia, Timor-Leste and the open sea; those have no Australian state.
  if (!String(p.australian_state || '').trim()) continue;
  const k = `${Math.round(p.latitude * 50)},${Math.round(p.longitude * 50)}`;
  const o = cells.get(k);
  if (!o || (p.power || 0) > (o.power || 0)) cells.set(k, p);
}
const r3 = (n) => Math.round(n * 1e3) / 1e3;
const points = [...cells.values()].map((p) => [
  r3(p.latitude), r3(p.longitude), Math.round(p.power || 0), Math.round((now - Date.parse(p.datetime)) / 36e5 * 10) / 10,
  (p.australian_state || '').trim().toUpperCase(), Math.round(Date.parse(p.datetime) / 1000),
]);
// Somewhere in Australia is always burning on satellite passes; none at all means a bad feed.
atLeast('hotspots', points.length, 1);
await writeFile(new URL('../data/hotspots.json', import.meta.url),
  JSON.stringify({ updated: new Date(now).toISOString(), source: 'Digital Earth Australia Hotspots (Geoscience Australia), CC BY 4.0', points }));
console.log(`hotspots: ${points.length}`);
