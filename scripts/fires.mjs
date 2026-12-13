// Past bushfires within 5 km of each VIC suburb's centre, from the DEECA Fire History layer on the Vicmap
// open data WFS (CC BY 4.0). The server does the distance search, so each request is small.
// Writes data/fires-vic.json { "vic/<slug>": { at, fires } }; scripts/suburbs.mjs copies each into the record.
import { readFile, writeFile } from 'node:fs/promises';
import { firesAnswer, FIRE_RADIUS_M } from './lib/fires.mjs';

const D = (f) => new URL(`../data/${f}`, import.meta.url);
const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const KEEP = 90 * 864e5; // the layer is updated after each fire season
const WFS = 'https://opendata.maps.vic.gov.au/geoserver/wfs';

async function near([lat, lon]) {
  // This layer takes points as lat lon.
  const q = new URLSearchParams({ service: 'WFS', version: '1.1.0', request: 'GetFeature', typeName: 'open-data-platform:fire_history', outputFormat: 'application/json',
    propertyName: 'season,name,area_ha,start_date', CQL_FILTER: `firetype='Bushfire' AND DWITHIN(geom,POINT(${lat} ${lon}),${FIRE_RADIUS_M},meters)` });
  const res = await fetch(`${WFS}?${q}`, { headers: UA, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`fire history ${res.status}`);
  return (await res.json()).features;
}

const idx = JSON.parse(await readFile(D('suburbs/vic/index.json'), 'utf8')).suburbs;
const cache = JSON.parse(await readFile(D('fires-vic.json'), 'utf8').catch(() => '{}'));
const only = process.argv[2];
const todo = idx.filter(([id, name]) => (only ? name.toLowerCase() === only.toLowerCase() : !cache[id] || Date.now() - cache[id].at > KEEP))
  .slice(0, +(process.env.FIRE_BATCH || 3000));
let n = 0, some = 0, failed = 0;
const work = async ([id]) => {
  try {
    const rec = JSON.parse(await readFile(D(`suburbs/${id}.json`), 'utf8'));
    const fires = firesAnswer(await near(rec.centre));
    cache[id] = { at: Date.now(), fires };
    if (fires.count) some++;
  } catch { failed++; }
  if (++n % 200 === 0) await writeFile(D('fires-vic.json'), JSON.stringify(cache));
};
// Four at a time, the same pace as the planning lookups on this server.
for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(work));
await writeFile(D('fires-vic.json'), JSON.stringify(cache));
console.log(`fires: ${n} checked, ${some} with past bushfires, ${failed} failed`);
