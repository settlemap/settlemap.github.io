// One JSON file per VIC suburb for the suburb pages: data/suburbs/vic/<slug>.json, plus data/suburbs/vic/index.json
// and data/suburbs/sources.json. Built from what stats/crashes/rents/census/zones/hospitals already wrote, plus
// planning lookups at each suburb's centre on Vicmap Planning (CC BY 4.0). The lookups are slow (3 requests a
// suburb), so they are kept in data/planning-vic.json and reused for 30 days.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { LANG_NAMES, km } from '../public/lib/labels.js';
import { slugs, crimeAnswer, crashAnswer, planningAnswers, rentAnswer, peopleAnswer, nearestEd, otherEds, childrensEd, neighbours } from './lib/suburbs.mjs';
import { peopleBaseline, rentRow } from './lib/suburbs.mjs';
import XLSX from 'xlsx';
import { parseSales, salesAnswer } from './lib/sales.mjs';
import { foodAnswer } from './lib/food.mjs';
import { airAnswer } from './lib/air-vic.mjs';
import { isHub } from '../public/lib/hubs.js';
import { transportAnswer } from './lib/transport.mjs';
import { schoolsNear, schoolSlug } from './lib/schools-near.mjs';
import { refilter } from './lib/photos.mjs';

const D = (f) => new URL(`../data/${f}`, import.meta.url);
const read = async (f) => JSON.parse(await readFile(D(f), 'utf8'));
const UA = { 'User-Agent': 'SettleMapAustralia/1.0 (+https://safemapaustralia.github.io)' };
const WMS = 'https://opendata.maps.vic.gov.au/geoserver/wms?service=WMS&version=1.1.1&request=GetFeatureInfo&srs=EPSG:4326&width=11&height=11&x=5&y=5&info_format=application/json&feature_count=50';
const MONTH = 30 * 864e5;

