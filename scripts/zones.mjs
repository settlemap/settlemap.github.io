// Government school zones (catchments) for NSW, VIC, QLD and SA, all CC BY from the state open data portals.
// Writes data/zones.json (which zones cover each suburb's centre point, read by the Area page) and
// data/zones-<ST>.json (simplified zone outlines, loaded only when someone asks to see one on the map).
// Zones change once a year, so update.mjs runs this every 30 days.
import { writeFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readDbf, readShp, readKml, simplify, inRings, bbox } from './lib/shp.mjs';
import { zoneName } from './lib/zones.mjs';
import { atLeast } from './lib/guard.mjs';

const UA = { 'User-Agent': 'SafeMapAustralia/1.0 (+https://safemapaustralia.github.io)' };
const CKAN = {
  NSW: 'https://data.nsw.gov.au/data/api/3/action/package_show?id=nsw-education-school-intake-zones-catchment-areas-for-nsw-government-schools',
  VIC: 'https://discover.data.vic.gov.au/api/3/action/package_show?id=victorian-government-school-zones-2027',
  QLD: 'https://www.data.qld.gov.au/api/3/action/package_show?id=queensland-state-schools-geographic-information',
  SAP: 'https://data.sa.gov.au/data/api/3/action/package_show?id=school-zones-for-south-australian-govt-primary-schools',
  SAH: 'https://data.sa.gov.au/data/api/3/action/package_show?id=school-zones-for-south-australian-govt-high-schools',
};
export const SOURCES = {
  NSW: { name: 'NSW Department of Education, school intake zones', link: 'https://data.nsw.gov.au/data/dataset/nsw-education-school-intake-zones-catchment-areas-for-nsw-government-schools', finder: 'https://education.nsw.gov.au/school-finder' },
  VIC: { name: 'Victorian Department of Education, school zones 2027', link: 'https://discover.data.vic.gov.au/dataset/victorian-government-school-zones-2027', finder: 'https://www.findmyschool.vic.gov.au' },
  QLD: { name: 'Queensland Department of Education, state school catchments 2026', link: 'https://www.data.qld.gov.au/dataset/queensland-state-schools-geographic-information', finder: 'https://schoolsdirectory.eq.edu.au' },
  SA: { name: 'SA Department for Education, school zones 2025', link: 'https://data.sa.gov.au/data/dataset/school-zones-for-south-australian-govt-primary-schools', finder: 'https://www.education.sa.gov.au/parents-and-families/enrol-school-or-preschool/school-zones-and-capacity-management' },
};

async function resources(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return (await res.json()).result.resources;
}
async function download(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(300e3) });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
// Newest resource whose URL matches.
const pick = (list, re) => list.filter((r) => re.test(r.url)).sort((a, b) => (b.url > a.url ? 1 : -1))[0]?.url;

const dir = await mkdtemp(join(tmpdir(), 'zones-'));
const unzip = async (buf, name) => { const f = join(dir, name); await writeFile(f, buf); execFileSync('unzip', ['-oq', f, '-d', join(dir, name + '.d')]); return join(dir, name + '.d'); };
const shpPair = async (d, base) => ({ rows: readDbf(await readFile(join(d, base + '.dbf'))), shapes: readShp(await readFile(join(d, base + '.shp'))) });

const zones = []; // { st, lv: 'p' | 's', n, rings }
const add = (st, lv, n, rings) => { if (n && rings.length) zones.push({ st, lv, n: zoneName(st, n), rings }); };
const status = {};

async function nsw() {
  const d = await unzip(await download(pick(await resources(CKAN.NSW), /catchments\.zip$/)), 'nsw.zip');
  for (const [file, lv] of [['catchments_primary', 'p'], ['catchments_secondary', 's']]) {
    const { rows, shapes } = await shpPair(d, file);
    rows.forEach((r, i) => add('NSW', lv, r.USE_DESC, shapes[i]));
  }
}
async function vic() {
  const d = await unzip(await download(pick(await resources(CKAN.VIC), /\.zip$/i)), 'vic.zip');
  for (const [file, lv] of [['Primary_Integrated_2027.geojson', 'p'], ['Secondary_Integrated_Year7_2027.geojson', 's']]) {
    const gj = JSON.parse(await readFile(join(d, file), 'utf8'));
    for (const f of gj.features) {
      const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      add('VIC', lv, f.properties.School_Name, polys.flat());
    }
  }
}
async function qld() {
  const list = await resources(CKAN.QLD);
  for (const [re, lv] of [[/primary_catchments_\d+\.kml$/, 'p'], [/junior_secondary_catchments_\d+\.kml$/, 's']]) {
    for (const z of readKml((await download(pick(list, re))).toString('utf8'))) add('QLD', lv, z.name, z.rings);
  }
}
async function sa() {
  for (const [api, lv] of [[CKAN.SAP, 'p'], [CKAN.SAH, 's']]) {
    const d = await unzip(await download(pick(await resources(api), /zones\d{4}ey\.zip$/i)), `sa-${lv}.zip`);
    const base = execFileSync('ls', [d]).toString().split('\n').find((f) => /\.shp$/i.test(f)).replace(/\.shp$/i, '');
    const { rows, shapes } = await shpPair(d, base);
    rows.forEach((r, i) => add('SA', lv, r.school, shapes[i]));
  }
}

for (const [st, fn] of [['NSW', nsw], ['VIC', vic], ['QLD', qld], ['SA', sa]]) {
  try { await fn(); status[st] = { ok: true, zones: zones.filter((z) => z.st === st).length }; }
  catch (e) { status[st] = { ok: false, error: String(e.message || e) }; console.error(`zones ${st}: ${e.message}`); }
}
await rm(dir, { recursive: true, force: true });

const prev = await readFile(new URL('../data/zones.json', import.meta.url), 'utf8').then(JSON.parse).catch(() => null);
if (!zones.length) { console.error('zones: nothing read, keeping the old files'); process.exit(prev ? 0 : 1); }

// Simplify (about 40 m) and round to 4 decimals (about 10 m); drop slivers left after simplifying.
for (const z of zones) {
  z.rings = z.rings.map((r) => simplify(r, 0.0004).map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)])).filter((r) => r.length >= 4);
  z.bb = bbox(z.rings);
}
const list = zones.filter((z) => z.rings.length);

// Suburb centre points -> zones that cover them.
const locs = JSON.parse(await readFile(new URL('../data/localities.json', import.meta.url), 'utf8')).items;
const at = {};
for (const [name, st, lat, lon] of locs) {
  const hit = [];
  list.forEach((z, i) => { if (z.st === st && lon >= z.bb[0] && lon <= z.bb[2] && lat >= z.bb[1] && lat <= z.bb[3] && inRings(z.rings, lon, lat)) hit.push(i); });
  if (hit.length) at[`${name}|${st}`] = hit;
}

const updated = new Date().toISOString();
atLeast('school zones', list.length, 4500);
await writeFile(new URL('../data/zones.json', import.meta.url), JSON.stringify({
  updated, sources: SOURCES, status, zones: list.map((z) => [z.st, z.lv, z.n]), at }));
for (const st of Object.keys(SOURCES)) {
  const geo = {};
  list.forEach((z, i) => { if (z.st === st) geo[i] = z.rings; });
  if (Object.keys(geo).length) await writeFile(new URL(`../data/zones-${st}.json`, import.meta.url), JSON.stringify({ updated, geo }));
}
console.log(`zones: ${list.length} zones, ${Object.keys(at).length} suburbs`, JSON.stringify(status));
