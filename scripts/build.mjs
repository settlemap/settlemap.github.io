// Builds dist/ for GitHub Pages: public/ plus the data files at the site root (same paths as server.mjs),
// one copy of index.html per section path (/news, /live, ...) so those links open directly,
// 404.html for anything else, and robots.txt + sitemap.xml for SITE_URL.
import { cpSync, mkdirSync, rmSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { T } from '../public/i18n.js';
import { travelPage, travelList, travelSlugs } from './travel.mjs';
import { spotPage, spotSlugs } from './spots.mjs';
import { schoolPage, schoolSlugs, hospitalPage, hospitalSlugs, placeIndex } from './facility-pages.mjs';
import { comparePage } from './compare-page.mjs';
import { mePage } from './me-page.mjs';
import { ontimePage } from './ontime-page.mjs';
import { disruptionsPage } from './disruptions-page.mjs';
import { fuelPage } from './fuel-page.mjs';
import { dzFeed } from './lib/dz-feed.mjs';
import { commutePage } from './commute-page.mjs';
import { FEEDS } from './media-feeds.mjs';
import { keepOutlets } from './lib/outlets.mjs';
import { holidaysIcs, STATE_EN, binNightIcs, BIN_DAYS } from './lib/ics.mjs';
import { drivingPage } from './driving.mjs';
import { helpPage } from './help.mjs';
import { readUpdates } from './updates-page.mjs';
import { suburbMetrics } from './lib/metrics.mjs';
import { correctionsPage } from './corrections.mjs';
import { loadSuburbKit, suburbPage, suburbIndex, suburbPaths } from './suburb-pages.mjs';
import { loadCouncils } from './council-data.mjs';
import { councilPage, councilIndex } from './council-pages.mjs';
import { recordsPage, loadRecords } from './records-page.mjs';
import { councilFeed } from './lib/council-feed.mjs';
import { splitWildlife, wildlifeIndex, speciesIndex, DATASET_KEYS, dropInlandMarine, vicCoast } from './lib/wildlife.mjs';

const SITE = (process.env.SITE_URL || '').replace(/\/$/, '');
const dist = new URL('../dist/', import.meta.url), pub = new URL('../public/', import.meta.url), data = new URL('../data/', import.meta.url);
rmSync(dist, { recursive: true, force: true });
cpSync(pub, dist, { recursive: true });
// Each suburb's centre goes into stats.json (c: [lat, lon]): the page ranks suburbs in view from it without
// first parsing the 3 MB suburb shapes, which froze the first visit to Area safety for most of a second.
if (existsSync(new URL('stats.json', data)) && existsSync(new URL('areas.geojson', data))) {
  const stats = JSON.parse(readFileSync(new URL('stats.json', data), 'utf8'));
  const centre = new Map();
  for (const f of JSON.parse(readFileSync(new URL('areas.geojson', data), 'utf8')).features) {
    // Same as the page did: the mean of the outer ring's points.
    const pts = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates.map((p) => p[0]).flat();
    if (!pts.length) continue;
    const r = (v) => Math.round(v * 1e4) / 1e4;
    centre.set(`${f.properties.n}|${f.properties.st}`, [r(pts.reduce((a, p) => a + p[1], 0) / pts.length), r(pts.reduce((a, p) => a + p[0], 0) / pts.length)]);
  }
  for (const x of stats.suburbs) { const c = centre.get(`${x.name}|${x.state}`); if (c) x.c = c; }
  // The suburb page each VIC area links to (/vic/<slug>/), so the map needs no extra lookup file.
  const subIdx = new URL('suburbs/vic/index.json', data);
  if (existsSync(subIdx)) { const ids = new Map(JSON.parse(readFileSync(subIdx, 'utf8')).suburbs.map(([id, name]) => [name, id])); for (const x of stats.suburbs) if (x.state === 'VIC' && ids.has(x.name)) x.id = ids.get(x.name); }
  // Every comparable figure from each VIC suburb page (m), so the map can colour and rank by price, rent, trip...
  // Tells the home map whether to offer petrol prices, without loading them.
  for (const x of stats.suburbs) {
    if (!x.id) continue;
    const f = new URL(`${x.id.replace(/^vic\//, 'suburbs/vic/')}.json`, data);
    if (existsSync(f)) { const m = suburbMetrics(JSON.parse(readFileSync(f, 'utf8'))); if (m?.some((v) => v != null)) x.m = m; }
  }
  writeFileSync(new URL('stats.json', data), JSON.stringify(stats));
}
if (existsSync(data)) for (const f of readdirSync(data)) if (/\.(geo)?json$/.test(f)) cpSync(new URL(f, data), new URL(f, dist));
// Without the suburb pages' data every suburb page would 404: stop here so the last good deploy stays live.
if (process.env.REQUIRE_DATA && !existsSync(new URL('suburbs/vic/index.json', data))) throw new Error('build: data/suburbs/vic/index.json is missing; not deploying a site without suburb data');
if (existsSync(new URL('suburbs/', data))) cpSync(new URL('suburbs/', data), new URL('suburbs/', dist), { recursive: true });
// Wildlife: one small file per suburb (/wildlife/vic/<slug>.json) instead of the whole state on every page.
const subIdx2 = new URL('suburbs/vic/index.json', data);
if (existsSync(new URL('wildlife-vic.json', dist))) {
  // Statewide months and sea-only species (scripts/wildlife-months.mjs); sea-only records far inland are dropped.
  const moFile = new URL('wildlife-months-vic.json', dist), moAll = existsSync(moFile) ? JSON.parse(readFileSync(moFile, 'utf8')) : {};
  const coast = vicCoast(JSON.parse(readFileSync(new URL('../public/states.geojson', import.meta.url), 'utf8')));
  const { all: wAll, months: mo } = dropInlandMarine(JSON.parse(readFileSync(new URL('wildlife-vic.json', dist), 'utf8')), moAll.species || {}, moAll.marine, coast);
  mkdirSync(new URL('wildlife/', dist), { recursive: true });
  writeFileSync(new URL('wildlife/datasets.json', dist), JSON.stringify({ keys: DATASET_KEYS }));
  writeFileSync(new URL('wildlife/index.json', dist), JSON.stringify({ updated: wAll.updated, suburbs: wildlifeIndex(wAll) }));
  // Species search and card on the home map: names, statewide months (scripts/wildlife-months.mjs), top suburbs.
  writeFileSync(new URL('wildlife/species.json', dist), JSON.stringify({ updated: wAll.updated, species: speciesIndex(wAll, mo) }));
  if (existsSync(moFile)) rmSync(moFile);
  // Photo and short introduction per species (scripts/wildlife-media.mjs): one small file each, read when opened.
  const mdFile = new URL('wildlife-media-vic.json', dist);
  if (existsSync(mdFile)) {
    mkdirSync(new URL('wildlife/sp/', dist), { recursive: true });
    for (const [k, v] of Object.entries(JSON.parse(readFileSync(mdFile, 'utf8')).species)) writeFileSync(new URL(`wildlife/sp/${k}.json`, dist), JSON.stringify(v));
    rmSync(mdFile);
  }
  // Suburbs with no records get an empty list, so their page asks once and quietly shows nothing.
  const allIds = existsSync(subIdx2) ? JSON.parse(readFileSync(subIdx2, 'utf8')).suburbs.map(([id]) => id) : [];
  const split = splitWildlife(wAll);
  for (const id of allIds) if (!split[id]) split[id] = { a: [] };
  for (const [id, d] of Object.entries(split)) {
    const u = new URL(`wildlife/${id}.json`, dist); mkdirSync(new URL('.', u), { recursive: true }); writeFileSync(u, JSON.stringify(d));
  }
  rmSync(new URL('wildlife-vic.json', dist));
}
for (const f of ['', '-7', '-8', '-10', '-sat', '-car', '-bike']) if (existsSync(new URL(`commute-at${f}/`, data))) cpSync(new URL(`commute-at${f}/`, data), new URL(`commute-at${f}/`, dist), { recursive: true });
// VIC only for now (product decision, 2026-12-13): the data scripts still fetch every state, but only Victoria is
// published. Each file keeps its shape; items outside VIC are dropped, and state-only files are not shipped.
const SHIP = new Set((process.env.SHIP_STATES || 'VIC').split(','));
{
  const VIC_BOX = [140.9, -39.3, 150.1, -33.9];
  const inBox = (at) => Array.isArray(at) && at[1] >= VIC_BOX[0] && at[1] <= VIC_BOX[2] && at[0] >= VIC_BOX[1] && at[0] <= VIC_BOX[3];
  const keep = (x) => { const st = x?.state ?? x?.st ?? (Array.isArray(x) ? x.find((v) => /^[A-Z]{2,3}$/.test(v)) : undefined); return st ? SHIP.has(st) : inBox(x?.at); };
  const edit = (f, fn) => { const u = new URL(f, dist); if (existsSync(u)) { const d = JSON.parse(readFileSync(u, 'utf8')); fn(d); writeFileSync(u, JSON.stringify(d)); } };
  const drop = (f) => rmSync(new URL(f, dist), { force: true });
  for (const f of readdirSync(dist)) { const m = f.match(/^(?:toilets|zones)-([A-Z]+)\.json$/); if (m && !SHIP.has(m[1])) drop(f); }
  if (!SHIP.has('NSW')) { drop('beaches.json'); drop('firedanger.json'); drop('cameras.json'); }
  if (!SHIP.has('QLD')) drop('eatsafe.json');
  edit('stats.json', (d) => { d.suburbs = d.suburbs.filter(keep); for (const s of d.suburbs) delete s.groupTrend; for (const k of Object.keys(d.states)) if (!SHIP.has(k)) delete d.states[k]; });
  edit('areas.geojson', (d) => { d.features = d.features.filter((f) => SHIP.has(f.properties.st)); });
  edit('crashes.json', (d) => { d.points = d.points.filter((p) => SHIP.has(p[4])); for (const k of Object.keys(d.sources || {})) if (!SHIP.has(k)) delete d.sources[k]; });
  edit('hotspots.json', (d) => { d.points = d.points.filter((p) => SHIP.has(p[4])); });
  for (const [f, k] of [['air.json', 'points'], ['quakes.json', 'items'], ['incidents.json', 'items'], ['roads.json', 'items'], ['hospitals.json', 'hospitals'], ['schools.json', 'schools'], ['cameras.json', 'points']])
    edit(f, (d) => { d[k] = (d[k] || []).filter(keep); });
  edit('news.json', (d) => { d.items = d.items.filter(keep); d.live = (d.live || []).filter(keep); d.sources = (d.sources || []).filter(keep); d.status = (d.status || []).filter(keep); });
  drop('places.json'); // police stations came from the public Overpass API; not used (see update.mjs)
  edit('localities.json', (d) => { d.items = d.items.filter((x) => SHIP.has(x[1])); });
  edit('census.json', (d) => { for (const k of Object.keys(d.suburbs)) if (!SHIP.has(k.split('|')[1])) delete d.suburbs[k]; });
  edit('rents.json', (d) => { for (const o of [d.rents, d.period, d.sources, d.status]) for (const k of Object.keys(o || {})) if (!SHIP.has(k)) delete o[k]; });
  edit('zones.json', (d) => { for (const k of Object.keys(d.at)) if (!SHIP.has(k.split('|')[1])) delete d.at[k]; for (const k of Object.keys(d.sources)) if (!SHIP.has(k)) delete d.sources[k]; });
  edit('toilets.json', (d) => { for (const k of Object.keys(d.counts || {})) if (!SHIP.has(k)) delete d.counts[k]; });
}
// One small file per school zone outline (zones/<i>.json), so a phone loads only the zone it shows.
mkdirSync(new URL('zones/', dist), { recursive: true });
for (const f of existsSync(data) ? readdirSync(data) : []) {
  if (!/^zones-[A-Z]+\.json$/.test(f) || !SHIP.has(f.slice(6, -5))) continue;
  for (const [i, rings] of Object.entries(JSON.parse(readFileSync(new URL(f, data), 'utf8')).geo)) writeFileSync(new URL(`zones/${i}.json`, dist), JSON.stringify(rings));
}
// Only outlets we still read are published: a removed feed must not come back through an old data file
// (a run that keeps the previous file, or a job that wasn't due this time).
{
  const READ = new Set(FEEDS.map((f) => f.outlet));
  const ok = (o) => READ.has(o);
  const fix = (f, edit) => { const u = new URL(f, dist); if (existsSync(u)) writeFileSync(u, JSON.stringify(edit(JSON.parse(readFileSync(u, 'utf8'))))); };
  fix('media.json', (m) => ({ ...m, items: keepOutlets(m.items || [], ok), feeds: (m.feeds || []).filter((x) => ok(x.outlet)), status: (m.status || []).filter((x) => ok(x.outlet)) }));
  fix('incidents.json', (d) => ({ ...d, items: [...(d.items || []).filter((x) => x.src !== 'media'), ...keepOutlets((d.items || []).filter((x) => x.src === 'media'), ok)] }));
}
// ICSEA is ACARA's and not under the NSW school data's licence: never published, even from an older schools.json.
if (existsSync(new URL('schools.json', dist))) {
  const s = JSON.parse(readFileSync(new URL('schools.json', dist), 'utf8'));
  for (const x of s.schools || []) delete x.icsea;
  writeFileSync(new URL('schools.json', dist), JSON.stringify(s));
}
const SECTIONS = ['news', 'live', 'roads', 'transit', 'safety', 'schools', 'travel', 'wildlife', 'sources', 'about', 'updates', 'notes'];
// Link previews (WhatsApp, WeChat, Facebook, X) and search snippets don't run JavaScript, so each page
// carries its own English title, description, canonical link and share image in the HTML itself.
const E = T.en;
const META = {
  '': [`${E.title} · ${E.tagline}`, E.ab.lead],
  news: [`${E.hero.news[0]} · ${E.title}`, 'Police releases about crime, crashes, fires and missing people, and cyber security advisories, on a map and updated through the day.'],
  live: [`${E.hero.live[0]} · ${E.title}`, 'Current bushfires, floods, storms and other emergency incidents from state emergency services, with warning levels, on one map.'],
  roads: [`${E.hero.roads[0]} · ${E.title}`, 'Road closures, crashes, roadworks and hazards right now, plus serious crash history and speed cameras.'],
  transit: [`${E.hero.transit[0]} · ${E.title}`, 'Train, tram, bus and ferry cancellations, detours and stop closures in Queensland and South Australia, on a map.'],
  safety: [`${E.hero.safety[0]} · ${E.title}`, 'Recorded crime rates for every Victorian suburb from Crime Statistics Agency Victoria, compared with the rest of the state, with crashes, bushfire, flood and rent.'],
  schools: [`${E.hero.schools[0]} · ${E.title}`, 'Government, Catholic and independent schools in NSW, VIC and QLD from open data, with the crime rate and news around each one.'],
  travel: [`${E.hero.travel[0]} · ${E.title}`, 'Where to go in Australia, month by month: 50 places with their weather, wet and stinger seasons and the best time to visit, on a map.'],
  wildlife: [`${E.hero.wild[0]} · ${E.title}`, 'Where birds, mammals, reptiles, frogs, fish and sea life have been recorded in Victoria since 2021, by group, and the animals seen around each suburb.'],
  sources: [`${E.spTitle} · ${E.title}`, E.spLead],
  about: [E.ab.title, E.ab.lead],
  updates: [`Updates · ${E.title}`, 'What changed in each version of the site.'],
  notes: [`From the maker · ${E.title}`, 'Notes from the person who makes the site.'],
};
// The Chinese pages (/zh/...) carry Chinese titles and descriptions, so Chinese searches can find them.
const Z = T['zh-Hans'];
const META_ZH = {
  '': [`${Z.title} · ${Z.tagline}`, `${Z.ab.lead}`],
  news: [`${Z.hero.news[0]} · ${Z.title}`, '警方发布的犯罪、车祸、火灾和失踪人员消息，以及网络安全通告，标在地图上，一天里随时更新。'],
  live: [`${Z.hero.live[0]} · ${Z.title}`, '各州应急部门发布的山火、洪水、风暴等实时事件和警告级别，集中在一张地图上。'],
  roads: [`${Z.hero.roads[0]} · ${Z.title}`, '现在的封路、车祸、修路和路面隐患，还有严重车祸记录和测速摄像头位置。'],
  transit: [`${Z.hero.transit[0]} · ${Z.title}`, '昆州和南澳的火车、电车、公交和渡轮停运、改道和站点关闭，标在地图上。'],
  safety: [`${Z.hero.safety[0]} · ${Z.title}`, '维州每个区的官方犯罪率，和全州其他区比较，另有车祸、山火、洪水和租金。'],
  schools: [`${Z.hero.schools[0]} · ${Z.title}`, '新州、维州和昆州的公立、天主教和私立学校，以及学校附近的犯罪率和新闻。'],
  travel: [`${Z.hero.travel[0]} · ${Z.title}`, '澳洲旅游几月去哪里好：50 个地方每个月的天气、雨季、水母季和最佳出游时间，标在地图上。'],
  wildlife: [`${Z.hero.wild[0]} · ${Z.title}`, '2021 年以来维州哪里记录到鸟、哺乳动物、爬行动物、蛙、鱼和海洋生物，按类别看，还有每个区附近看到过的动物。'],
  sources: [`${Z.spTitle} · ${Z.title}`, Z.spLead],
  about: [Z.ab.title, Z.ab.lead],
  updates: [`更新记录 · ${Z.title}`, '网站每个版本改了什么。'],
  notes: [`作者的话 · ${Z.title}`, '做这个网站的人写给大家的话。'],
};
// The Eat Safe box only works with eatsafe.json, which ships with QLD; without it the box would only show an error.
const page = readFileSync(new URL('index.html', pub), 'utf8').replace(SHIP.has('QLD') ? /^$/ : /\s*<details class="es" id="eatsafe">[\s\S]*?<\/details>/, '');
const pathOf = (key, zh) => `${zh ? '/zh' : ''}/${key}${key ? '/' : ''}`;
const attr = (x) => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function jsonLd(key, title, desc, url, zh) {
  const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: E.title, url: `${SITE}/`, logo: `${SITE}/icon-512.png`,
    sameAs: ['https://github.com/settlemap/settlemap.github.io'] };
  const site = { '@type': 'WebSite', '@id': `${SITE}/#site`, name: E.title, alternateName: T['zh-Hans'].title, url: `${SITE}/`,
    description: `${E.tagline}.`, inLanguage: ['en', 'zh-Hans'], publisher: { '@id': `${SITE}/#org` } };
  const pageType = key === 'about' ? 'AboutPage' : key === '' ? 'WebPage' : 'CollectionPage';
  const webPage = { '@type': pageType, '@id': `${url}#page`, url, name: title, description: desc, isPartOf: { '@id': `${SITE}/#site` },
    inLanguage: zh ? 'zh-Hans' : 'en', spatialCoverage: { '@type': 'Country', name: 'Australia' } };
  return { '@context': 'https://schema.org', '@graph': [org, site, webPage] };
}
function withMeta(key, zh = false) {
  const [title, desc] = (zh ? META_ZH : META)[key];
  const url = `${SITE}${pathOf(key, zh)}`; // trailing slash: GitHub Pages 301s the bare form
  const tags = [`<meta name="description" content="${attr(desc)}">`, `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${attr(zh ? Z.title : E.title)}">`, `<meta property="og:locale" content="${zh ? 'zh_CN' : 'en_AU'}">`, `<meta property="og:title" content="${attr(title)}">`,
    `<meta property="og:description" content="${attr(desc)}">`, `<meta name="twitter:card" content="summary_large_image">`];
  // Each page names its other-language twin; x-default is the English one.
  if (SITE) tags.push(`<link rel="alternate" hreflang="en" href="${SITE}${pathOf(key, false)}">`, `<link rel="alternate" hreflang="zh-Hans" href="${SITE}${pathOf(key, true)}">`,
    `<link rel="alternate" hreflang="x-default" href="${SITE}${pathOf(key, false)}">`);
  if (SITE) tags.push(`<link rel="canonical" href="${url}">`, `<meta property="og:url" content="${url}">`, `<meta property="og:image" content="${SITE}/og.png">`,
    `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`);
  // Structured data: tells search engines the site's name, logo, languages and what the page is.
  if (SITE) tags.push(`<script type="application/ld+json">${JSON.stringify(jsonLd(key, title, desc, url, zh)).replace(/</g, '\\u003c')}</script>`);
  let html = page.replace(/<title>[^<]*<\/title>/, `<title>${attr(title)}</title>\n  ${tags.join('\n  ')}`);
  // First paint without waiting for the scripts: the page heading, a line about it and the site name are in
  // the HTML (the app replaces them once it runs). Search engines read them too.
  const L = zh ? Z : E, head = key ? L.hero[key]?.[0] || title.split(' · ')[0] : L.hero.safety[0]; // home is Area safety
  html = html.replace('<div class="hero" id="hero"></div>', `<div class="hero" id="hero"><h2>${attr(head)}</h2><p class="pre-desc">${attr(desc)}</p></div>`)
    .replace('<strong data-t="title"></strong>', `<strong data-t="title">${attr(L.title)}</strong>`)
    .replace('<small data-t="tagline"></small>', `<small data-t="tagline">${attr(L.tagline || '')}</small>`);
  // Chinese pages: html lang, and links that stay in Chinese for crawlers that follow them.
  if (zh) html = html.replace(/<html lang="[^"]*"/, '<html lang="zh-Hans"').replace(/href="\/(news|live|roads|transit|safety|schools|travel|sources|about)\/"/g, 'href="/zh/$1/"');
  return html;
}
writeFileSync(new URL('index.html', dist), withMeta(''));
for (const s of SECTIONS) { mkdirSync(new URL(`${s}/`, dist), { recursive: true }); writeFileSync(new URL(`${s}/index.html`, dist), withMeta(s)); }
mkdirSync(new URL('zh/', dist), { recursive: true }); writeFileSync(new URL('zh/index.html', dist), withMeta('', true));
for (const s of SECTIONS) { mkdirSync(new URL(`zh/${s}/`, dist), { recursive: true }); writeFileSync(new URL(`zh/${s}/index.html`, dist), withMeta(s, true)); }
const CASEY_BINS = 'https://www.casey.vic.gov.au/find-your-bin-collection-day';
// Holiday calendars to subscribe to: public and school holidays per state, English and Chinese (calendar/NSW.ics, calendar/zh-NSW.ics).
{
  const hol = JSON.parse(readFileSync(new URL('../content/travel/holidays.json', import.meta.url), 'utf8'));
  mkdirSync(new URL('calendar/', dist), { recursive: true });
  writeFileSync(new URL('holidays.json', dist), JSON.stringify(hol)); // the Today tab's holiday card
  for (const [st, h] of Object.entries(hol)) {
    writeFileSync(new URL(`calendar/${st}.ics`, dist), holidaysIcs(st, h, { stateName: STATE_EN[st] || st }));
    writeFileSync(new URL(`calendar/zh-${st}.ics`, dist), holidaysIcs(st, h, { zh: true, stateName: Z.states[st] || st }));
  }
  // Weekly bin-night reminders, one per collection day (the council pages link the days their council uses).
  for (const d of BIN_DAYS) for (const zh of [false, true]) writeFileSync(new URL(`calendar/${zh ? 'zh-' : ''}bins-${d.toLowerCase()}.ics`, dist), binNightIcs(d, { zh, link: CASEY_BINS }));
}
// Driving rules by state (scripts/driving.mjs), English and Chinese.
for (const zh of [false, true]) { const d = new URL(`${zh ? 'zh/' : ''}driving/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), drivingPage(zh ? 'zh' : 'en', { site: SITE })); }
// The newest note and version for the one-time notice on the home page (public/lib/theme.js).
// Dates stay in content/updates.json for us; the published copy leaves them out.
{ const u = readUpdates(), nd = ({ date, ...x }) => x; const notes = u.notes.map(nd); writeFileSync(new URL('updates.json', dist), JSON.stringify({ note: notes[0] || null, version: u.releases[0]?.version || '', releases: u.releases.map(nd), notes })); }
for (const zh of [false, true]) { const d = new URL(`${zh ? 'zh/' : ''}help/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), helpPage(zh ? 'zh' : 'en', { site: SITE })); }
for (const zh of [false, true]) { const d = new URL(`${zh ? 'zh/' : ''}corrections/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), correctionsPage(zh ? 'zh' : 'en', { site: SITE })); }
// Travel pages: one plain HTML page per destination and language (scripts/travel.mjs).
// VIC-only build: travel pages and the travel list carry only the shipped states' places.
const stateOf = (slug) => JSON.parse(readFileSync(new URL(`../content/travel/${slug}.json`, import.meta.url), 'utf8')).state;
const TRAVEL = travelSlugs().filter((slug) => SHIP.has(stateOf(slug)));
for (const slug of TRAVEL) for (const zh of [false, true]) {
  const d = new URL(`${zh ? 'zh/' : ''}travel/${slug}/`, dist);
  mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), travelPage(slug, zh ? 'zh' : 'en', { site: SITE }));
}
writeFileSync(new URL('travel.json', dist), JSON.stringify((({ places, ...rest }) => ({ ...rest, places: places.filter((p) => SHIP.has(p.state)) }))(travelList()))); // the Travel section's list and pins
// Spot pages (scripts/spots.mjs): one per landmark, attraction and restaurant, in both languages.
const SPOTS = spotSlugs();
for (const slug of SPOTS) for (const zh of [false, true]) {
  const d = new URL(`${zh ? 'zh/' : ''}see/${slug}/`, dist);
  mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), spotPage(slug, zh ? 'zh' : 'en', { site: SITE }));
}
console.log(`spot pages: ${SPOTS.length * 2}`);
// School and emergency department pages (scripts/facility-pages.mjs), in both languages.
const FAC = [['school', schoolSlugs(), schoolPage], ['hospital', hospitalSlugs(), hospitalPage]];
writeFileSync(new URL('places-vic.json', dist), JSON.stringify({ places: placeIndex() }));
for (const [dir, slugs, page] of FAC) for (const slug of slugs) for (const zh of [false, true]) {
  const d = new URL(`${zh ? 'zh/' : ''}${dir}/${slug}/`, dist);
  mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), page(slug, zh ? 'zh' : 'en', { site: SITE }));
}
console.log(`facility pages: ${FAC.reduce((n, f) => n + f[1].length * 2, 0)}`);
// The compare page (scripts/compare-page.mjs), in both languages.
for (const zh of [false, true]) { const d = new URL(`${zh ? 'zh/' : ''}commute/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), commutePage(zh ? 'zh' : 'en', { site: SITE })); }
for (const zh of [false, true]) { const d = new URL(`${zh ? 'zh/' : ''}me/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), mePage(zh ? 'zh' : 'en', { site: SITE })); }
for (const zh of [false, true]) { const d = new URL(`${zh ? 'zh/' : ''}fuel/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), fuelPage(zh ? 'zh' : 'en', { site: SITE })); }
for (const zh of [false, true]) { const d = new URL(`${zh ? 'zh/' : ''}ontime/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), ontimePage(zh ? 'zh' : 'en', { site: SITE })); }
for (const zh of [false, true]) { const d = new URL(`${zh ? 'zh/' : ''}disruptions/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), disruptionsPage(zh ? 'zh' : 'en', { site: SITE })); }
{ const u = new URL('disruptions-vic.json', data), dz = existsSync(u) ? JSON.parse(readFileSync(u, 'utf8')) : null;
  writeFileSync(new URL('disruptions.xml', dist), dzFeed(dz, { site: SITE })); writeFileSync(new URL('zh/disruptions.xml', dist), dzFeed(dz, { lang: 'zh', site: SITE })); }