async function info(layer, [lat, lon]) {
  const b = [lon - 0.0005, lat - 0.0005, lon + 0.0005, lat + 0.0005].join(',');
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${WMS}&layers=open-data-platform:${layer}&query_layers=open-data-platform:${layer}&bbox=${b}`, { headers: UA, signal: AbortSignal.timeout(30e3) });
      if (r.ok) return (await r.json()).features.map((f) => f.properties);
    } catch {}
    await new Promise((ok) => setTimeout(ok, 2000 * (i + 1)));
  }
  return null;
}
async function lookup(at) {
  const [ov, zn, bpa] = await Promise.all([info('plan_overlay', at), info('plan_zone', at), info('bushfire_prone_area', at)]);
  if (!ov || !zn) return null;
  return { overlays: ov.map((p) => ({ scheme: p.scheme_code, code: p.zone_code })), zones: zn.map((p) => p.zone_code), bpa: bpa ? bpa.length > 0 : null, at: Date.now() };
}

const stats = await read('stats.json');
const meta = stats.states.VIC;
// Small localities have counts but no rate and no centre in stats.json: take their centre from the ABS locality list.
const loc = await read('localities.json').catch(() => ({ items: [] }));
const locAt = new Map(loc.items.filter((x) => x[1] === 'VIC').map((x) => [x[0].toLowerCase(), [x[2], x[3]]]));
const subs = stats.suburbs.filter((s) => s.state === 'VIC').map((s) => (s.c ? s : { ...s, c: locAt.get(s.name.toLowerCase()) })).filter((s) => s.c);
const only = process.argv[2]; // e.g. "Box Hill": build just this one (handy while designing)
const crashes = await read('crashes.json');
const vicCrash = crashes.points.filter((p) => p[4] === 'VIC');
const rents = await read('rents.json').catch(() => null);
const census = await read('census.json').catch(() => null);
// Earlier Census years, only where the boundary held (scripts/census-history.mjs); languages get 2021 codes so names translate.
const withHistory = (p, h) => p && { ...p, history: h ? [{ ...h, source: 'abs-census-2016', languages: h.languages.map((l) => ({ code: langCode.get(l.name) ?? null, ...l })) }] : null };
const census16 = await read('census-2016.json').catch(() => null);
const langCode = new Map(Object.entries(LANG_NAMES).map(([k, v]) => [v[0], k]));
const zones = await read('zones.json').catch(() => null);
const hosp = await read('hospitals.json').catch(() => null);
const geo = await read('areas.geojson').catch(() => null);
const outline = new Map((geo?.features || []).filter((f) => f.properties.st === 'VIC').map((f) => [f.properties.n.toLowerCase(), f.geometry]));
const cache = await read('planning-vic.json').catch(() => ({}));
const photoCache = await read('photos-vic.json').catch(() => ({}));
const fireCache = await read('fires-vic.json').catch(() => ({}));
const schoolFile = await read('schools-vic.json').catch(() => null), schoolList = schoolFile?.schools || [], schoolEnrolYear = schoolFile?.enrolYear || null;
const stops = await read('transport-vic.json').catch(() => null);
// Arrive-by-9-am times to common destinations (scripts/commute-to.mjs).
const reach = await read('commute-vic.json').catch(() => null);
const reachOf = (id) => { const v = reach?.suburbs?.[id]; return v ? { day: reach.day, arriveBy: reach.arriveBy, source: 'ptv-gtfs', to: reach.dests.map((d, i) => (v[i] ? { id: d.id, en: d.en, zh: d.zh, min: v[i][0], leave: v[i][1], kind: v[i][2], route: v[i][3], legs: v[i][4] } : { id: d.id, en: d.en, zh: d.zh, min: null })) } : null; };
const food = await read('food-vic.json').catch(() => null);
const airVic = await read('air-vic.json').catch(() => null);
const areaVic = await read('area-vic.json').catch(() => null);
// Valuer-General sale medians: the yearly time-series workbooks, downloaded by hand into content/sales (the site blocks scripts).
const salesTable = async (f) => parseSales(XLSX.utils.sheet_to_json(XLSX.read(await readFile(new URL(`../content/sales/${f}`, import.meta.url))).Sheets.Sheet1, { header: 1 }));
const houses = await salesTable('houses-by-suburb-2015-2025.xlsx').catch(() => null), units = await salesTable('units-by-suburb-2015-2025.xlsx').catch(() => null);
const civicCache = await read('civic-vic.json').catch(() => ({}));
const nearbyCache = await read('nearby-vic.json').catch(() => ({}));

const ids = new Map(slugs(subs).map((sl, i) => [subs[i], `vic/${sl}`]));
const rates = subs.map((s) => s.rate);
const todo = subs.filter((s) => !only || s.name.toLowerCase() === only.toLowerCase());
// Planning lookups, four at a time, only where the cache is missing or a month old.
// Capped per run (CI has a 15-minute limit per script); the rest are picked up by the next runs.
const stale = todo.filter((s) => !cache[ids.get(s)] || Date.now() - cache[ids.get(s)].at > MONTH).slice(0, +(process.env.PLANNING_BATCH || 900));
let done = 0, failed = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (stale.length) {
    const s = stale.shift();
    const r = await lookup(s.c);
    if (r) cache[ids.get(s)] = r; else failed++;
    if (++done % 100 === 0) { console.log(`planning ${done}`); await writeFile(D('planning-vic.json'), JSON.stringify(cache)); }
  }
}));
await writeFile(D('planning-vic.json'), JSON.stringify(cache));

await mkdir(D('suburbs/vic'), { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const index = [];
// One small row per suburb for the map page's suburb finder, from the same answers the suburb pages show.
// [id, crimePct, rent {1br,2br,3h}, bpa, flood, govSchoolKm, edKm, hub]: crimePct is the suburb page's figure
// (share of other rated VIC suburbs with a LOWER rate, 0-100, so higher means more crime); bpa and flood are the
// centre-point checks (true/false, null = no data); distances are straight-line km from the centre, 1 decimal.
const finder = [], govSchools = schoolList.filter((x) => x[2] === 'gov');
const yes = (a) => (a?.status === 'in' ? true : a?.status === 'out' ? false : null);
for (const s of todo) {
  const id = ids.get(s), key = s.name.toLowerCase();
  const near = s.c ? schoolsNear(s.c, schoolList) : [];
  const zoneHits = (zones?.at?.[`${s.name}|VIC`] || []).map((i) => ({ i, z: zones.zones[i] }));
  // The zoned school's page: the open school of that name nearest the suburb centre (names can repeat).
  const zonePath = (name) => { const m = s.c && schoolList.filter((x) => x[1] === name).sort((a, b) => km(s.c, [a[4], a[5]]) - km(s.c, [b[4], b[5]]))[0]; return m ? `/school/${schoolSlug(m[0], m[1])}/` : null; };
  const zone = (lv) => { const h = zoneHits.find((x) => x.z[1] === lv); return h ? { name: h.z[2], zoneId: h.i, ...(zonePath(h.z[2]) ? { path: zonePath(h.z[2]) } : {}) } : null; };
  const rec = {
    id, state: 'VIC', name: s.name, postcode: s.postcode || null, centre: s.c, updated: today,
    checks: { centre: s.c }, outline: outline.get(key) || null,
    pop: { value: s.pop ?? null, source: 'csa-vic' },
    flags: { commercialCentre: null, smallPop: s.pop != null && s.pop < 1000 },
    answers: { crime: crimeAnswer(s, rates, { median: meta.median, periodEnd: '2026-06', labels: meta.labels }), crashes: crashAnswer(s.c, vicCrash, crashes.sources?.VIC || ''), ...planningAnswers(cache[id]) },
    renting: rentAnswer(rentRow(rents?.rents?.VIC, key), rents?.period?.VIC || rents?.sources?.VIC || null),
    schools: zoneHits.length || near.length ? { primary: zoneHits.length ? zone('p') : null, secondary: zoneHits.length ? zone('s') : null, near, source: 'vic-school-zones', nearSource: 'vic-school-locations', ...(schoolEnrolYear ? { enrolYear: schoolEnrolYear, enrolSource: 'vic-school-enrolments' } : {}) } : null,
    health: hosp ? { nearestEd: nearestEd(s.c, hosp.hospitals), otherEds: otherEds(s.c, hosp.hospitals), childrensEd: childrensEd(s.c, hosp.hospitals) } : null,
    people: withHistory(peopleAnswer(census?.suburbs?.[`${key}|VIC`], LANG_NAMES), census16?.suburbs?.[key]),
    neighbours: neighbours(s, subs, ids),
    photos: refilter(photoCache[id]?.photos),
    fires: fireCache[id]?.fires || null,
    nearby: nearbyCache[id]?.nearby || null,
    civic: civicCache[id]?.civic || null,
    transport: stops && s.c ? transportAnswer(s.c, stops, outline.get(key) || null) : null,
    commute: reachOf(String(id).split('/').pop()),
    noise: areaVic?.[key] ? { ...areaVic[key].noise, metres: 200, source: 'vicmap-transport' } : null,
    green: areaVic?.[key] && areaVic[key].openSpace != null ? { openSpaceShare: areaVic[key].openSpace, canopy: null, source: 'veac-open-space' } : null,
    air: airVic && s.c ? airAnswer(s.c, airVic) : null,
    food: food && s.c ? foodAnswer(s.c, food.places) : null,
    sales: houses || units ? salesAnswer(s.name, houses, units) : null,
    residents: null,
  };
  await writeFile(D(`${id.replace('vic/', 'suburbs/vic/')}.json`), JSON.stringify(rec));
  index.push([id, s.name, s.postcode || '', s.band ?? null]);
  const bt = rec.renting?.byType, gov = s.c && govSchools.length ? Math.min(...govSchools.map((x) => km(s.c, [x[4], x[5]]))) : null;
  finder.push([id, rec.answers.crime?.percentile ?? null, bt ? { '1br': bt['1br'], '2br': bt['2br'], '3h': bt['3house'] } : null,
    yes(rec.answers.bushfire), yes(rec.answers.flood), gov == null ? null : Math.round(gov * 10) / 10, rec.health?.nearestEd?.km ?? null, isHub(id)]);
}
if (!only) await writeFile(D('suburbs/vic/_finder.json'), JSON.stringify(finder));
if (!only) await writeFile(D('suburbs/vic/index.json'), JSON.stringify({ updated: today, suburbs: index }));
// Every rated VIC suburb as [rate, band], low to high, for the 'where this sits' strip; shared so pages don't embed it.
// Seasonal health cards (thunderstorm asthma, hay fever), written from the Better Health Channel pages they cite.
if (!only) await writeFile(D('suburbs/vic/_health-seasons.json'), await readFile(new URL('../content/vic-health-seasons.json', import.meta.url), 'utf8'));
if (!only) await writeFile(D('suburbs/vic/_baseline.json'), JSON.stringify(peopleBaseline(subs.map((x) => peopleAnswer(census?.suburbs?.[`${x.name.toLowerCase()}|VIC`], LANG_NAMES)))));
await writeFile(D('suburbs/vic/_rates.json'), JSON.stringify(subs.filter((x) => x.rate != null).map((x) => [x.rate, x.band]).sort((a, b) => a[0] - b[0])));
await writeFile(D('suburbs/sources.json'), JSON.stringify({
  'csa-vic': { name: 'Crime Statistics Agency Victoria', url: meta.url, licence: 'CC BY 4.0', updated: meta.period },
  'vic-crash': { name: 'Victoria Road Crash Data (Department of Transport and Planning)', url: 'https://opendata.transport.vic.gov.au/dataset/bb77800e-1857-4edc-bf9e-e188437a1c8e', licence: 'CC BY 4.0', updated: crashes.sources?.VIC || '' },
  'vicmap-planning': { name: 'Vicmap Planning (planning scheme zones and overlays)', url: 'https://discover.data.vic.gov.au/dataset/vicmap-planning-planning-scheme-overlay-polygon', licence: 'CC BY 4.0', updated: today },
  'vic-bpa': { name: 'Bushfire Prone Areas (Vicmap)', url: 'https://discover.data.vic.gov.au/dataset/designated-bushfire-prone-area-bpa', licence: 'CC BY 4.0', updated: today },
  'dffh-rental-report': { name: 'Homes Victoria, Rental Report (moving annual median rent, new lettings)', url: 'https://discover.data.vic.gov.au/dataset/rental-report-quarterly-moving-annual-rents-by-suburb-and-town', licence: 'CC BY 4.0', updated: rents?.period?.VIC || '' },
  'vic-school-zones': { name: zones?.sources?.VIC?.name || 'Victorian Department of Education, school zones', url: zones?.sources?.VIC?.link || '', licence: 'CC BY 4.0', updated: '2027 zones' },
  'aihw-myhospitals': { name: 'AIHW MyHospitals, emergency department times', url: 'https://www.aihw.gov.au/myhospitals', licence: 'CC BY 4.0', updated: (hosp?.period?.[1] || '').slice(0, 7), periodStart: (hosp?.period?.[0] || '').slice(0, 7) }, // year-months, so the page can localise them
  'vic-school-enrolments': { name: 'Department of Education, All Schools FTE Enrolments (February census)', url: 'https://discover.data.vic.gov.au/dataset?q=all-schools-fte-enrolments', licence: 'CC BY 4.0' },
  'vic-school-locations': { name: 'Department of Education, School Locations (open schools)', url: 'https://discover.data.vic.gov.au/dataset/school-locations-2026', licence: 'CC BY 4.0' },
  'vicmap-transport': { name: 'Vicmap Transport: freeways, highways, arterial roads and open railways', url: 'https://discover.data.vic.gov.au/dataset/vicmap-transport', licence: 'CC BY 4.0', updated: 'monthly' },
  'veac-open-space': { name: 'VEAC Metropolitan Melbourne Open Space Inventory (public open space, utilities excluded)', url: 'https://discover.data.vic.gov.au/dataset/veac-metropolitan-melbourne-open-space-inventory', licence: 'CC BY 4.0' },
  'epa-airwatch': { name: 'EPA Victoria AirWatch: validated hourly air readings by site (yearly)', url: 'https://discover.data.vic.gov.au/dataset/epa-air-watch-all-sites-air-quality-hourly-averages-yearly', licence: 'CC BY 4.0', updated: 'yearly' },
  osm: { name: 'OpenStreetMap: places to eat and things to do (Geofabrik extract for Victoria)', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0, © OpenStreetMap contributors', updated: 'monthly' },
  'vgv-property-sales': { name: 'Valuer-General Victoria, Victorian Property Sales Report: median house and unit prices by suburb (yearly)', url: 'https://discover.data.vic.gov.au/dataset/victorian-property-sales-report-median-house-by-suburb-time-series', licence: 'CC BY 4.0', updated: '2025' },
  'ptv-gtfs': { name: 'Department of Transport and Planning, PTV GTFS Schedule (stops)', url: 'https://discover.data.vic.gov.au/dataset/gtfs-schedule', licence: 'CC BY 4.0' },
  'vicmap-admin': { name: 'Vicmap Admin: council, ward (2024) and state electoral boundaries (2022)', url: 'https://discover.data.vic.gov.au/dataset/vicmap-admin', licence: 'CC BY 4.0' },
  'vicmap-foi': { name: 'Vicmap Features of Interest (DEECA)', url: 'https://discover.data.vic.gov.au/dataset/vicmap-features-of-interest', licence: 'CC BY 4.0' },
  'deeca-fire-history': { name: 'DEECA Fire History Records of Fires across Victoria (bushfires only)', url: 'https://discover.data.vic.gov.au/dataset/fire-history-records-of-fires-across-victoria', licence: 'CC BY 4.0' },
  'abs-census-2016': { name: 'ABS Census of Population and Housing 2016 (State Suburbs), matched to 2021 suburbs by name and area', url: 'https://www.abs.gov.au/census/find-census-data/datapacks', licence: 'CC BY 4.0', updated: '2016' },
  'abs-census-2021': { name: 'ABS Census of Population and Housing 2021, SEIFA 2021', url: 'https://www.abs.gov.au/census/find-census-data', licence: 'CC BY 4.0', updated: '2021' },
}, null, 1));
console.log(`suburbs: ${index.length || todo.length} written, planning lookups failed ${failed}`);
