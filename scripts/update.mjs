// One update run for the hosted site (GitHub Actions: on every push, or by hand; a timer can be added later).
// Each run starts with an empty data/ folder, so it first downloads the files the live site serves now:
// the 90-day incident archive, the 30-day news window and the place cache carry on from there.
// Then it refreshes what is due: each job runs when its last run (runs.json) is older than its interval,
// so feeds are read as often as their data changes, however often or rarely the workflow itself runs.
// A file that is missing (first deploy, or the live site was down) is always rebuilt.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync, readdirSync, readFileSync, copyFileSync, cpSync } from 'node:fs';
import { nightFactor, codeDue } from './lib/schedule.mjs';
import { RECORDS } from './lib/archive-plan.mjs';

const SITE = (process.env.SITE_URL || '').replace(/\/$/, '');
const data = new URL('../data/', import.meta.url);
mkdirSync(data, { recursive: true });

const FILES = ['news.json', 'media.json', 'incidents.json', 'roads.json', 'hotspots.json', 'air.json',
  'quakes.json', 'beaches.json', 'localities.json', 'census.json', 'census-2016.json', 'hospitals.json', 'rents.json', 'firedanger.json', 'eatsafe.json', 'toilets.json', 'toilets-NSW.json', 'toilets-VIC.json', 'toilets-QLD.json', 'toilets-SA.json', 'toilets-WA.json', 'toilets-TAS.json', 'toilets-ACT.json', 'toilets-NT.json', 'zones.json', 'zones-NSW.json', 'zones-VIC.json', 'zones-QLD.json', 'zones-SA.json',
  'translations.json', 'stats.json', 'areas.geojson', 'crashes.json', 'schools.json', 'cameras.json', 'health.json', 'runs.json', 'planning-vic.json', 'photos-vic.json', 'fires-vic.json', 'nearby-vic.json', 'schools-vic.json', 'civic-vic.json', 'transport-vic.json', 'food-vic.json', 'air-vic.json', 'area-vic.json', 'punctuality-vic.json', 'firedanger-vic.json', 'air-epa-vic.json', 'fuel-vic.json', 'fuel-history-vic.json', 'punctuality-lines-vic.json', 'disruptions-vic.json', 'dz-history-vic.json', 'road-history-vic.json', 'beaches-vic.json', 'air-history-vic.json', 'liquor-vic.json', 'pokies-vic.json', 'psr-vic.json', 'bins-casey.json', 'lines-vic.json', 'rents-lga-vic.json', 'waste-vic.json', 'places-council.json', 'news-council.json'];
