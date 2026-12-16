// Council-level open data for council and suburb pages, all CC BY: Homes Victoria quarterly median rents by
// council, EPA Victoria local government waste data, and City of Casey / City of Ballarat places (dog areas,
// libraries, playgrounds, kindergartens). 3 CKAN lookups, 3 workbooks, 6 Opendatasoft exports.
// Writes data/rents-lga-vic.json, data/waste-vic.json and data/places-council.json; a part that fails keeps
// its previous file.
import { writeFile } from 'node:fs/promises';
import XLSX from 'xlsx';
import { lgaRents, lgaAffordable, wasteByCouncil, places } from './lib/council-extra.mjs';

// Plain agent: dffh.vic.gov.au drops requests whose user agent carries a web address.
const UA = { 'User-Agent': 'SafeMapAustralia/1.0' };
async function get(url, as = 'json') {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(180e3) });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return as === 'buf' ? Buffer.from(await res.arrayBuffer()) : res.json();
}
const ckan = async (id) => (await get(`https://discover.data.vic.gov.au/api/3/action/package_show?id=${id}`)).result.resources;
const save = (f, o) => writeFile(new URL(`../data/${f}`, import.meta.url), JSON.stringify({ updated: new Date().toISOString(), ...o }));
let failed = 0;
async function part(name, fn) {
  try { console.log(`council-open ${name}: ${await fn()}`); } catch (e) { failed++; console.error(`council-open ${name}: ${e.message}`); }
}

await part('rents', async () => {
  const list = await ckan('rental-report-quarterly-quarterly-median-rents-by-lga');
  const r = list.filter((x) => /xlsx/i.test(x.format)).at(-1); // newest is listed last
  const w = XLSX.read(await get(r.url, 'buf'));
  const out = lgaRents(Object.fromEntries(w.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(w.Sheets[n], { header: 1 })])));
  if (Object.keys(out.councils).length < 60) throw new Error(`only ${Object.keys(out.councils).length} councils`);
  // Affordable lettings come from a sibling workbook; without it the rents still go out.
  let affordable = null;
  try {
    const a = (await ckan('rental-report-quarterly-affordable-rental-dwellings-by-lga')).filter((x) => /xlsx/i.test(x.format)).at(-1);
    const aw = XLSX.read(await get(a.url, 'buf'));
    affordable = lgaAffordable(XLSX.utils.sheet_to_json(aw.Sheets['All properties'], { header: 1 }));
  } catch (e) { console.error(`council-open affordable: ${e.message}`); }
  await save('rents-lga-vic.json', { source: 'https://discover.data.vic.gov.au/dataset/rental-report-quarterly-quarterly-median-rents-by-lga', ...out, affordable });
  return `${Object.keys(out.councils).length} councils, ${out.period}; affordable ${affordable ? Object.keys(affordable.councils).length : 0}`;
});

await part('waste', async () => {
  const list = await ckan('victorian-local-government-waste-data-dashboard');
  const r = list.filter((x) => /xlsx/i.test(x.format) && /\d{4}\.\d{2}/.test(x.name)).sort((a, b) => a.name.match(/\d{4}\.\d{2}/)[0].localeCompare(b.name.match(/\d{4}\.\d{2}/)[0])).at(-1);
  const w = XLSX.read(await get(r.url, 'buf'));
  // The newest data sheet is named "VLGAS v<release>", listed first after the release notes.
  const sheet = w.SheetNames.filter((n) => /^VLGAS v\d/.test(n)).sort().at(-1);
  const out = wasteByCouncil(XLSX.utils.sheet_to_json(w.Sheets[sheet]));
  if (!out || Object.keys(out.councils).length < 60) throw new Error('too few councils');
  await save('waste-vic.json', { source: 'https://discover.data.vic.gov.au/dataset/victorian-local-government-waste-data-dashboard', release: sheet.replace('VLGAS ', ''), ...out });
  return `${Object.keys(out.councils).length} councils, ${out.fy}, ${sheet}`;
});

await part('places', async () => {
  const ods = (host, id) => get(`https://data.${host}.vic.gov.au/api/explore/v2.1/catalog/datasets/${id}/exports/json?select=exclude(geo_shape)`);
  const out = {
    casey: { dogs: places.caseyDogs(await ods('casey', 'dog-friendly-spaces')), libraries: places.caseyLibraries(await ods('casey', 'libraries-copy')), kinders: places.caseyKinders(await ods('casey', 'city-of-casey-kindergarten-locations1')) },
    ballarat: { dogs: places.ballaratDogs(await ods('ballarat', 'dog-off-leash-areas')), playgrounds: places.ballaratPlay(await ods('ballarat', 'ballaratplaygrounds')), early: places.ballaratEarly(await ods('ballarat', 'early-learning-centres')) },
  };
  if (!out.casey.libraries.length || !out.ballarat.playgrounds.length) throw new Error('empty list');
  await save('places-council.json', out);
  return Object.entries(out).map(([c, o]) => `${c} ${Object.entries(o).map(([k, v]) => `${k} ${v.length}`).join(' ')}`).join(', ');
});
if (failed === 3) process.exit(1);
