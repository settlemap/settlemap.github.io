// A photo and a two-sentence introduction for each species on the site.
// - Photo: the Wikidata image (P18) of the GBIF taxon (P846), from Wikimedia Commons, used only when its licence
//   is public domain, CC0, CC BY or CC BY-SA (no NC, no ND). Author and licence are kept and shown with it.
// - Introduction: the first two sentences of the English and Chinese Wikipedia articles linked from Wikidata
//   (CC BY-SA 4.0, credited with a link). Chinese is shown in Simplified characters.
// Requests: Wikidata 200 taxa at a time, Commons 50 files at a time, Wikipedia 20 articles at a time; one at a time
// with a pause, all cached in data/wildlife-cache.json. Runs by hand after scripts/wildlife.mjs:
// node scripts/wildlife-media.mjs. Writes wildlife-media-vic.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { writeBoth } from './lib/derived.mjs';
import { okLicence, plainText } from './lib/wildlife.mjs';
import * as OpenCC from 'opencc-js';

const toSimp = OpenCC.Converter({ from: 'tw', to: 'cn' });
const UA = { 'User-Agent': 'SettleMap/1.0 (+https://settlemap.github.io; wildlife summaries with credit)' };
const CACHE = new URL('../data/wildlife-cache.json', import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let asked = 0;
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      asked++;
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
      if (res.ok) return res.json();
      if (res.status === 404) return null;
      await sleep(5000 * (i + 1));
    } catch { await sleep(5000 * (i + 1)); }
  }
  throw new Error(`gave up: ${url}`);
}

const wl = JSON.parse(readFileSync(new URL('../data/wildlife-vic.json', import.meta.url), 'utf8'));
const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
cache.wd ||= {}; cache.files ||= {}; cache.wp ||= {};
const save = () => writeFileSync(CACHE, JSON.stringify(cache));
const keys = Object.keys(wl.species);

// 1. Wikidata: image file and article titles for each taxon.
const needWd = keys.filter((k) => !(k in cache.wd));
for (let i = 0; i < needWd.length; i += 200) {
  const part = needWd.slice(i, i + 200);
  const q = `SELECT ?g ?img ?en ?zh WHERE { VALUES ?g { ${part.map((k) => `"${k}"`).join(' ')} } ?t wdt:P846 ?g .
    OPTIONAL { ?t wdt:P18 ?img } OPTIONAL { ?en schema:about ?t ; schema:isPartOf <https://en.wikipedia.org/> }
    OPTIONAL { ?zh schema:about ?t ; schema:isPartOf <https://zh.wikipedia.org/> } }`;
  const d = await get(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`);
  const got = {};
  for (const b of d?.results?.bindings || []) {
    const o = (got[b.g.value] ||= {});
    if (b.img && !o.file) o.file = decodeURIComponent(b.img.value.split('/Special:FilePath/')[1] || '').replace(/_/g, ' ');
    if (b.en && !o.en) o.en = decodeURIComponent(b.en.value.split('/wiki/')[1]).replace(/_/g, ' ');
    if (b.zh && !o.zh) o.zh = decodeURIComponent(b.zh.value.split('/wiki/')[1]).replace(/_/g, ' ');
  }
  for (const k of part) cache.wd[k] = got[k] || {};
  save(); await sleep(1000);
}

// 2. Commons: licence, author and a 480 px thumbnail for each file.
const files = [...new Set(keys.map((k) => cache.wd[k]?.file).filter(Boolean))].filter((f) => !(f in cache.files));
for (let i = 0; i < files.length; i += 50) {
  const part = files.slice(i, i + 50);
  const d = await get(`https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=480&titles=${encodeURIComponent(part.map((f) => `File:${f}`).join('|'))}`);
  const pages = Object.values(d?.query?.pages || {});
  const norm = Object.fromEntries((d?.query?.normalized || []).map((n) => [n.to, n.from]));
  for (const f of part) cache.files[f] = null;
  for (const p of pages) {
    const ii = p.imageinfo?.[0], m = ii?.extmetadata || {};
    const f = (norm[p.title] || p.title || '').replace(/^File:/, '');
    if (!ii || !f) continue;
    cache.files[f] = { thumb: ii.thumburl || ii.url, page: ii.descriptionurl, lic: m.LicenseShortName?.value || '', licUrl: m.LicenseUrl?.value || '', author: plainText(m.Artist?.value || '') };
  }
  save(); await sleep(600);
}

// 3. Wikipedia: the first two sentences, English and Chinese (Simplified).
for (const [lang, field, extra] of [['en', 'en', ''], ['zh', 'zh', '&variant=zh-cn']]) {
  cache.wp[lang] ||= {};
  const titles = [...new Set(keys.map((k) => cache.wd[k]?.[field]).filter(Boolean))].filter((t) => !(t in cache.wp[lang]));
  for (let i = 0; i < titles.length; i += 20) {
    const part = titles.slice(i, i + 20);
    const d = await get(`https://${lang}.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&exintro=1&explaintext=1&exsentences=2&exlimit=20&redirects=1${extra}&titles=${encodeURIComponent(part.join('|'))}`);
    const back = {};
    for (const n of [...(d?.query?.normalized || []), ...(d?.query?.redirects || [])]) back[n.to] = back[n.from] || n.from;
    for (const t of part) cache.wp[lang][t] = '';
    for (const p of Object.values(d?.query?.pages || {})) {
      const t = back[p.title] || p.title;
      if (p.extract) cache.wp[lang][t in cache.wp[lang] ? t : p.title] = lang === 'zh' ? toSimp(p.extract.trim()) : p.extract.trim();
    }
    save(); await sleep(600);
  }
}

// 4. The published file: only open-licence photos; text only where an article exists.
const out = {};
for (const k of keys) {
  const w = cache.wd[k] || {}, f = w.file && cache.files[w.file];
  const row = {};
  if (f && okLicence(f.lic)) Object.assign(row, { img: String(f.thumb).split("?")[0], page: f.page, lic: f.lic, licUrl: f.licUrl, by: f.author });
  const en = w.en && cache.wp.en?.[w.en], zh = w.zh && cache.wp.zh?.[w.zh];
  if (en) Object.assign(row, { en, enT: w.en });
  if (zh) Object.assign(row, { zh, zhT: toSimp(w.zh) });
  if (Object.keys(row).length) out[k] = row;
}
await writeBoth('wildlife-media-vic.json', JSON.stringify({ updated: new Date().toISOString(), species: out }));
const n = (f) => Object.values(out).filter(f).length;
console.log(`done: ${keys.length} species, photo ${n((r) => r.img)}, English ${n((r) => r.en)}, Chinese ${n((r) => r.zh)}; ${asked} requests`);
