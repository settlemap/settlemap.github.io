// Reads the public police RSS feeds and writes data/news.json.
// Only title, date, link, place and a short excerpt are kept; the full text
// stays on the police site.
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { SOURCES } from './sources.mjs';
import { policeCategory, policePlace } from './lib/police.mjs';
import { dropRepeats } from './lib/dedupe.mjs';
import { zonedTime } from './lib/stale.mjs';

const UA = 'SafeMapAustralia/1.0 (+https://settlemap.github.io)';

const decode = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&#8217;/g, '’').replace(/&amp;/g, '&');

const text = (html) => decode(decode(html)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (xml, name) => (xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)) || [])[1] || '';

// First one or two sentences, max ~260 chars, cut on a word boundary.
function excerpt(s) {
  const sentences = s.match(/[^.!?]+[.!?]+/g) || [s];
  let out = sentences[0];
  if (out.length < 120 && sentences[1]) out += sentences[1];
  if (out.length > 260) out = out.slice(0, 260).replace(/\s+\S*$/, '') + '…';
  return out.trim();
}

// Fallback: "in/at/around/near/from/over <Capitalised Place>" in the title, then the text.
// The geocoder later throws away anything that is not a real town or suburb.
const NOT_PLACE = /^(Police|Tasmania|Northern|Queensland|Emergency|Crime|Woolworths|Coles|The)\b/;
function guessPlace(...texts) {
  for (const s of texts) {
    for (const m of s.matchAll(/\b(?:in|at|around|near|from|over)\s+((?:[A-Z][a-z]+)(?:\s+[A-Z][a-z]+){0,2})/g)) {
      const p = m[1].replace(/\s+(Street|Road|Highway|Avenue|Drive|Police|Station)\b.*$/, '');
      if (p && !NOT_PLACE.test(p) && !/\b(Street|Road|Highway)$/.test(m[1])) return p;
    }
  }
  return '';
}

// Suburb and town centres from the ABS Suburbs and Localities list (data/localities.json, CC BY 4.0), looked up
// locally: no online geocoder (Nominatim's policy discourages regular automated lookups).
const LOC = new Map();
for (const [n, st, lat, lon] of (JSON.parse(await readFile(new URL('../data/localities.json', import.meta.url), 'utf8').catch(() => '{"items":[]}')).items || [])) {
  const k = `${n.toLowerCase()}|${st}`;
  LOC.set(k, LOC.has(k) ? null : [Number(lat.toFixed(4)), Number(lon.toFixed(4))]); // a name twice in one state: unknown
}
async function geocode(name, state) {
  return LOC.get(`${name.toLowerCase()}|${state}`) || null;
}

async function readFeed(src) {
  const res = await fetch(src.feed, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${src.state} ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
    const title = text(tag(item, 'title'));
    const body = text(tag(item, 'content:encoded') || tag(item, 'description'));
    const date = new Date(text(tag(item, 'pubDate')) || text(tag(item, 'dc:date')));
    const summary = excerpt(body);
    return {
      state: src.state, source: src.name, title, summary,
      place: policePlace(title, src.state) || guessPlace(title, summary),
      guessed: !policePlace(title, src.state),
      // Rough category, for filtering only: from the title, the summary only when the title has no category word.
      category: policeCategory(title, summary),
      date: isNaN(date) ? null : date.toISOString(),
      link: text(tag(item, 'link')),
    };
  }).filter((x) => x.title && x.link);
}

const items = [];
const status = [];
// The previous file: a feed that fails this run keeps what it said last time (police news for a day,
// emergencies for 3 hours), instead of that state's items vanishing until the feed answers again.
const prevNews = await readFile(new URL('../data/news.json', import.meta.url), 'utf8').then(JSON.parse, () => null);
const prevAge = prevNews?.updated ? Date.now() - Date.parse(prevNews.updated) : Infinity;
for (const src of SOURCES.filter((s) => s.feed)) {
  try {
    const got = await readFeed(src);
    items.push(...got);
    status.push({ state: src.state, ok: true, count: got.length });
  } catch (e) {
    const kept = prevAge < 864e5 ? (prevNews?.items || []).filter((x) => x.state === src.state) : [];
    items.push(...kept);
    status.push({ state: src.state, ok: false, error: String(e.message || e), ...(kept.length ? { kept: kept.length } : {}) });
  }
}

// ---------- live emergency incidents (fire, flood, storm, rescue) ----------
// Official emergency-service feeds that update every few minutes.
function centre(g) {
  if (!g) return null;
  if (g.type === 'Point') return [g.coordinates[1], g.coordinates[0]];
  if (g.type === 'GeometryCollection') {
    const pt = g.geometries.find((x) => x.type === 'Point');
    return centre(pt || g.geometries[0]);
  }
  const ring = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0][0] : null;
  if (!ring) return null;
  const lon = ring.reduce((a, c) => a + c[0], 0) / ring.length, lat = ring.reduce((a, c) => a + c[1], 0) / ring.length;
  return [lat, lon];
}
const round = (p) => p && [Number(p[0].toFixed(4)), Number(p[1].toFixed(4))];
const level = (s = '') => /emergency warning/i.test(s) ? 'emergency' : /watch and act/i.test(s) ? 'watch' : /advice/i.test(s) ? 'advice' : 'info';
const getJson = async (u) => (await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) })).json();

