// National Public Toilet Map (Department of Health, Disability and Ageing), CC BY 3.0 AU, via data.gov.au.
// The CSV's file name changes with every monthly export, so the current one is looked up from the dataset first.
import { writeFile, readFile } from 'node:fs/promises';
import { parseCsv, toiletList, TOILET_FLAGS } from './lib/toilets.mjs';

const PKG = 'https://data.gov.au/data/api/3/action/package_show?id=national-public-toilet-map';
const UA = { 'User-Agent': 'SafeMapAustralia/1.0' };
export const STATES = ['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'ACT', 'NT'];
const out = new URL('../data/toilets.json', import.meta.url);
try {
  const pkg = await (await fetch(PKG, { headers: UA, signal: AbortSignal.timeout(60e3) })).json();
  const csv = pkg?.result?.resources?.find((r) => /csv/i.test(r.format) && /toiletmapexport/i.test(r.url));
  if (!csv) throw new Error('no CSV resource');
  const res = await fetch(csv.url, { headers: UA, signal: AbortSignal.timeout(180e3) });
  if (!res.ok) throw new Error(`CSV ${res.status}`);
  const items = toiletList(parseCsv(await res.text()));
  if (items.length < 10000) throw new Error(`only ${items.length} toilets`);
  // One small file per state for the area pages; toilets.json keeps only the counts (and is what update.mjs checks).
  const meta = { updated: new Date().toISOString(), exported: csv.last_modified || csv.created || '', source: 'National Public Toilet Map, Department of Health, Disability and Ageing, CC BY 3.0 AU',
    link: 'https://toiletmap.gov.au/', flags: TOILET_FLAGS };
  const counts = {};
  for (const st of STATES) {
    const mine = items.filter((r) => r[4] === st);
    counts[st] = mine.length;
    await writeFile(new URL(`../data/toilets-${st}.json`, import.meta.url), JSON.stringify({ ...meta, items: mine }));
  }
  await writeFile(out, JSON.stringify({ ...meta, counts }));
  console.log(`toilets: ${items.length}`);
} catch (e) {
  console.error(`toilets: ${e.message}`);
  const prev = await readFile(out, 'utf8').catch(() => null);
  if (!prev) process.exit(1);
}
