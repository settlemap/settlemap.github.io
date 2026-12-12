// Brisbane Eat Safe food safety star ratings, from Brisbane City Council's "Food Safety Permits" dataset, CC BY 4.0
// (data.brisbane.qld.gov.au/explore/dataset/food-safety-permits). Writes data/eatsafe.json for the Travel tab search.
import { writeFile, readFile } from 'node:fs/promises';
import { eatSafeList } from './lib/eatsafe.mjs';

const URL_EXPORT = 'https://data.brisbane.qld.gov.au/api/explore/v2.1/catalog/datasets/food-safety-permits/exports/json';
const out = new URL('../data/eatsafe.json', import.meta.url);
try {
  const res = await fetch(URL_EXPORT, { headers: { 'User-Agent': 'SafeMapAustralia/1.0' }, signal: AbortSignal.timeout(120e3) });
  if (!res.ok) throw new Error(`BCC ${res.status}`);
  const rows = await res.json();
  if (!Array.isArray(rows)) throw new Error('BCC export was not a list');
  const items = eatSafeList(rows);
  if (items.length < 500) throw new Error(`only ${items.length} rated businesses`);
  await writeFile(out, JSON.stringify({ updated: new Date().toISOString(), source: 'Brisbane City Council, CC BY 4.0',
    link: 'https://data.brisbane.qld.gov.au/explore/dataset/food-safety-permits/', items }));
  console.log(`eatsafe: ${items.length} rated businesses of ${rows.length}`);
} catch (e) {
  console.error(`eatsafe: ${e.message}`);
  const prev = await readFile(out, 'utf8').catch(() => null);
  if (!prev) process.exit(1); // keep the previous file
}
