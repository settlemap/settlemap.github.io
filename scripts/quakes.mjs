// Earthquakes in and just off Australia from the last 7 days: Geoscience Australia's earthquakes WFS
// (documented public OGC service, CC BY 4.0). One request a run, no key. Only quakes GA locates in Australia
// with magnitude 2.5 or more, or that people reported feeling (scripts/lib/hazards.mjs).
// Writes data/quakes.json { updated, status, items: [live item] }; fetch.mjs adds the items to the Live tab.
// On failure the script exits without writing, so the last file stays (fetch.mjs drops quakes older than 7 days).
import { readFile, writeFile } from 'node:fs/promises';
import { quakeItem } from './lib/hazards.mjs';

const URL_WFS = 'https://earthquakes.ga.gov.au/geoserver/earthquakes/wfs?service=WFS&request=GetFeature&typeName=earthquakes:earthquakes_seven_days&outputFormat=application/json';
const res = await fetch(URL_WFS, { headers: { 'User-Agent': 'SafeMapAustralia/1.0 (+https://settlemap.github.io)' }, signal: AbortSignal.timeout(30000) });
if (!res.ok) { console.error(`quakes HTTP ${res.status}`); process.exit(1); }
const { features } = await res.json();
if (!Array.isArray(features)) { console.error('quakes: no features'); process.exit(1); }

// State outlines for quakes whose description names no state (a fallback; GA nearly always names one).
const states = await readFile(new URL('../public/states.geojson', import.meta.url), 'utf8').then(JSON.parse, () => null);
const items = features.map((f) => quakeItem(f, states)).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
await writeFile(new URL('../data/quakes.json', import.meta.url), JSON.stringify({
  updated: new Date().toISOString(), status: { name: 'Geoscience Australia earthquakes', ok: true, n: items.length, total: features.length },
  items,
}));
console.log(`quakes: ${items.length} shown of ${features.length}`);