const LIVE = {
  async NSW() {
    const j = await getJson('https://www.rfs.nsw.gov.au/feeds/majorIncidents.json');
    return j.features.map((f) => {
      const p = f.properties, d = p.description || '';
      const pick = (k) => (d.match(new RegExp(`${k}:\\s*([^<]+)`)) || [])[1]?.trim() || '';
      const upd = pick('UPDATED');
      return { state: 'NSW', source: 'NSW Rural Fire Service', title: titleCase(p.title), kind: pick('TYPE') || 'Fire',
        level: level(p.category), status: pick('STATUS'), at: round(centre(f.geometry)),
        date: upd ? sydneyTime(upd) : null, link: 'https://www.rfs.nsw.gov.au/fire-information/fires-near-me' };
    });
  },
  async QLD() {
    const j = await getJson('https://publiccontent-gis-psba-qld-gov-au.s3.amazonaws.com/content/Feeds/BushfireCurrentIncidents/bushfireAlert.json');
    return j.features.map((f) => {
      const p = f.properties;
      // "Information - BLACKALL" items are plain call-outs: several can share a town, so name the road too.
      const info = /^Information\s*-/i.test(p.WarningTitle || '');
      const where = [p.Location, p.Locality].filter((v) => v && !/^unknown$/i.test(v)).map(titleCase).join(', ') || titleCase(p.WarningArea || '');
      const title = info ? `${p.SubType ? titleCase(p.SubType) + ' fire' : 'Fire'}${where ? ` – ${where}` : ''}` : (p.WarningTitle || '').replace(/\s+-\s+fire as at.*$/i, '');
      // PublishDate is when the whole feed was written; the item's own time is ItemDateTime.
      const when = p.ItemDateTimeLocal_ISO || p.PublishDateLocal_ISO || p.PublishDate;
      return { state: 'QLD', source: 'Queensland Fire Department', title,
        kind: 'Bushfire', level: level(p.WarningLevel), status: info ? titleCase(p.CurrentStatus || '') : p.CallToAction || '', at: round(centre(f.geometry)),
        date: when && Number.isFinite(Date.parse(when)) ? new Date(when).toISOString() : null,
        link: 'https://www.fire.qld.gov.au/current-incidents' };
    });
  },
};
// RFS writes Sydney wall time, "12 Dec 2026 11:38": AEDT in summer, AEST in winter.
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
export function sydneyTime(s) {
  const m = String(s).match(/^(\d{1,2}) ([A-Za-z]{3})\w* (\d{4}) (\d{1,2}):(\d{2})/); const mo = m && MON[m[2].toLowerCase()];
  return mo ? new Date(zonedTime(+m[3], mo, +m[1], +m[4], +m[5], 'Australia/Sydney')).toISOString() : null;
}
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s\-'(])\p{L}/gu, (c) => c.toUpperCase());

const live = [];
for (const [state, fn] of Object.entries(LIVE)) {
  try {
    const got = dropRepeats((await fn()).filter((x) => x.title && x.at));
    live.push(...got);
    status.push({ state, live: true, ok: true, count: got.length });
  } catch (e) {
    const kept = prevAge < 3 * 36e5 ? (prevNews?.live || []).filter((x) => x.state === state && !/Bureau of Meteorology|Geoscience/.test(x.source)) : [];
    live.push(...kept);
    status.push({ state, live: true, ok: false, error: String(e.message || e), ...(kept.length ? { kept: kept.length } : {}) });
  }
}

// National hazards written by their own jobs on their own intervals: earthquakes (quakes.mjs). Only what is
// still current joins the list, so a job that has been failing for a while can't leave old items up.
// (BoM warnings are not used: the Bureau's FTP terms allow personal use only, publishing needs registration.)
const HAZARDS = [
  ['quakes.json', 'Geoscience Australia earthquakes', (x) => Date.now() - Date.parse(x.date) < 7 * 864e5],
];
for (const [file, name, current] of HAZARDS) {
  const d = await readFile(new URL(`../data/${file}`, import.meta.url), 'utf8').then(JSON.parse, () => null);
  if (!d) continue; // that job hasn't run yet
  const got = (d.items || []).filter((x) => x.title && x.at && current(x));
  live.push(...got);
  status.push({ name, live: true, ok: true, count: got.length, updated: d.updated });
}

for (const i of items) {
  i.at = i.place ? await geocode(i.place, i.state) : null;
  // A guessed name that is not a real place (e.g. a person's name) is dropped.
  if (i.guessed && !i.at) i.place = '';
  delete i.guessed;
}
// Tasmania Police and NT Police allow their releases to be reproduced but not changed, so they are shown as
// written: never translated (scripts/translate.mjs and the page both skip `verbatim`).
for (const i of items) if (i.state === 'TAS' || i.state === 'NT') i.verbatim = true;
items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

await mkdir(new URL('../data/', import.meta.url), { recursive: true });
// Every feed failing means we're offline (or blocked), not that the news stopped: keep the last good file.
// (The hazard files read above are local, so they don't count as a feed that worked.)
if (status.length && !status.some((x) => x.ok && !x.name)) { console.error('every feed failed; keeping the previous file'); process.exit(1); }
await writeFile(new URL('../data/news.json', import.meta.url),
  JSON.stringify({ updated: new Date().toISOString(), status, sources: SOURCES, items, live }, null, 1));
console.log(status.map((s) => `${s.state || s.name}${s.live ? ' live' : ''}: ${s.ok ? s.count : 'FAILED ' + s.error}`).join('\n'));
