// NSW beach and swimming site water quality: Beachwatch NSW public API (DCCEEW NSW, documented at
// https://api.beachwatch.nsw.gov.au/swagger/, CC BY). One request a run, no key.
// Per site: today's pollution forecast (Unlikely / Possible / Likely, null when the site has none) and the
// latest Beachwatch grade from water samples (Good / Fair / Poor / Bad) with the sample date.
// Writes data/beaches.json { updated, source, link, items: [{ name, at, forecast, grade, date }] }.
// On failure the script exits without writing, so the last file stays.
import { writeFile } from 'node:fs/promises';
import { beachItem } from './lib/hazards.mjs';

const res = await fetch('https://api.beachwatch.nsw.gov.au/public/sites/geojson', {
  headers: { 'User-Agent': 'SafeMapAustralia/1.0 (+https://settlemap.github.io)', Accept: 'application/json' },
  signal: AbortSignal.timeout(30000),
});
if (!res.ok) { console.error(`beaches HTTP ${res.status}`); process.exit(1); }
const { features } = await res.json();
const items = (Array.isArray(features) ? features : []).map(beachItem).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
if (!items.length) { console.error('beaches: no sites'); process.exit(1); }
await writeFile(new URL('../data/beaches.json', import.meta.url), JSON.stringify({
  updated: new Date().toISOString(), source: 'Beachwatch NSW (NSW Department of Climate Change, Energy, the Environment and Water), CC BY',
  link: 'https://www.beachwatch.nsw.gov.au/', items,
}));
const n = (k, v) => items.filter((x) => x[k] === v).length;
console.log(`beaches: ${items.length} sites, forecast possible ${n('forecast', 'Possible')}, likely ${n('forecast', 'Likely')}, graded poor/bad ${n('grade', 'Poor') + n('grade', 'Bad')}`);
