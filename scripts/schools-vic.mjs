// Every open Victorian school with its sector, type and position: the Department of Education's School Locations
// list on data.vic (CC BY 4.0), newest year. Writes data/schools-vic.json { year, schools: [[no, name, sector, type, lat, lng]] }.
import { writeFile } from 'node:fs/promises';
import { parseSchools } from './lib/schools-near.mjs';

const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const pkgs = (await (await fetch('https://discover.data.vic.gov.au/api/3/action/package_search?q=name:school-locations-*&rows=20', { headers: UA })).json()).result.results
  .filter((p) => /^school-locations-\d{4}$/.test(p.name)).sort((a, b) => (a.name < b.name ? 1 : -1));
const pkg = pkgs[0];
if (!pkg) throw new Error('no School Locations dataset found');
const res = await fetch(pkg.resources.find((r) => /csv/i.test(r.format)).url, { headers: UA, signal: AbortSignal.timeout(120e3) });
if (!res.ok) throw new Error(`school locations ${res.status}`);
const schools = parseSchools(await res.text());
if (schools.length < 1500) throw new Error(`only ${schools.length} schools parsed`);
await writeFile(new URL('../data/schools-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), year: pkg.name.slice(-4), schools }));
console.log(`schools: ${schools.length} open schools (${pkg.name})`);