// In CI a run without the live site's files would rebuild every archive from nothing and publish that.
if (!SITE && process.env.GITHUB_ACTIONS) { console.error('SITE_URL is not set: refusing to rebuild from nothing'); process.exit(1); }
// A file the site doesn't have yet (404) is built below. A file the site has but we couldn't fetch (network
// error, 5xx) stops the run before anything is published: rebuilding the 90-day archive, the news window,
// the place cache or the translations from empty would publish a worse copy over the good one.
const unreachable = [];
if (SITE) await Promise.all(FILES.map(async (f) => {
  if (existsSync(new URL(f, data))) return;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${SITE}/${f}`, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(60e3) });
      if (r.ok) { writeFileSync(new URL(f, data), Buffer.from(await r.arrayBuffer())); return; }
      if (r.status === 404) return;
    } catch { /* retried */ }
    await new Promise((res) => setTimeout(res, 3000 * (i + 1)));
  }
  unreachable.push(f);
}));
if (unreachable.length) { console.error(`live site files unreachable: ${unreachable.join(', ')}; nothing published`); process.exit(1); }
// Our own records exist nowhere else: if the live site lost one, carry on from its newest copy in the
// data-archive branch instead of starting the record again from nothing.
const REPO = process.env.GITHUB_REPOSITORY;
if (REPO) await Promise.all(RECORDS.filter((f) => !existsSync(new URL(f, data))).map(async (f) => {
  try {
    const list = await fetch(`https://api.github.com/repos/${REPO}/contents/records/${f.replace(/\.json$/, '')}?ref=data-archive`, { signal: AbortSignal.timeout(30e3) }).then((r) => (r.ok ? r.json() : []));
    const last = list.map((x) => x.name).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().at(-1);
    if (!last) return;
    const r = await fetch(`https://raw.githubusercontent.com/${REPO}/data-archive/records/${f.replace(/\.json$/, '')}/${last}`, { signal: AbortSignal.timeout(60e3) });
    if (r.ok) { writeFileSync(new URL(f, data), Buffer.from(await r.arrayBuffer())); console.log(`restored ${f} from archive ${last}`); }
  } catch (e) { console.error(`archive restore ${f}: ${e.message}`); }
}));
const have = (f) => existsSync(new URL(f, data));
// Files built only on a laptop (huge downloads, or tools CI lacks) are committed in content/derived:
// a newer committed copy replaces the live one, so CI never rebuilds them or publishes an older shape.
for (const f of readdirSync(new URL('../content/derived/', import.meta.url))) {
  if (f.startsWith('commute-at')) { cpSync(new URL(`../content/derived/${f}/`, import.meta.url), new URL(`${f}/`, data), { recursive: true }); continue; } // a folder: one file per map point
  const seed = new URL(`../content/derived/${f}`, import.meta.url), at = (u) => { try { return JSON.parse(readFileSync(u, 'utf8')).updated || ''; } catch { return ''; } };
  if (!have(f) || at(seed) > at(new URL(f, data))) copyFileSync(seed, new URL(f, data));
}

// How often each feed is read, in minutes. Set from how fast the data really changes and what each
// provider allows: a 15-minute cron with everything every run would use up free quotas.
const force = process.env.FORCE === 'all';
const runsUrl = new URL('runs.json', data);
let runs = {}; try { runs = JSON.parse((await import('node:fs')).readFileSync(runsUrl, 'utf8')); } catch {}
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
// Due when never run, or when the last successful run is at least this old (a few minutes' slack for timer drift).
const every = (ms, kind = 'urgent') => (script) => force || !runs[script] || Date.now() - runs[script] >= ms * nightFactor(kind) - 5 * MIN || changed(script);
// A script whose code (or a ./lib module it imports) changed since its last run is due now too, so a fix
// reaches the site with the next deploy instead of waiting out the interval. With no fingerprint stored yet
// (first run of this rule) the current one is only recorded, so nothing reruns just for that.
const codeOf = (script) => { const u = new URL(script, import.meta.url), src = readFileSync(u, 'utf8');
  const libs = [...src.matchAll(/from '\.\/(lib\/[\w.-]+\.mjs)'/g)].map((m) => readFileSync(new URL(m[1], import.meta.url), 'utf8'));
  return createHash('sha1').update([src, ...libs].join('\0')).digest('hex').slice(0, 12); };
// A fix to data a script already wrote: bump its tag here and it reruns once on the next deploy.
const RERUN = { 'stats.mjs': '2026-12-14 main postcode per suburb; no-incident towns' };
const changed = (script) => codeDue(runs, script, codeOf(script), RERUN);
// Laptop-only jobs (see content/derived): never run in CI, where their committed output is used instead.
const local = (due) => (script) => !process.env.GITHUB_ACTIONS && due(script);

