// Council, ward and state electorates for each VIC suburb's centre, from Vicmap admin boundaries on the Vicmap
// open data WFS (CC BY 4.0). Writes data/civic-vic.json { "vic/<slug>": { at, civic } }. Re-checked every 90 days.
import { readFile, writeFile } from 'node:fs/promises';
import { civicAnswer } from './lib/civic.mjs';

const D = (f) => new URL(`../data/${f}`, import.meta.url);
const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const KEEP = 90 * 864e5;
const WFS = 'https://opendata.maps.vic.gov.au/geoserver/wfs';

async function at(layer, props, [lat, lon]) {
  const q = new URLSearchParams({ service: 'WFS', version: '1.1.0', request: 'GetFeature', typeName: `open-data-platform:${layer}`, outputFormat: 'application/json',
    propertyName: props, CQL_FILTER: `INTERSECTS(geom,POINT(${lat} ${lon}))` });
  const res = await fetch(`${WFS}?${q}`, { headers: UA, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`${layer} ${res.status}`);
  return (await res.json()).features[0]?.properties || null;
}

const idx = JSON.parse(await readFile(D('suburbs/vic/index.json'), 'utf8')).suburbs;
const cache = JSON.parse(await readFile(D('civic-vic.json'), 'utf8').catch(() => '{}'));
const only = process.argv[2];
const todo = idx.filter(([id, name]) => (only ? name.toLowerCase() === only.toLowerCase() : !cache[id] || Date.now() - cache[id].at > KEEP));
let n = 0, failed = 0;
const work = async ([id]) => {
  try {
    const c = JSON.parse(await readFile(D(`suburbs/${id}.json`), 'utf8')).centre;
    const [lga, asm, ward] = await Promise.all([at('lga_polygon', 'lga_name,lga_official_name', c), at('state_assembly_2022', 'district,region', c), at('ward_2024', 'ward_name', c)]);
    cache[id] = { at: Date.now(), civic: civicAnswer(lga, asm, ward) };
  } catch { failed++; }
  if (++n % 200 === 0) await writeFile(D('civic-vic.json'), JSON.stringify(cache));
};
for (let i = 0; i < todo.length; i += 3) await Promise.all(todo.slice(i, i + 3).map(work));
await writeFile(D('civic-vic.json'), JSON.stringify(cache));
console.log(`civic: ${n} checked, ${failed} failed`);
