// Wildlife near each Victorian suburb: the animals recorded within 3 km of its centre since 2021, and in which
// months, from GBIF (the same records the Atlas of Living Australia holds: the Victorian Biodiversity Atlas,
// iNaturalist observations their authors licensed CC0 or CC BY, museum collections, Reef Life Survey ...).
// Writes wildlife-vic.json { updated, years, datasets, species: { key: [scientific, en, zh, group] },
// suburbs: { id: { n, v: [[key, records]...], o: [[key, records]...], m: [12 monthly counts] } } }.
//
// Rules this keeps:
// - Only records licensed CC0 or CC BY 4.0, and only from datasets whose own licence is not non-commercial.
//   eBird is left out on purpose: its own terms limit republishing, whatever licence GBIF shows.
// - Threatened species (IUCN vulnerable, endangered, critically endangered) are not listed by suburb, so no
//   page points anyone to where they live. Sensitive Victorian records are already withheld or blurred by the
//   Victorian Biodiversity Atlas before they reach GBIF.
// - One request at a time with a pause, and every answer cached, so a rerun only asks for what is missing.
// Runs by hand on the laptop (a few hours the first time): node scripts/wildlife.mjs. FRESH=1 starts over.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { writeBoth } from './lib/derived.mjs';
import { groupOf, DATASETS } from './lib/wildlife.mjs';
import * as OpenCC from 'opencc-js';

// Some names only exist in Traditional characters (GBIF vernacular names, Wikidata zh-hant): show them Simplified.
const toSimp = OpenCC.Converter({ from: 'tw', to: 'cn' });

const UA = { 'User-Agent': 'SettleMap/1.0 (+https://settlemap.github.io; wildlife summaries with credit)' };
const API = 'https://api.gbif.org/v1';
const CACHE = new URL('../data/wildlife-cache.json', import.meta.url);
const RADIUS_KM = 3, YEARS = '2021,2026', PAUSE_MS = 250;

export { DATASETS };

export const GROUP_OF = groupOf;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
      if (res.ok) return res.json();
      if (res.status === 404) return null;
      await sleep(5000 * (i + 1)); // 429 or 5xx: back off and try again
    } catch { await sleep(5000 * (i + 1)); }
  }
  throw new Error(`gave up: ${url}`);
}

const cache = existsSync(CACHE) && !process.env.FRESH ? JSON.parse(readFileSync(CACHE, 'utf8')) : { suburbs: {}, species: {} };
const save = () => writeFileSync(CACHE, JSON.stringify(cache));
const filters = Object.keys(DATASETS).map((k) => `datasetKey=${k}`).join('&') + `&license=CC0_1_0&license=CC_BY_4_0&year=${YEARS}&kingdomKey=1`;