// Only the states the site ships (as in build.mjs) need their files: the others are dropped from the site, so a
// "missing" file of theirs must not make its job run again every 15 minutes.
const SHIP = new Set((process.env.SHIP_STATES || 'VIC').split(','));
const ONLY = { 'cameras.json': 'NSW', 'firedanger.json': 'NSW', 'beaches.json': 'NSW', 'eatsafe.json': 'QLD' };
const shipped = (f) => { const m = f.match(/-([A-Z]{2,3})\.json$/); return m ? SHIP.has(m[1]) : !ONLY[f] || SHIP.has(ONLY[f]); };
const ships = (state) => (due) => (script) => SHIP.has(state) && due(script);
let ranPhotos = false;
// [script, due now, files it writes]; order matters: areas reads stats, media reads both, translate reads the rest.
// Intervals follow how often each source publishes:
const JOBS = [
  ['stats.mjs', every(7 * DAY), ['stats.json']], // state crime statistics: published monthly or quarterly
  ['areas.mjs', every(7 * DAY), ['areas.geojson', 'stats.json']], // suburb shapes coloured by stats: redone with them
  // places.mjs (police stations) is off: it read the public Overpass API, which asks automated users to run their own.
  ['localities.mjs', every(30 * DAY), ['localities.json']], // ABS suburbs and localities for the place search: 8 requests, new edition every 5 years
  ['hospitals.mjs', every(30 * DAY), ['hospitals.json']], // AIHW ED times: yearly figures
  ['rents.mjs', every(7 * DAY), ['rents.json']], // rental bond reports: quarterly, checked weekly
  ['zones.mjs', every(30 * DAY), ['zones.json', 'zones-NSW.json', 'zones-VIC.json', 'zones-QLD.json', 'zones-SA.json']], // school zones: once a year; reads localities
  ['census.mjs', every(90 * DAY), ['census.json']], // Census 2021 suburb profiles: fixed until the 2026 Census tables (mid-2027)
  ['census-history.mjs', every(90 * DAY), ['census-2016.json']], // Census 2016 for suburbs whose boundary held: fixed data
  ['crashes.mjs', every(30 * DAY), ['crashes.json']], // crash datasets: published once a year
  ['schools.mjs', every(30 * DAY), ['schools.json']], // school lists: yearly
  ['cameras.mjs', ships('NSW')(every(7 * DAY)), ['cameras.json']], // speed camera list: changes now and then
  // Earthquakes run before fetch.mjs, which adds their current items to the Live list.
  ['quakes.mjs', every(30 * MIN), ['quakes.json']], // Geoscience Australia, 1 request a run
  ['fetch.mjs', every(15 * MIN), ['news.json']], // police news + live emergencies: fires and floods need to be current
  ['media.mjs', every(30 * MIN, 'news'), ['media.json']], // advisory RSS feeds (ACSC)
  ['incidents.mjs', every(30 * MIN, 'news'), ['incidents.json']], // built from news and media, no API of its own
  ['roads.mjs', every(15 * MIN, 'roads'), ['roads.json', 'road-history-vic.json']], // road and transit alerts
  ['punctuality.mjs', every(15 * MIN, 'roads'), ['punctuality-vic.json', 'punctuality-lines-vic.json']], // train and tram lateness: a sample each run, 28 days kept
  ['disruptions-vic.mjs', every(15 * MIN, 'roads'), ['disruptions-vic.json', 'dz-history-vic.json']], // PTV train and tram notices with the stretch each covers; 2 requests
  ['firedanger-vic.mjs', every(HOUR), ['firedanger-vic.json']], // CFA bans and ratings: issued daily, changed on bad days; 1 request
  ['beaches-vic.mjs', every(6 * HOUR), ['beaches-vic.json']], // EPA bay beach samples: about weekly in season; 1 request
  ['liquor-vic.mjs', every(7 * DAY), ['liquor-vic.json']], // liquor licences: a new list each month; 2 requests (~5 MB)
  ['pokies-vic.mjs', every(7 * DAY), ['pokies-vic.json']], // VGCCC council density: yearly; 2 requests
  ['bins-casey.mjs', every(DAY), ['bins-casey.json']],
  ['council-open.mjs', every(DAY), ['rents-lga-vic.json', 'waste-vic.json', 'places-council.json']], // quarterly/yearly files; 8 requests
  ['news-council.mjs', every(HOUR), ['news-council.json']], // council RSS headlines, kept as our own record; 1 request per council // City of Casey bin areas: changes now and then; 1 request
  ['psr-vic.mjs', every(DAY), ['psr-vic.json']], // EPA priority sites: changes now and then; 1 request
  ['air-epa.mjs', every(HOUR), ['air-epa-vic.json', 'air-history-vic.json']], // EPA Victoria air sites: hourly averages; 1 request; off without EPA_VIC_KEY
  ['fuel-vic.mjs', every(6 * HOUR), ['fuel-vic.json', 'fuel-history-vic.json']], // Servo Saver prices, about a day old by rule; 2 requests (limit 10 a minute); off without FUEL_VIC_KEY
  ['hotspots.mjs', every(30 * MIN), ['hotspots.json']], // satellite passes are hours apart
  ['air.mjs', every(HOUR), ['air.json']], // hourly averages
  ['toilets.mjs', every(30 * DAY), ['toilets.json', ...['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'].map((s) => `toilets-${s}.json`)]], // national toilet map: monthly export, 2 requests a run
  ['eatsafe.mjs', ships('QLD')(every(7 * DAY)), ['eatsafe.json']], // Brisbane Eat Safe ratings: audits change slowly, 1 request a run
  ['firedanger.mjs', ships('NSW')(every(2 * HOUR)), ['firedanger.json']], // NSW RFS ratings and fire bans: issued daily, 1 request a run
  ['beaches.mjs', ships('NSW')(every(3 * HOUR)), ['beaches.json']], // Beachwatch NSW: pollution forecast is issued daily, samples weekly
  ['translate.mjs', every(30 * MIN, 'news'), ['translations.json']], // new headlines only, capped by TRANSLATE_BUDGET
  // Suburb pages: rebuilt every run from the files above (no network) plus a capped batch of month-old planning lookups.
  ['suburbs.mjs', () => true, ['planning-vic.json']],
  ['photos.mjs', every(DAY), ['photos-vic.json']], // Commons photos: capped batch a day until all are checked, then monthly per suburb
  ['fires.mjs', every(DAY), ['fires-vic.json']],
  ['schools-vic.mjs', every(30 * DAY), ['schools-vic.json']], // DE school list: once a year, checked monthly
  ['transport.mjs', local(every(30 * DAY)), ['transport-vic.json']], // PTV stops (300 MB download): monthly
  ['air-vic.mjs', local(every(30 * DAY)), ['air-vic.json']], // EPA yearly workbook (~90 MB): monthly check
  ['area.mjs', every(30 * DAY), ['area-vic.json']], // Vicmap open space, main roads, rail shares: monthly
  ['food.mjs', local(every(30 * DAY)), ['food-vic.json']], // OSM places (250 MB download, needs osmium): monthly
  ['civic.mjs', every(DAY), ['civic-vic.json']], // council, ward and electorates per suburb: re-checked every 90 days
  ['nearby.mjs', every(DAY), ['nearby-vic.json']], // Vicmap FOI near each suburb: re-checked every 90 days per suburb // DEECA fire history near each suburb: re-checked every 90 days per suburb
  ['suburbs.mjs', () => ranPhotos, ['planning-vic.json']], // again, only when new photos came in, so they land in the records
  ['health.mjs', () => true, ['health.json']], // no network: notes which sources failed, and for how long
];
let failed = 0;
for (const [script, due, out] of JOBS) {
  const need = out.filter(shipped);
  if (!due(script) && need.every(have)) continue;
  if (out.length && !need.length) continue; // writes nothing the site ships
  const t = Date.now();
  try {
    execFileSync(process.execPath, [new URL(script, import.meta.url).pathname], { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 1 << 26, timeout: 15 * 60e3 });
    console.log(`${script} ${((Date.now() - t) / 1000).toFixed(0)}s`);
    if (script === 'photos.mjs') ranPhotos = true;
    runs[script] = Date.now(); (runs._code ??= {})[script] = codeOf(script); if (RERUN[script]) (runs._tag ??= {})[script] = RERUN[script]; writeFileSync(runsUrl, JSON.stringify(runs));
  } catch (e) {
    // One broken feed must not stop the rest; the previous file (downloaded above) stays in place.
    failed++; console.log(`${script} FAILED: ${String(e.message).split('\n')[0]}`);
  }
}
const missing = FILES.filter((f) => !have(f));
if (missing.length) console.log(`missing: ${missing.join(', ')}`);
console.log(`done, ${failed} failed`);