for (const zh of [false, true]) { const d = new URL(`${zh ? 'zh/' : ''}compare/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), comparePage(zh ? 'zh' : 'en', { site: SITE })); }
// Suburb pages (scripts/suburb-pages.mjs): skipped until the template and the records both exist.
let COUNCILS = [];
const kit = await loadSuburbKit(new URL('../', import.meta.url));
if (kit) {
  for (const [id] of kit.index) {
    const rec = kit.record(id);
    for (const [lang, z] of [['en', ''], ['zh-Hans', 'zh/']]) { const d = new URL(`${z}${id}/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), suburbPage(rec, lang, kit, SITE)); }
  }
  for (const [lang, z] of [['en', ''], ['zh-Hans', 'zh/']]) { const d = new URL(`${z}vic/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), suburbIndex(kit, lang, SITE)); }
  console.log(`suburb pages: ${kit.index.length * 2}`);
  // Council pages: one per council, built from the same records.
  const co = loadCouncils(new URL('../', import.meta.url), kit);
  const dzu = new URL('disruptions-vic.json', data), dzFeedData = existsSync(dzu) ? JSON.parse(readFileSync(dzu, 'utf8')) : null;
  for (const zh of [false, true]) {
    const z = zh ? 'zh/' : '', lang = zh ? 'zh' : 'en';
    for (const c of co.list) { const d = new URL(`${z}vic/council/${c.slug}/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), councilPage(c, lang, { site: SITE, pokies: co.pokies })); writeFileSync(new URL('feed.xml', d), councilFeed(c, dzFeedData, { lang, site: SITE })); }
    writeFileSync(new URL(`${z}vic/council/index.html`, dist), councilIndex(co.list, lang, { site: SITE }));
  }
  COUNCILS = co.list.map((c) => c.slug);
  console.log(`council pages: ${co.list.length * 2}`);
  const recs = loadRecords(new URL('../', import.meta.url));
  for (const [z, lang] of [['', 'en'], ['zh/', 'zh']]) { const d = new URL(`${z}vic/records/`, dist); mkdirSync(d, { recursive: true }); writeFileSync(new URL('index.html', d), recordsPage(lang, { site: SITE, data: recs })); }
}
cpSync(new URL('index.html', pub), new URL('404.html', dist));
writeFileSync(new URL('.nojekyll', dist), '');
// Sections in the sitemap and llms.txt: VIC 1.0 lists only what has VIC content; the rest stay reachable, unlisted.
const LISTED = new Set(['safety', 'sources', 'about']);
if (SITE) {
  // Search engines and AI answer engines that link back may crawl; crawlers that collect pages to train AI
  // models are asked not to. Each name is the crawler's own published user agent.
  const TRAINING = ['GPTBot', 'ClaudeBot', 'anthropic-ai', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bytespider', 'meta-externalagent', 'FacebookBot', 'cohere-training-data-crawler', 'Diffbot', 'omgili', 'Timpibot', 'ImagesiftBot'];
  writeFileSync(new URL('robots.txt', dist), `${TRAINING.map((b) => `User-agent: ${b}`).join('\n')}\nDisallow: /\n\nUser-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  const today = new Date().toISOString().slice(0, 10);
  writeFileSync(new URL('sitemap.xml', dist), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[false, true].flatMap((zh) => ['', ...SECTIONS.filter((k) => LISTED.has(k))].map((k) => [k, zh])).map(([k, zh]) => `  <url><loc>${SITE}${pathOf(k, zh)}</loc><lastmod>${today}</lastmod><changefreq>${['sources', 'about'].includes(k) ? 'weekly' : 'hourly'}</changefreq></url>`)
    .concat(['', '/zh'].flatMap((z) => ['disruptions', 'ontime', 'fuel'].map((p) => [z, p])).map(([z, p]) => `  <url><loc>${SITE}${z}/${p}/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq></url>`))
    .concat(TRAVEL.filter(() => LISTED.has('travel')).map((slug) => `${slug}/`).flatMap((p) => ['', '/zh'].map((z) => `  <url><loc>${SITE}${z}/travel/${p}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq></url>`)))
    .concat(FAC.flatMap(([dir, slugs]) => slugs.flatMap((slug) => ['', '/zh'].map((z) => `  <url><loc>${SITE}${z}/${dir}/${slug}/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>`))))
    .concat(SPOTS.flatMap((slug) => ['', '/zh'].map((z) => `  <url><loc>${SITE}${z}/see/${slug}/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>`)))
    .concat(['', '/zh'].map((z) => `  <url><loc>${SITE}${z}/driving/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>\n  <url><loc>${SITE}${z}/updates/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>\n  <url><loc>${SITE}${z}/notes/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>\n  <url><loc>${SITE}${z}/help/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>\n  <url><loc>${SITE}${z}/corrections/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>\n  <url><loc>${SITE}${z}/compare/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>\n  <url><loc>${SITE}${z}/commute/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>\n  <url><loc>${SITE}${z}/wildlife/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq></url>`))
    .concat(['', '/zh'].map((z) => `  <url><loc>${SITE}${z}/vic/records/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq></url>`))
    .concat(['', '/zh'].flatMap((z) => ['', ...COUNCILS.map((c) => `${c}/`)].map((c) => `  <url><loc>${SITE}${z}/vic/council/${c}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>`)))
    .concat(kit ? suburbPaths(kit).map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>`) : []).join('\n')}\n</urlset>\n`);
  // llms.txt: a plain summary for AI assistants and answer engines (llmstxt.org), from the same text as the pages.
  writeFileSync(new URL('llms.txt', dist), [`# ${E.title}`, '', `> ${E.ab.lead}`, '',
    'Every figure links to its original source: Victorian Government agencies such as Crime Statistics Agency Victoria, Transport Victoria (PTV timetables and VicTraffic), Vicmap Planning, Homes Victoria, EPA Victoria and the Department of Education, used as their licences allow. The full story is on the source\'s site. Interface in English and Simplified Chinese (维州安居地图).', '',
    '## Sections', '', ...['news', 'live', 'roads', 'transit', 'safety', 'schools'].filter((k) => LISTED.has(k)).map((k) => `- [${META[k][0].split(' · ')[0]}](${SITE}/${k}/): ${META[k][1]}`), '',
    ...(LISTED.has('travel') ? ['## Travel', '', `- [Where to go, month by month](${SITE}/travel/): ${TRAVEL.length} places across Australia, best months first.`] : []),
    ...TRAVEL.filter(() => LISTED.has('travel')).map((slug) => { const d = JSON.parse(readFileSync(new URL(`../content/travel/${slug}.json`, import.meta.url), 'utf8')); return `- [When to visit ${d.name.en}](${SITE}/travel/${slug}/): ${d.intro.en}`; }), '',
    ...(kit ? ['## Victorian suburbs', '', `- [Every Victorian suburb, A–Z](${SITE}/vic/): ${kit.index.length} suburb pages. Each answers: crime rate against other Victorian suburbs, rent and sale prices, train, tram and bus lines with how often they run and how often they are late, the trip to the city, Census figures, fatal and serious crashes within 500 m, bushfire prone area, flood overlays, other planning controls, school zones and the nearest emergency department. Every figure names its government source, licence and date.`, `- One page per suburb: ${SITE}/vic/<suburb>/ (for example ${SITE}/vic/box-hill/); its data: ${SITE}/suburbs/vic/<suburb>.json`, ''] : []),
    ...(kit ? ['## Victorian councils', '', `- [Every Victorian council](${SITE}/vic/council/): one page per council with its suburbs side by side, council rents and affordable leases (Homes Victoria), bin services and recycling (EPA Victoria), poker machine losses (VGCCC), liquor licences, EPA priority sites, and bin days or council places where the council publishes them.`, `- One RSS feed per council: ${SITE}/vic/council/<council>/feed.xml (PTV notices on its train and tram lines, and its own news where it has a feed).`, ''] : []),
    '## Other Victorian pages', '',
    `- [Compare suburbs](${SITE}/compare/): up to five Victorian suburbs side by side: crime, rent, prices, people, transport and services.`,
    `- [Wildlife map](${SITE}/wildlife/): where birds, mammals, reptiles, frogs, fish and sea life were recorded in Victoria since 2021 (GBIF, CC0 and CC BY records); each suburb page lists the animals seen within 3 km.`,
    `- [Commute map](${SITE}/commute/): how long it takes from each suburb to work or school by train, tram and bus, by car or by bike.`,
    `- [How on time are trains, trams and buses](${SITE}/ontime/): our own count every 15 minutes of every Melbourne metro train, tram and bus, from Transport Victoria's live data, with downloadable numbers.`,
    `- [Train and tram disruptions](${SITE}/disruptions/): every PTV disruption on now or in the next 2 days, with the stations it covers.`,
    `- [Petrol prices](${SITE}/fuel/): petrol, diesel and LPG prices at every Victorian service station, about 24 hours old, from the Victorian Government's Servo Saver data; rank stations by price or distance, compare brands.`,
    `- Emergency departments: one page per Victorian public hospital with how long patients wait and which suburbs it is nearest to, e.g. ${SITE}/hospital/box-hill-hospital/`,
    `- Schools: one page per Victorian school (${(() => { try { return readdirSync(new URL('school/', dist)).length.toLocaleString('en-AU'); } catch { return 'over 2,000'; } })()}) with students, address, zoned suburbs and nearby schools, e.g. ${SITE}/school/aberfeldie-primary-school-4220/`,
    `- Places to visit: ${SPOTS.length} Victorian places with what they are, where, and the official site, e.g. ${SITE}/see/mcg/`,
    `- [Driving in Australia](${SITE}/driving/): overseas licences, phones, speed and tolls, state by state, each rule linked to its official page.`,
    `- [Updates](${SITE}/updates/): what changed in each version. [From the maker](${SITE}/notes/): notes from the person who makes the site.`,
    `- [Who to call, and first steps for newcomers](${SITE}/help/): emergency and help lines, and what to sort out when you arrive.`,
    `- [Corrections](${SITE}/corrections/): each time something on the site was wrong and when it was fixed.`, '',
    '## Our own records', '', `- [Records we keep](${SITE}/vic/records/): PTV train notices (hours without trains), VicTraffic flooded roads, fallen trees and landslips, daily PM2.5 at EPA sites, on-time counts and council headlines, saved every 15 minutes because the official feeds keep no past. Daily copies: https://github.com/settlemap/settlemap.github.io/tree/data-archive`, '',
    '## Reuse', '', 'Each figure keeps its source\'s licence (listed on the Sources page); most are CC BY 4.0, so credit the original source when you reuse them. The site\'s own text, design and code are © SettleMap Victoria.', '',
    '## About', '', `- [Where the data comes from](${SITE}/sources/): ${E.spLead}`, `- [About](${SITE}/about/): who made it and why, and how to get in touch.`, '',
    '## Data files', '', `Updated with each site update: ${SITE}/stats.json (crime by Victorian suburb), ${SITE}/suburbs/vic/index.json (every suburb page and its data file).`, ''].join('\n'));
}
console.log(`dist ready: ${readdirSync(dist).length} entries`);
