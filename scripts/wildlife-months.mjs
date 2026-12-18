// Statewide monthly counts for every species on the site, so the home map's species card can show when in the
// year each one is seen across Victoria without asking GBIF on every visit.
// Same filters as scripts/wildlife.mjs (datasets, open licences, 2021–2026), limited to Victoria by its GADM
// area (AUS.10_1). One request per species, one at a time with a pause, cached in data/wildlife-cache.json.
// Runs by hand after scripts/wildlife.mjs: node scripts/wildlife-months.mjs. Writes wildlife-months-vic.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { writeBoth } from './lib/derived.mjs';
import { DATASETS } from './lib/wildlife.mjs';

const UA = { 'User-Agent': 'SettleMap/1.0 (+https://settlemap.github.io; wildlife summaries with credit)' };
const API = 'https://api.gbif.org/v1';
const CACHE = new URL('../data/wildlife-cache.json', import.meta.url);
const PAUSE_MS = 300;
const filters = Object.keys(DATASETS).map((k) => `datasetKey=${k}`).join('&') + '&license=CC0_1_0&license=CC_BY_4_0&year=2021,2026&kingdomKey=1&gadmGid=AUS.10_1';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
      if (res.ok) return res.json();
      if (res.status === 404) return null;
      await sleep(5000 * (i + 1));
    } catch { await sleep(5000 * (i + 1)); }
  }
  throw new Error(`gave up: ${url}`);
}

const wl = JSON.parse(readFileSync(new URL('../data/wildlife-vic.json', import.meta.url), 'utf8'));
const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : { suburbs: {}, species: {} };
cache.months ||= {};
const save = () => writeFileSync(CACHE, JSON.stringify(cache));
const keys = Object.keys(wl.species);
let asked = 0;
for (const k of keys) {
  if (cache.months[k]) continue;
  const d = await get(`${API}/occurrence/search?${filters}&taxonKey=${k}&limit=0&facet=month`);
  const m = Array(12).fill(0);
  for (const c of d?.facets?.find((x) => x.field === 'MONTH')?.counts || []) m[+c.name - 1] = c.count;
  cache.months[k] = { n: d?.count || 0, m };
  asked++;
  if (asked % 50 === 0) { save(); console.log(`months ${Object.keys(cache.months).length}/${keys.length}`); }
  await sleep(PAUSE_MS);
}
save();
// Sea-only species (GBIF species profiles, from WoRMS and other checklists): only the "sea" group is asked, one
// request each. The build drops their records far from the coast (dropInlandMarine in lib/wildlife.mjs).
cache.profiles ||= {};
for (const k of keys.filter((k) => wl.species[k][3] === 'sea')) {
  if (k in cache.profiles) continue;
  const d = await get(`${API}/species/${k}/speciesProfiles?limit=50`);
  const r = d?.results || [];
  cache.profiles[k] = r.some((x) => x.marine === true) && !r.some((x) => x.terrestrial === true || x.freshwater === true);
  asked++; await sleep(PAUSE_MS);
}
save();
const marine = Object.keys(cache.profiles).filter((k) => cache.profiles[k] && wl.species[k]);
const out = {};
for (const k of keys) if (cache.months[k]) out[k] = [cache.months[k].n, cache.months[k].m];
await writeBoth('wildlife-months-vic.json', JSON.stringify({ updated: new Date().toISOString(), years: wl.years, species: out, marine }));
console.log(`done: ${Object.keys(out).length} species, ${marine.length} sea-only, ${asked} requests`);