// 1. Each suburb: vertebrates and all animals within 3 km, with months.
const dir = new URL('../data/suburbs/vic/', import.meta.url);
const subs = readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_')).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).filter((r) => r.centre);
if (process.env.ONLY) subs.splice(0, subs.length, ...subs.filter((r) => process.env.ONLY.split(',').includes(r.id.replace(/^vic\//, ''))));
let asked = 0;
for (const r of subs) {
  if (cache.suburbs[r.id]) continue;
  const at = `geoDistance=${r.centre[0]},${r.centre[1]},${RADIUS_KM}km`;
  const all = await get(`${API}/occurrence/search?${filters}&${at}&limit=0&facet=speciesKey&facet=month&facetLimit=40`);
  await sleep(PAUSE_MS);
  const vert = await get(`${API}/occurrence/search?${filters}&phylumKey=44&${at}&limit=0&facet=speciesKey&facetLimit=40`);
  await sleep(PAUSE_MS);
  const facet = (d, f) => d?.facets?.find((x) => x.field === f)?.counts || [];
  const m = Array(12).fill(0);
  for (const c of facet(all, 'MONTH')) m[+c.name - 1] = c.count;
  cache.suburbs[r.id] = { n: all?.count || 0, v: facet(vert, 'SPECIES_KEY').map((c) => [+c.name, c.count]), o: facet(all, 'SPECIES_KEY').map((c) => [+c.name, c.count]), m };
  if (++asked % 25 === 0) { save(); console.log(`${Object.keys(cache.suburbs).length}/${subs.length} suburbs`); }
}
save();

// 2. Each species seen: names (English and Chinese where GBIF has them), group, and threat status.
const keys = [...new Set(Object.values(cache.suburbs).flatMap((s) => [...s.v, ...s.o].map(([k]) => k)))];
for (const k of keys) {
  if (cache.species[k]) continue;
  const sp = await get(`${API}/species/${k}`); await sleep(PAUSE_MS);
  const vn = await get(`${API}/species/${k}/vernacularNames?limit=200`); await sleep(PAUSE_MS);
  const iucn = await get(`${API}/species/${k}/iucnRedListCategory`); await sleep(PAUSE_MS);
  const names = vn?.results || [];
  const pick = (lang) => names.find((x) => x.language === lang && x.preferred)?.vernacularName || names.find((x) => x.language === lang)?.vernacularName || '';
  cache.species[k] = { sci: sp?.canonicalName || sp?.scientificName || '', en: pick('eng') || sp?.vernacularName || '', zh: pick('zho'), group: sp ? GROUP_OF(sp) : 'other', iucn: iucn?.code || '' };
  if (keys.indexOf(k) % 50 === 0) { save(); console.log(`species ${keys.indexOf(k)}/${keys.length}`); }
}
save();

// 2b. Chinese names: Wikidata's Simplified Chinese label for each GBIF taxon (P846), CC0, 200 at a time.
const needZh = keys.filter((k) => cache.species[k] && cache.species[k].zhs === undefined);
for (let i = 0; i < needZh.length; i += 200) {
  const part = needZh.slice(i, i + 200);
  const q = `SELECT ?g ?hans ?cn ?zh WHERE { VALUES ?g { ${part.map((k) => `"${k}"`).join(' ')} } ?t wdt:P846 ?g .
    OPTIONAL { ?t rdfs:label ?hans FILTER(LANG(?hans) = "zh-hans") } OPTIONAL { ?t rdfs:label ?cn FILTER(LANG(?cn) = "zh-cn") } OPTIONAL { ?t rdfs:label ?zh FILTER(LANG(?zh) = "zh") } }`;
  const d = await get(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`);
  const got = {};
  for (const b of d?.results?.bindings || []) got[b.g.value] = b.hans?.value || b.cn?.value || got[b.g.value] || '';
  for (const k of part) cache.species[k].zhs = got[k] || '';
  save(); await sleep(1000);
}

// 3. The published file: threatened species dropped, plain arrays to keep it small.
const THREAT = new Set(['VU', 'EN', 'CR']);
const ok = (k) => cache.species[k] && !THREAT.has(cache.species[k].iucn) && cache.species[k].group !== 'other';
const species = {}, suburbs = {}, byId = new Map(subs.map((r) => [r.id, r]));
for (const [id, s] of Object.entries(cache.suburbs)) {
  if (!s.n) continue;
  const v = s.v.filter(([k]) => ok(k)).slice(0, 24), o = s.o.filter(([k]) => ok(k) && !v.some(([x]) => x === k)).slice(0, 12);
  for (const [k] of [...v, ...o]) { const x = cache.species[k]; species[k] = [x.sci, x.en, toSimp(x.zhs || x.zh || ''), x.group]; }
  const r = byId.get(id);
  suburbs[id] = { name: r?.name || '', c: r?.centre || null, n: s.n, v, o, m: s.m };
}
await writeBoth('wildlife-vic.json', JSON.stringify({ updated: new Date().toISOString(), years: '2021–2026', radiusKm: RADIUS_KM, datasets: Object.values(DATASETS), species, suburbs }));
console.log(`wildlife-vic.json: ${Object.keys(suburbs).length} suburbs, ${Object.keys(species).length} species`);
