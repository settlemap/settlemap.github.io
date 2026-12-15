// Census 2021 community profile for every suburb: ages, incomes, rents, languages at home, renting and
// apartments, and the SEIFA advantage decile within the state. ABS Data API (no key), CC BY 4.0.
// The 2021 Census doesn't change, so this runs by hand (node scripts/census.mjs); the 2026 Census
// suburb tables are due from mid-2027. Writes data/census.json, read by the Area safety page.
import { writeFile } from 'node:fs/promises';
import { csvRows, buildProfiles } from './lib/census.mjs';
import { atLeast } from './lib/guard.mjs';

const UA = { 'User-Agent': 'SafeMapAustralia/1.0 (+https://safemapaustralia.github.io)' };
const API = 'https://data.api.abs.gov.au/rest';
async function csv(flow, key) {
  const res = await fetch(`${API}/data/${flow}/${key}`, { headers: { ...UA, Accept: 'application/vnd.sdmx.data+csv' }, signal: AbortSignal.timeout(300e3) });
  if (!res.ok) throw new Error(`${flow} ${res.status}`);
  return csvRows(await res.text());
}
// SAL code -> name, from the dataflow's own code list.
async function salNames() {
  const res = await fetch(`${API}/codelist/ABS/CL_SAL_2021`, { headers: { ...UA, Accept: 'application/vnd.sdmx.structure+json' }, signal: AbortSignal.timeout(120e3) });
  if (!res.ok) throw new Error(`SAL code list ${res.status}`);
  const d = await res.json();
  return new Map(d.data.codelists[0].codes.map((c) => [c.id, c.name || c.names?.en]));
}

const names = await salNames();
const rows = {
  g02: await csv('C21_G02_SAL', 'all'), // medians and averages
  g13: await csv('C21_G13_SAL', '3.._T...'), // language used at home, all persons
  tenure: await csv('C21_G37_SAL', '._T...'), // tenure, all dwelling types
  dwell: await csv('C21_G37_SAL', '_T....'), // dwelling type, all tenures
  seifa: await csv('ABS_SEIFA2021_SAL', '.IRSAD.RWSD'), // advantage/disadvantage decile within the state
};
const suburbs = buildProfiles(rows, names);
atLeast('census suburbs', Object.keys(suburbs).length, 12000);
await writeFile(new URL('../data/census.json', import.meta.url), JSON.stringify({
  updated: new Date().toISOString(), census: 2021,
  source: 'Australian Bureau of Statistics, Census of Population and Housing 2021 and SEIFA 2021, CC BY 4.0',
  link: 'https://www.abs.gov.au/census/find-census-data', suburbs }));
console.log(`census: ${Object.keys(suburbs).length} suburbs`);
