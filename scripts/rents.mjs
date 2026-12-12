// Current weekly rents per suburb from each state's rental bond data, all CC BY 4.0:
// NSW DCJ rent tables (by postcode, mapped to suburbs with the ABS 2021 locality-to-postcode correspondence in
// content/nsw-postcodes.json), Homes Victoria moving annual rents by suburb, SA private rent report by suburb.
// Writes data/rents.json, read by the Area page. Reports are quarterly, so update.mjs runs this weekly.
import { writeFile, readFile } from 'node:fs/promises';
import XLSX from 'xlsx';
import { nswRents, vicRents, saRents, periodOf } from './lib/rents.mjs';

// Plain agent: dffh.vic.gov.au drops requests whose user agent carries a web address (like cyber.gov.au).
const UA = { 'User-Agent': 'SafeMapAustralia/1.0' };
async function get(url, as = 'text') {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(180e3) });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return as === 'buf' ? Buffer.from(await res.arrayBuffer()) : res.text();
}
const sheets = (buf) => { const w = XLSX.read(buf); return Object.fromEntries(w.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(w.Sheets[n], { header: 1 })])); };
const ckan = async (api) => JSON.parse(await get(api)).result.resources;

export const SOURCES = {
  NSW: { name: 'NSW Department of Communities and Justice, Rent and Sales Report', link: 'https://dcj.nsw.gov.au/about-us/families-and-communities-statistics/housing-rent-and-sales/rent-and-sales-report.html', basis: 'postcode' },
  VIC: { name: 'Homes Victoria, Rental Report (moving annual median rent by suburb)', link: 'https://discover.data.vic.gov.au/dataset/rental-report-quarterly-moving-annual-rents-by-suburb-and-town', basis: 'year' },
  SA: { name: 'SA Housing Trust, Private Rent Report', link: 'https://data.sa.gov.au/data/dataset/private-rent-report', basis: 'quarter' },
};

const out = { NSW: {}, VIC: {}, SA: {} }, period = {}, status = {};

async function nsw() {
  const page = await get(SOURCES.NSW.link);
  const href = page.match(/href="([^"]*rent-tables-[^"]*\.xlsx)"/i)?.[1];
  if (!href) throw new Error('NSW: no rent table link on the page');
  const s = sheets(await get(new URL(href, SOURCES.NSW.link).href, 'buf'));
  const byPc = nswRents(s.Postcode), pcOf = JSON.parse(await readFile(new URL('../content/nsw-postcodes.json', import.meta.url), 'utf8'));
  for (const [sub, pc] of Object.entries(pcOf)) if (byPc[pc]) out.NSW[sub] = { ...byPc[pc], pc };
  period.NSW = periodOf(s.Postcode);
}
async function vic() {
  const list = await ckan('https://discover.data.vic.gov.au/api/3/action/package_show?id=rental-report-quarterly-moving-annual-rents-by-suburb-and-town');
  const { rents, period: p } = vicRents(sheets(await get(list.at(-1).url, 'buf'))); // newest is listed last
  out.VIC = rents; period.VIC = p;
}
async function sa() {
  const list = (await ckan('https://data.sa.gov.au/data/api/3/action/package_show?id=private-rent-report')).filter((r) => /\d{4}-\d{2}/.test(r.name)).sort((a, b) => (a.name > b.name ? 1 : -1));
  const now = sheets(await get(list.at(-1).url, 'buf')).Suburb, before = list.length > 4 ? sheets(await get(list.at(-5).url, 'buf')).Suburb : [];
  out.SA = saRents(now, before); period.SA = periodOf(now);
}

for (const [st, fn] of [['NSW', nsw], ['VIC', vic], ['SA', sa]]) {
  try { await fn(); status[st] = { ok: true, suburbs: Object.keys(out[st]).length }; }
  catch (e) { status[st] = { ok: false, error: String(e.message || e) }; console.error(`rents ${st}: ${e.message}`); }
}
// Keep a state's previous figures when its download failed this time.
const prev = await readFile(new URL('../data/rents.json', import.meta.url), 'utf8').then(JSON.parse).catch(() => null);
for (const st of Object.keys(out)) if (!status[st].ok && prev?.rents?.[st]) { out[st] = prev.rents[st]; period[st] = prev.period?.[st]; }
if (!Object.values(out).some((o) => Object.keys(o).length)) { console.error('rents: nothing read'); process.exit(prev ? 0 : 1); }
await writeFile(new URL('../data/rents.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), sources: SOURCES, period, status, rents: out }));
console.log('rents:', JSON.stringify(status), JSON.stringify(period));
