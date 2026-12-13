// What's within 3 km of each VIC suburb's centre, from Vicmap Features of Interest on the Vicmap open data WFS
// (CC BY 4.0). The server does the distance search. Writes data/nearby-vic.json { "vic/<slug>": { at, nearby } };
// scripts/suburbs.mjs copies each into the record. Re-checked every 90 days per suburb.
import { readFile, writeFile } from 'node:fs/promises';
import { nearbyAnswer, GROUP, NEARBY_RADIUS_M } from './lib/nearby.mjs';

const D = (f) => new URL(`../data/${f}`, import.meta.url);
const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const KEEP = 90 * 864e5;
const WFS = 'https://opendata.maps.vic.gov.au/geoserver/wfs';
const TYPES = Object.keys(GROUP).map((t) => `'${t}'`).join(',');

async function near([lat, lon]) {
  // This layer takes points as lat lon.
  const q = new URLSearchParams({ service: 'WFS', version: '1.1.0', request: 'GetFeature', typeName: 'open-data-platform:foi_index_centroid', outputFormat: 'application/json',
    propertyName: 'name_label,feature_subtype,geom', CQL_FILTER: `feature_subtype IN (${TYPES}) AND DWITHIN(geom,POINT(${lat} ${lon}),${NEARBY_RADIUS_M},meters)` });
  const res = await fetch(`${WFS}?${q}`, { headers: UA, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`foi ${res.status}`);
  return (await res.json()).features;
}

const idx = JSON.parse(await readFile(D('suburbs/vic/index.json'), 'utf8')).suburbs;
const cache = JSON.parse(await readFile(D('nearby-vic.json'), 'utf8').catch(() => '{}'));
const only = process.argv[2];
const todo = idx.filter(([id, name]) => (only ? name.toLowerCase() === only.toLowerCase() : !cache[id] || Date.now() - cache[id].at > KEEP))
  .slice(0, +(process.env.NEARBY_BATCH || 3000));
let n = 0, failed = 0;
const work = async ([id]) => {
  try {
    const rec = JSON.parse(await readFile(D(`suburbs/${id}.json`), 'utf8'));
    cache[id] = { at: Date.now(), nearby: nearbyAnswer(await near(rec.centre), rec.centre) };
  } catch { failed++; }
  if (++n % 200 === 0) await writeFile(D('nearby-vic.json'), JSON.stringify(cache));
};
for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(work));
await writeFile(D('nearby-vic.json'), JSON.stringify(cache));
console.log(`nearby: ${n} checked, ${failed} failed`);
