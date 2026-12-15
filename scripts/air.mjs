// Air quality stations, latest hourly PM2.5 (the pollutant bushfire smoke shows up in).
// NSW: Air Quality API (DCCEEW NSW, CC BY 4.0). QLD: DESI air data XML feed (CC BY 4.0).
// ACT: ACT Health air quality monitoring on data.act.gov.au (CC BY 4.0).
// Rated with the NSW 1-hour PM2.5 categories so stations from all states compare on one scale.
// Writes data/air.json { updated, points: [{ name, state, at, pm25, cat, time, link }] }.
import { readFile, writeFile } from 'node:fs/promises';
import { atLeast } from './lib/guard.mjs';

const UA = { 'User-Agent': 'SafeMapAustralia/1.0 (+https://safemapaustralia.github.io)' };
const get = (url, init = {}) => fetch(url, { headers: UA, signal: AbortSignal.timeout(30000), ...init }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; });
// Instruments sometimes report small negative values around zero; those readings are dropped.
const CAT = (v) => (v == null || v < 0 ? null : v < 25 ? 1 : v < 50 ? 2 : v < 100 ? 3 : v < 300 ? 4 : 5); // good, fair, poor, very poor, extremely poor
const points = [];
const r4 = (n) => Math.round(n * 1e4) / 1e4;
const title = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

async function nsw() {
  const sites = await (await get('https://data.airquality.nsw.gov.au/api/Data/get_SiteDetails')).json();
  const day = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(d); // Sydney date, daylight saving included
  // The API takes ~10-20 s per request whatever its size, so ask in batches, four at a time,
  // and stop asking after 3 minutes (stations already answered are kept).
  const obs = [], batches = [], stop = Date.now() + 180000;
  for (let i = 0; i < sites.length; i += 10) batches.push(sites.slice(i, i + 10).map((s) => s.Site_Id));
  const worker = async () => {
    for (let ids; (ids = batches.shift()) && Date.now() < stop;) try {
      obs.push(...await (await get('https://data.airquality.nsw.gov.au/api/Data/get_Observations', {
        method: 'POST', headers: { ...UA, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60000),
        body: JSON.stringify({ Parameters: ['PM2.5'], Sites: ids, StartDate: day(new Date()), EndDate: day(new Date(Date.now() + 864e5)), Categories: ['Averages'], SubCategories: ['Hourly'], Frequency: ['Hourly average'] }),
      })).json());
    } catch { /* slow or failed: skip this batch and keep the rest */ }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (!obs.length) throw new Error('no observations');
  const last = new Map();
  for (const o of obs) if (o.Value != null && (!last.get(o.Site_Id) || o.Hour > last.get(o.Site_Id).Hour)) last.set(o.Site_Id, o);
  let n = 0;
  for (const s of sites) {
    const o = last.get(s.Site_Id); if (!o || !s.Latitude || o.Value < 0) continue;
    points.push({ name: title(s.SiteName), state: 'NSW', at: [r4(s.Latitude), r4(s.Longitude)], pm25: Math.round(o.Value * 10) / 10, cat: CAT(o.Value), time: `${o.Date}T${String(o.Hour).padStart(2, '0')}:00:00+10:00`, link: 'https://www.airquality.nsw.gov.au/' });
    n++;
  }
  return n;
}
async function qld() {
  const x = await (await get('https://apps.des.qld.gov.au/air-quality/xml/feed.php?category=1&region=ALL')).text();
  let n = 0;
  for (const m of x.matchAll(/<station name="([^"]+)" information="([^"]+)" longitude="([-\d.]+)" latitude="([-\d.]+)" measurementhour="(\d+)" measurementdate="([\d-]+)">([\s\S]*?)<\/station>/g)) {
    const pm = m[7].match(/name="Particle PM2\.5"[^>]*>([\d.]+)</);
    if (!pm || +pm[1] < 0) continue;
    const v = +pm[1];
    points.push({ name: m[1], state: 'QLD', at: [r4(+m[4]), r4(+m[3])], pm25: v, cat: CAT(v), time: `${m[6]}T${m[5].padStart(2, '0')}:00:00+10:00`, link: m[2].replace(/&amp;/g, '&') });
    n++;
  }
  return n;
}
async function act() {
  const rows = await (await get('https://www.data.act.gov.au/resource/94a5-zqnn.json?$limit=30&$order=datetime%20DESC')).json();
  const seen = new Set(); let n = 0;
  for (const r of rows) {
    if (seen.has(r.name) || r.pm2_5_1_hr == null || +r.pm2_5_1_hr < 0 || !r.gps) continue;
    seen.add(r.name);
    const v = +r.pm2_5_1_hr;
    points.push({ name: r.name, state: 'ACT', at: [r4(+r.gps.latitude), r4(+r.gps.longitude)], pm25: v, cat: CAT(v), time: `${r.datetime}+10:00`, link: 'https://www.act.gov.au/health/topics/environment-and-health/air-quality' });
    n++;
  }
  return n;
}
// States run side by side. A state that fails keeps its previous readings while they are under 3 hours old.
let prev = [];
try { prev = JSON.parse(await readFile(new URL('../data/air.json', import.meta.url), 'utf8')).points || []; } catch {}
const status = await Promise.all([['NSW', nsw], ['QLD', qld], ['ACT', act]].map(async ([name, fn]) => {
  try { return { name, ok: true, n: await fn() }; } catch (e) {
    console.log(`air ${name} failed: ${e.message}`);
    const kept = prev.filter((p) => p.state === name && Date.now() - new Date(p.time) < 3 * 36e5);
    points.push(...kept);
    return { name, ok: false, kept: kept.length };
  }
}));
points.sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));
atLeast('air points', points.length, 50);
await writeFile(new URL('../data/air.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), status, points }));
console.log('air', status.map((s) => `${s.name} ${s.ok ? s.n : 'x'}`).join(', '));
