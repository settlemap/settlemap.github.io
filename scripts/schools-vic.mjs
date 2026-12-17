// Every open Victorian school with its sector, type and position: the Department of Education's School Locations
// list on data.vic (CC BY 4.0), newest year, plus each school's February FTE enrolments (same publisher, CC BY 4.0).
// Writes data/schools-vic.json { year, enrolYear, schools: [[no, name, sector, type, lat, lng, enrolled?]], details: { no: [address, town, postcode, phone, lga] } }.
import { writeBoth } from './lib/derived.mjs';
import { parseSchools, parseEnrolments, schoolKey, parseSchoolDetails } from './lib/schools-near.mjs';

const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const pkgs = (await (await fetch('https://discover.data.vic.gov.au/api/3/action/package_search?q=name:school-locations-*&rows=20', { headers: UA })).json()).result.results
  .filter((p) => /^school-locations-\d{4}$/.test(p.name)).sort((a, b) => (a.name < b.name ? 1 : -1));
const pkg = pkgs[0];
if (!pkg) throw new Error('no School Locations dataset found');
const res = await fetch(pkg.resources.find((r) => /csv/i.test(r.format)).url, { headers: UA, signal: AbortSignal.timeout(120e3) });
if (!res.ok) throw new Error(`school locations ${res.status}`);
// The file is not always UTF-8: read it as Windows-1252 when UTF-8 leaves broken characters (St Mary’s).
const buf = await res.arrayBuffer(), u8 = new TextDecoder('utf-8').decode(buf);
const csv = u8.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(buf) : u8, schools = parseSchools(csv), details = parseSchoolDetails(csv);
if (schools.length < 1500) throw new Error(`only ${schools.length} schools parsed`);
const epkg = (await (await fetch('https://discover.data.vic.gov.au/api/3/action/package_search?q=name:all-schools-fte-enrolments-*&rows=30', { headers: UA })).json()).result.results
  .map((p) => ({ p, y: (p.name.match(/(\d{4})-victoria$/) || [])[1] })).filter((x) => x.y).sort((a, b) => b.y - a.y)[0];
let enrolYear = null;
if (epkg) {
  const r = epkg.p.resources.find((x) => /csv/i.test(x.format));
  const er = r && await fetch(r.url, { headers: UA, signal: AbortSignal.timeout(120e3) });
  if (er?.ok) {
    const enrol = parseEnrolments(await er.text()), nos = schools.reduce((m, s) => m.set(s[0], (m.get(s[0]) || 0) + 1), new Map()),
      get = (s) => enrol[schoolKey(s[2], s[0])] ?? (nos.get(s[0]) === 1 ? enrol[s[0]] : undefined), hit = schools.filter(get).length;
    if (hit > schools.length * 0.8) { for (const s of schools) if (get(s)) s.push(get(s)); enrolYear = epkg.y; }
    else console.warn(`enrolments: only ${hit} of ${schools.length} schools matched, left out`);
  } else console.warn(`enrolments: download failed ${er?.status}`);
}
await writeBoth('schools-vic.json', JSON.stringify({ updated: new Date().toISOString(), year: pkg.name.slice(-4), enrolYear, schools, details }));
console.log(`schools: ${schools.length} open schools (${pkg.name}), enrolments ${enrolYear || 'none'}`);
