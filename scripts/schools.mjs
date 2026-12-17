// School locations. NSW: government schools master dataset (data.nsw.gov.au, CC BY 4.0).
// QLD: State and non-state school details (data.qld.gov.au, CC BY 4.0). Latest file is May 2020.
// WA's list (DET-024) is CC BY-NC: not used, the site may become commercial.
// VIC: School Locations, all sectors (discover.data.vic.gov.au, CC BY 4.0).
// Writes data/schools.json { updated, schools: [{ name, level, years, sector, at, st, sub, pc, phone, web, enrol, lbote, indig, sel, gender, asOf }] }.
// level: primary | secondary | combined | special | other. sector: gov | catholic | independent.
// Results (NAPLAN, Year 12/ATAR) are not open data: ACARA's My School terms forbid republishing on a public site.
import { writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { nswLevel } from '../public/lib/labels.js';
const failed = [];

const UA = { 'User-Agent': 'SafeMapAustralia/1.0 (+https://settlemap.github.io)' };
const csvLine = (l) => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
async function csv(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const [head, ...lines] = (await res.text()).replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).map(csvLine);
  return lines.map((c) => Object.fromEntries(head.map((h, i) => [h, c[i]])));
}
const r5 = (n) => Math.round(n * 1e5) / 1e5;
const title = (x) => (x || '').trim().toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const levelOf = (t) => (/special|school for specific purposes|ssp/i.test(t) ? 'special' : /primary|infants/i.test(t) ? 'primary' : /secondary|high/i.test(t) ? 'secondary' : /central|community|p-12|k-12|combined|prep.*12|pri\/sec/i.test(t) ? 'combined' : 'other');
const sectorOf = (x) => (/catholic/i.test(x) ? 'catholic' : /independent/i.test(x) ? 'independent' : 'gov');
const num = (x) => (x === '' || x == null || isNaN(+x) ? undefined : +x);
const schools = [];
try {
  for (const r of await csv('https://data.nsw.gov.au/data/dataset/78c10ea3-8d04-4c9c-b255-bbf8547e37e7/resource/3e6d5f6a-055c-440d-a690-fc0537c31095/download/master_dataset.csv')) {
    if (!+r.Latitude) continue;
    schools.push({ name: r.School_name, level: nswLevel(levelOf(r.Level_of_schooling), r.School_subtype), years: r.School_subtype, sector: 'gov', at: [r5(+r.Latitude), r5(+r.Longitude)], st: 'NSW',
      sub: title(r.Town_suburb), pc: r.Postcode, phone: r.Phone ? `(02) ${r.Phone}` : undefined, web: r.Website || undefined,
      // No ICSEA: the NSW dataset excludes it from its CC BY licence (it is ACARA's, under My School terms).
      enrol: num(r.latest_year_enrolment_FTE), lbote: num(r.LBOTE_pct), indig: num(r.Indigenous_pct),
      sel: /selective/i.test(r.Selective_school) && !/not/i.test(r.Selective_school) ? r.Selective_school : undefined, oc: r.Opportunity_class === 'Y' || undefined,
      gender: /boys/i.test(r.School_gender) ? 'boys' : /girls/i.test(r.School_gender) ? 'girls' : undefined, asOf: (r.Date_extracted || '').slice(0, 4) });
  }
} catch (e) { console.log('NSW failed', e.message); failed.push('NSW'); }
try {
  for (const r of await csv('https://content.vic.gov.au/sites/default/files/2026-11/dv402-SchoolLocations2025.csv')) {
    if (!+r.Y || r.School_Status !== 'O') continue;
    schools.push({ name: r.School_Name, level: levelOf(r.School_Type === 'Pri/Sec' ? 'combined' : r.School_Type), sector: sectorOf(r.Education_Sector), at: [r5(+r.Y), r5(+r.X)], st: 'VIC',
      sub: title(r.Address_Town), pc: r.Address_Postcode, phone: r.Full_Phone_No || undefined, asOf: '2025' });
  }
} catch (e) { console.log('VIC failed', e.message); failed.push('VIC'); }
try {
  for (const r of await csv('https://www.data.qld.gov.au/dataset/0d7eee4a-2990-4195-9d3b-89f4af818e32/resource/5b39065c-df32-415c-994c-5ff12f8de997/download/centredetails_may_2020.csv')) {
    if (!+r.Latitude || r['Centre Status'] !== 'Open' || !/school/i.test(r['Centre Type'])) continue;
    const lv = `${r['Official Low Year Level']}–${r['Official High Year Level']}`.replace(/Year /g, '');
    const lo = r['Official Low Year Level'], hi = r['Official High Year Level'];
    const level = /special/i.test(r['Centre Type'] + r['Centre Name']) ? 'special' : /12|11|10/.test(hi) && /prep|1\b|kind/i.test(lo) ? 'combined' : /12|11|10|9/.test(hi) ? 'secondary' : 'primary';
    schools.push({ name: r['Centre Name'], level, years: lv, sector: r.Sector === 'State' ? 'gov' : sectorOf(r['Non-State Sector']), at: [r5(+r.Latitude), r5(+r.Longitude)], st: 'QLD',
      sub: r['Actual Address Line 3'] || undefined, pc: r['Actual Address Post Code'], phone: r['Phone Number'] || undefined,
      web: r['Internet Site'] ? (/^http/.test(r['Internet Site']) ? r['Internet Site'] : `https://${r['Internet Site']}`) : undefined,
      enrol: num(r['All Student Count']), asOf: '2020' });
  }
} catch (e) { console.log('QLD failed', e.message); failed.push('QLD'); }
// A state that failed would lose all its schools for a month: keep the previous file and try again next run.
if (failed.length && existsSync(new URL('../data/schools.json', import.meta.url))) { console.error(`schools: ${failed.join(', ')} failed; previous file kept`); process.exit(1); }
if (!schools.length) { console.error('schools: nothing read'); process.exit(1); }
await writeFile(new URL('../data/schools.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), schools }));
console.log('schools', schools.length);
