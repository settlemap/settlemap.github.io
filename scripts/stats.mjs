// Suburb crime statistics for every state that publishes them as open data.
// Each state's offence names are mapped onto one shared set of groups so the
// suburb page reads the same everywhere. Writes data/stats.json.
//
//   NSW  BOCSAR SuburbData.zip (monthly)                    CC BY 4.0
//   VIC  Crime Statistics Agency, LGA criminal incidents    CC BY 4.0
//   SA   SA Police via data.sa.gov.au (daily rows)          CC BY
//   ACT  ACT Policing quarterly suburb tables               CC BY 4.0
//   QLD  QPS offences by council area (LGA), monthly         CC BY 4.0
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { yearTo } from '../public/lib/labels.js';
import { atLeast } from './lib/guard.mjs';

const XLSX = createRequire(import.meta.url)('xlsx');
const UA = 'SafeMapAustralia/1.0 (+https://safemapaustralia.github.io; reads government open data)';
const get = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
};
const title = (s) => s.trim().toLowerCase().replace(/(^|[\s\-'(])\p{L}/gu, (c) => c.toUpperCase());
const sum = (a) => a.reduce((x, y) => x + y, 0);

function newSuburb(map, name, extra = {}) {
  const key = name.toUpperCase().trim();
  return (map[key] ??= { name: title(name), total: 0, prev: 0, groups: {}, trend: null, ...extra });
}

// ---------- NSW ----------
function nswGroup(cat, sub) {
  if (cat === 'Theft') return /Break and enter/.test(sub) ? 'breakin' : sub === 'Fraud' ? 'fraud' : 'theft';
  return { Assault: 'assault', 'Sexual offences': 'sexual', Robbery: 'robbery', Homicide: 'homicide',
    'Malicious damage to property': 'damage', Arson: 'damage', 'Drug offences': 'drugs' }[cat] || 'other';
}
async function nsw() {
  const url = 'https://bocsarblob.blob.core.windows.net/bocsar-open-data/SuburbData.zip';
  const zip = join(tmpdir(), 'bocsar-suburb.zip');
  await writeFile(zip, Buffer.from(await (await get(url)).arrayBuffer()));
  const unzip = spawn('unzip', ['-p', zip]);
  const rl = createInterface({ input: unzip.stdout });
  const map = {};
  let months;
  for await (const line of rl) {
    const c = line.replace(/^"|"$/g, '').split('","');
    if (!months) { months = c.slice(3); continue; }
    const v = c.slice(3).map(Number);
    const last24 = v.slice(-24);
    const cur = sum(last24.slice(12)), prev = sum(last24.slice(0, 12));
    const s = newSuburb(map, c[0], { trend: new Array(12).fill(0) });
    s.total += cur; s.prev += prev;
    if (cur) s.groups[nswGroup(c[1], c[2])] = (s.groups[nswGroup(c[1], c[2])] || 0) + cur;
    last24.slice(12).forEach((x, i) => { s.trend[i] += x; });
  }
  const labels = months.slice(-12);
  return {
    meta: { period: `${labels[0]} – ${labels[11]}`, prevPeriod: `${months.at(-24)} – ${months.at(-13)}`, unit: 'month', labels,
      source: 'NSW Bureau of Crime Statistics and Research', url: 'https://bocsar.nsw.gov.au/statistics-dashboards/open-datasets/criminal-offences-data.html', licence: 'CC BY 4.0' },
    suburbs: map,
  };
}

// ---------- VIC ----------
function vicGroup(sub) {
  const code = sub.slice(0, 3);
  return { A20: 'assault', A50: 'robbery', B10: 'damage', B20: 'damage', B30: 'breakin', B40: 'theft', B50: 'fraud' }[code]
    || (code[0] === 'C' ? 'drugs' : 'other');
}
async function vic() {
  const pkg = (await (await get('https://discover.data.vic.gov.au/api/3/action/package_show?id=criminal-incident')).json()).result;
  const res = pkg.resources.filter((r) => /Criminal incident by LGA/i.test(r.name) && /\.xlsx$/i.test(r.url)).at(-1);
  const wb = XLSX.read(Buffer.from(await (await get(res.url)).arrayBuffer()), { sheets: ['Table 03'] });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets['Table 03']);
  const years = [...new Set(rows.map((r) => r.Year))].sort();
  const last = years.at(-1), prevY = years.at(-2);
  // Different towns can share a name (two Ascots: Ballarat and Greater Bendigo). The ABS locality list names them
  // "Ascot (Ballarat)"; when a row's LGA matches one of those, count it under that name instead of merging the towns.
  const loc = JSON.parse(await readFile(new URL('../data/localities.json', import.meta.url), 'utf8').catch(() => '{"items":[]}'));
  const dup = new Set(loc.items.filter((x) => x[1] === 'VIC' && / \(.+\)$/.test(x[0])).map((x) => x[0]));
  // A town that crosses into a third LGA (Hillside: Melton and Brimbank) follows its postcode to the right name.
  const byPc = new Map();
  for (const r of rows) { const n = `${String(r['Suburb/Town Name'] || '').trim()} (${String(r['Local Government Area'] || '').trim()})`; if (dup.has(n)) byPc.set(`${n.replace(/ \(.+\)$/, '')}|${r.Postcode}`, n); }
  const map = {};
  for (const r of rows) {
    let name = String(r['Suburb/Town Name'] || '').trim();
    if (!name) continue;
    const lga = String(r['Local Government Area'] || '').trim();
    name = dup.has(`${name} (${lga})`) ? `${name} (${lga})` : byPc.get(`${name}|${r.Postcode}`) || name;
    const s = newSuburb(map, name, { postcode: String(r.Postcode), trend: new Array(years.length).fill(0) });
    const n = Number(r['Incidents Recorded']) || 0;
    // CSA can list a suburb under more than one postcode (Carlton: 3053, plus a few rows under 3000).
    // Keep the postcode with the most incidents, not whichever row came first.
    const pc = (s.pcCount ??= {}); pc[r.Postcode] = (pc[r.Postcode] || 0) + n;
    s.trend[years.indexOf(r.Year)] += n;
    // Per offence group, per year, for the suburb pages' history (dropped from the map's copy at build).
    const g = vicGroup(r['Offence Subdivision']);
    ((s.groupTrend ??= {})[g] ??= new Array(years.length).fill(0))[years.indexOf(r.Year)] += n;
    if (r.Year === last) { s.total += n; s.groups[vicGroup(r['Offence Subdivision'])] = (s.groups[vicGroup(r['Offence Subdivision'])] || 0) + n; }
    if (r.Year === prevY) s.prev += n;
    if (n) s.lastSeen = Math.max(s.lastSeen || 0, r.Year);
  }
  // A town with CSA rows but none in the last two years still gets a page; it is flagged, never rated 0.
  for (const s of Object.values(map)) if (!s.total && !s.prev) s.noIncidents = true; else delete s.lastSeen;
  for (const s of Object.values(map)) if (s.pcCount) { s.postcode = String(Object.entries(s.pcCount).sort((a, b) => b[1] - a[1])[0][0]); delete s.pcCount; }
  const ye = rows[0]['Year ending'];
  return {
    meta: { period: yearTo(`${ye} ${last}`), prevPeriod: yearTo(`${ye} ${prevY}`), unit: 'year', labels: years.map(String), yearEnding: ye,
      source: 'Crime Statistics Agency Victoria', url: 'https://discover.data.vic.gov.au/dataset/criminal-incident', licence: 'CC BY 4.0' },
    suburbs: map,
  };
}

// ---------- SA ----------
const SA_GROUP = { 'THEFT': 'theft', 'ASSAULT': 'assault', 'PROPERTY DAMAGE': 'damage', 'SERIOUS CRIMINAL TRESPASS': 'breakin',
  'FRAUD AND RELATED OFFENCES': 'fraud', 'ROBBERY, BLACKMAIL, AND EXTORTION': 'robbery', 'HOMICIDE': 'homicide' };
function csvLine(line) {
  return [...line.matchAll(/("([^"]*(?:""[^"]*)*)"|[^,]*)(,|$)/g)].map((m) => (m[2] !== undefined ? m[2].replace(/""/g, '"') : m[1]));
}
async function sa() {
  const pkg = (await (await get('https://data.sa.gov.au/data/api/3/action/package_show?id=crime-statistics')).json()).result;
  const years = pkg.resources.filter((r) => /^Crime Statistics \d{4}-\d{2}$/.test(r.name.trim()) && /csv/i.test(r.format))
    .sort((a, b) => b.name.localeCompare(a.name)).slice(0, 2);
  const [cur, prev] = await Promise.all(years.map(async (r) => (await (await get(r.url)).text()).split(/\r?\n/).slice(1)));
  const map = {};
  const months = new Set();
  const rows = (lines) => lines.filter((l) => l.trim()).map(csvLine)
    .filter((c) => c[1] && !/NOT DISCLOSED/i.test(c[1]));
  const curRows = rows(cur);
  curRows.forEach((c) => { const [, m, y] = c[0].split('/'); months.add(`${y}-${m}`); });
  const mList = [...months].sort();
  for (const c of curRows) {
    const [, m, y] = c[0].split('/');
    const n = Number(c[6]) || 0;
    const s = newSuburb(map, c[1], { postcode: c[2], trend: new Array(mList.length).fill(0) });
    s.total += n;
    const g = SA_GROUP[c[4].trim()] || 'other';
    s.groups[g] = (s.groups[g] || 0) + n;
    s.trend[mList.indexOf(`${y}-${m}`)] += n;
  }
  for (const c of rows(prev)) newSuburb(map, c[1], { postcode: c[2], trend: new Array(mList.length).fill(0) }).prev += Number(c[6]) || 0;
  const label = (k) => new Date(`${k}-15`).toLocaleString('en-AU', { month: 'short', year: 'numeric' });
  return {
    meta: { period: years[0].name.replace('Crime Statistics ', 'FY '), prevPeriod: years[1].name.replace('Crime Statistics ', 'FY '), unit: 'month',
      labels: mList.map(label), source: 'SA Police (data.sa.gov.au)', url: 'https://data.sa.gov.au/data/dataset/crime-statistics', licence: 'CC BY' },
    suburbs: map,
  };
}

// ---------- ACT ----------
function actGroup(h) {
  if (/^TINs|^CINs/.test(h)) return null; // traffic / infringement notices, not reported crime
  if (/^Assault/.test(h)) return 'assault';
  if (/^Robbery/.test(h)) return 'robbery';
  if (/^Burglary/.test(h)) return 'breakin';
  if (/theft/i.test(h)) return 'theft';
  return { Homicide: 'homicide', 'Sexual Assault': 'sexual', 'Property damage': 'damage' }[h] || 'other';
}
async function act() {
  const wb = XLSX.read(Buffer.from(await (await get('https://www.data.act.gov.au/download/2egm-dieb/application%2Fvnd.openxmlformats-officedocument.spreadsheetml.sheet')).arrayBuffer()));
  const map = {};
  let quarters;
  for (const name of wb.SheetNames) {
    let group;
    for (const r of XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1 })) {
      if (r.length === 1 && typeof r[0] === 'string') { group = actGroup(r[0].trim()); continue; }
      if (r[0] == null && String(r[1] || '').includes(' Q')) { quarters = r.slice(1); continue; }
      if (!group || typeof r[0] !== 'string' || !quarters || /^total/i.test(r[0].trim())) continue;
      const v = r.slice(1, quarters.length + 1).map((x) => Number(x) || 0);
      const s = newSuburb(map, r[0], { trend: new Array(8).fill(0) });
      const cur = sum(v.slice(-4)), prev = sum(v.slice(-8, -4));
      s.total += cur; s.prev += prev;
      if (cur) s.groups[group] = (s.groups[group] || 0) + cur;
      v.slice(-8).forEach((x, i) => { s.trend[i] += x; });
    }
  }
  const q = quarters.slice(-8).map((x) => x.replace(/\s+\w{3}-\w{3}$/, ''));
  return {
    meta: { period: `${q[4]} – ${q[7]}`, prevPeriod: `${q[0]} – ${q[3]}`, unit: 'quarter', labels: q,
      source: 'ACT Policing (data.act.gov.au)', url: 'https://www.data.act.gov.au/d/2egm-dieb', licence: 'CC BY 4.0' },
    suburbs: map,
  };
}


// ---------- QLD (council areas, monthly) ----------
// The file mixes parent totals and their parts, so only these columns are used:
// "Other Homicide" already contains attempted murder, manslaughter etc.
async function qld() {
  const url = 'https://open-crime-data.s3-ap-southeast-2.amazonaws.com/Crime%20Statistics/LGA_Reported_Offences_Number.csv';
  const lines = (await (await get(url)).text()).trim().split(/\r?\n/);
  const H = csvLine(lines[0]);
  const col = (n) => { const i = H.indexOf(n); if (i < 0) throw new Error(`QLD column missing: ${n}`); return i; };
  const G = {
    homicide: ['Homicide (Murder)', 'Other Homicide'], assault: ['Assault'], sexual: ['Sexual Offences'], robbery: ['Robbery'],
    breakin: ['Unlawful Entry'], damage: ['Arson', 'Other Property Damage'],
    theft: ['Unlawful Use of Motor Vehicle', 'Other Theft (excl. Unlawful Entry)', 'Handling Stolen Goods'], fraud: ['Fraud'], drugs: ['Drug Offences'],
  };
  const TOTAL = ['Offences Against the Person', 'Offences Against Property', 'Other Offences'].map(col);
  const gi = Object.fromEntries(Object.entries(G).map(([g, ns]) => [g, ns.map(col)]));
  const MON = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
  const rows = lines.slice(1).map(csvLine).map((c) => ({ c, key: `20${c[1].slice(3)}-${MON[c[1].slice(0, 3)]}` }));
  const months = [...new Set(rows.map((r) => r.key))].sort();
  const cur = months.slice(-12), prev = months.slice(-24, -12);
  const map = {};
  for (const { c, key } of rows) {
    const v = (i) => Number(c[i]) || 0;
    const total = sum(TOTAL.map(v));
    const name = c[0].replace(/\s+(Aboriginal Shire|Shire|Regional|City|Town)?\s*Council$/i, '').replace(/\s*\(T\)$/, '').trim();
    const s = newSuburb(map, name, { kind: 'lga', trend: new Array(12).fill(0) });
    if (prev.includes(key)) s.prev += total;
    const i = cur.indexOf(key);
    if (i < 0) continue;
    s.total += total;
    s.trend[i] += total;
    let known = 0;
    for (const [g, cols] of Object.entries(gi)) { const n = sum(cols.map(v)); known += n; if (n) s.groups[g] = (s.groups[g] || 0) + n; }
    if (total - known) s.groups.other = (s.groups.other || 0) + total - known;
  }
  const label = (k) => new Date(`${k}-15`).toLocaleString('en-AU', { month: 'short', year: 'numeric' });
  return {
    meta: { period: `${label(cur[0])} – ${label(cur[11])}`, prevPeriod: `${label(prev[0])} – ${label(prev[11])}`, unit: 'month', level: 'lga',
      labels: cur.map(label), source: 'Queensland Police Service (data.qld.gov.au)', url: 'https://www.data.qld.gov.au/dataset/lga_reported_offences_number', licence: 'CC BY 4.0' },
    suburbs: map,
  };
}


// ---------- NT (police reporting regions, monthly) ----------
// No boundaries match these regions, so NT appears in Statistics only (not on the map).
function ntGroup(c) {
  const code = c.slice(0, 3).trim();
  return { '01': 'homicide', '02': 'assault', '03': 'sexual', '05': 'robbery', '061': 'breakin', '062': 'breakin', '07': 'theft', '11': 'damage' }[code]
    || { '01 ': 'homicide', '02 ': 'assault', '03 ': 'sexual', '05 ': 'robbery', '07 ': 'theft', '11 ': 'damage' }[c.slice(0, 3)] || 'other';
}
async function nt() {
  const r = (await (await get('https://data.nt.gov.au/api/3/action/package_search?q=crime+statistics&sort=metadata_modified+desc&rows=10')).json()).result.results;
  const pkg = r.find((p) => /^current-nt-crime-statistics-/.test(p.name));
  const res = pkg.resources.find((x) => /csv/i.test(x.format));
  const lines = (await (await get(res.url)).text()).trim().split(/\r?\n/);
  const H = csvLine(lines[0]).map((h) => h.trim());
  const I = (n) => H.indexOf(n);
  const rows = lines.slice(1).map(csvLine).map((c) => ({
    key: `${c[I('Year')]}-${String(c[I('Month number')]).padStart(2, '0')}`, cat: c[I('Offence category')],
    region: (c[I('Reporting Region')] || '').trim(), n: Number(c[I('Number of offences')]) || 0,
  })).filter((x) => x.region && !/^unknown$/i.test(x.region));
  const months = [...new Set(rows.map((x) => x.key))].sort();
  const cur = months.slice(-12), prev = months.slice(-24, -12);
  const map = {};
  for (const x of rows) {
    const s = newSuburb(map, x.region, { kind: 'region', trend: new Array(12).fill(0) });
    s.name = x.region; // keep the official spelling ("NT Balance")
    if (prev.includes(x.key)) s.prev += x.n;
    const i = cur.indexOf(x.key);
    if (i < 0) continue;
    s.total += x.n; s.trend[i] += x.n;
    const g = ntGroup(x.cat);
    s.groups[g] = (s.groups[g] || 0) + x.n;
  }
  const label = (k) => new Date(`${k}-15`).toLocaleString('en-AU', { month: 'short', year: 'numeric' });
  return {
    meta: { period: `${label(cur[0])} – ${label(cur[11])}`, prevPeriod: `${label(prev[0])} – ${label(prev[11])}`, unit: 'month', level: 'region',
      labels: cur.map(label), source: 'NT Police (data.nt.gov.au)', url: `https://data.nt.gov.au/dataset/${pkg.name}`, licence: 'CC BY' },
    suburbs: map,
  };
}

// ---------- run ----------
const outUrl = new URL('../data/stats.json', import.meta.url);
const prev = await readFile(outUrl, 'utf8').then(JSON.parse, () => null);
const out = { updated: new Date().toISOString(), states: {}, suburbs: [] };
for (const [state, fn] of Object.entries({ NSW: nsw, VIC: vic, QLD: qld, SA: sa, ACT: act, NT: nt })) {
  try {
    const { meta, suburbs } = await fn();
    const all = Object.values(suburbs);
    const list = all.filter((s) => s.total > 0 || s.prev > 0);
    const groups = {};
    for (const s of list) for (const [g, v] of Object.entries(s.groups)) groups[g] = (groups[g] || 0) + v;
    out.states[state] = { ...meta, count: list.length, total: sum(list.map((s) => s.total)), prevTotal: sum(list.map((s) => s.prev)), groups };
    for (const s of list) out.suburbs.push({ state, ...s });
    for (const s of all) if (s.noIncidents) out.suburbs.push({ state, ...s });
    console.log(`${state}: ${list.length} suburbs, ${meta.period}`);
  } catch (e) {
    console.log(`${state}: FAILED ${e.message}`);
    // Keep that state's previous figures rather than dropping it from Area safety until next week's run.
    if (prev?.states?.[state]) {
      out.states[state] = prev.states[state];
      out.suburbs.push(...prev.suburbs.filter((x) => x.state === state));
      console.log(`${state}: kept the previous figures (${prev.states[state].period})`);
    }
  }
}
if (!out.suburbs.length) { console.error('stats: no state could be read; previous file left in place'); process.exit(1); }
// Population, rate and band come from areas.mjs, which runs next. Carry the previous ones over so a failed
// areas run leaves the published file complete; areas.mjs overwrites them when it succeeds.
if (prev?.suburbs) {
  const old = new Map(prev.suburbs.map((x) => [`${x.state}|${x.name}`, x]));
  for (const x of out.suburbs) {
    const o = old.get(`${x.state}|${x.name}`); if (!o) continue;
    for (const k of ['pop', 'rate', 'band', 'typeRate', 'typeBand']) if (x[k] == null && o[k] != null) x[k] = o[k];
  }
}
await mkdir(new URL('../data/', import.meta.url), { recursive: true });
atLeast('stats suburbs', out.suburbs.length, 7000);
await writeFile(outUrl, JSON.stringify(out));
