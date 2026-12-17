// Monthly climate for each travel destination (content/travel/*.json), written to content/travel/climate.json.
// Source: Open-Meteo historical weather API (ERA5 reanalysis, CC BY 4.0), daily values averaged by month.
// Climate averages don't change: run by hand when a destination is added (one request per new destination,
// none for those already in the file). Not part of the scheduled data jobs. FORCE=1 refetches everything.
// Open-Meteo counts a request by its size: every 2 weeks of data is one call, so 7 years is about 180 calls,
// against a free limit of 5,000 an hour and 10,000 a day. LIMIT=n stops after n places (run again an hour later).
// PLACES=<file> adds places from a { slug: [lat, lon] } file, for working out climate before a page exists.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';

const dir = new URL('../content/travel/', import.meta.url);
const out = new URL('climate.json', dir);
const have = existsSync(out) && !process.env.FORCE ? JSON.parse(readFileSync(out, 'utf8')) : {};
const FROM = `${process.env.FROM || 2019}-01-01`, TO = '2025-12-31', YEARS = +TO.slice(0, 4) - +FROM.slice(0, 4) + 1;
const LIMIT = +process.env.LIMIT || Infinity;
let done = 0;

// A place file has a slug and coordinates; the shared files (holidays, rules, ...) have neither.
const places = readdirSync(dir).filter((x) => x.endsWith('.json') && x !== 'climate.json')
  .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).filter((d) => d.slug && Array.isArray(d.at));
if (process.env.PLACES) for (const [slug, at] of Object.entries(JSON.parse(readFileSync(process.env.PLACES, 'utf8')))) places.push({ slug, at });
for (const d of places) {
  if (have[d.slug]?.max) continue; // older entries lack the hottest day and hot-day count: fetch those again
  if (done >= LIMIT) { console.log(`stopped after ${LIMIT}; run again later for the rest`); break; }
  done++;
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${d.at[0]}&longitude=${d.at[1]}&start_date=${FROM}&end_date=${TO}`
    + '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,sunshine_duration&timezone=auto';
  // At most ~3 of these a minute stays under the per-minute limit (600 calls); wait and retry once if hit anyway.
  if (done > 1) await new Promise((r) => setTimeout(r, 25e3));
  let res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (res.status === 429) { await new Promise((r) => setTimeout(r, 65e3)); res = await fetch(url, { signal: AbortSignal.timeout(60000) }); }
  if (!res.ok) { console.log(`${d.slug}: ${res.status}`); process.exitCode = 1; continue; }
  const day = (await res.json()).daily;
  const m = Array.from({ length: 12 }, () => ({ hi: 0, lo: 0, rain: 0, wet: 0, sun: 0, n: 0, max: -99, hot: 0 }));
  day.time.forEach((t, i) => {
    if (day.temperature_2m_max[i] == null) return; // a gap in the record: leave the day out rather than count it as 0°
    const o = m[+t.slice(5, 7) - 1];
    o.n++; o.hi += day.temperature_2m_max[i]; o.lo += day.temperature_2m_min[i] ?? 0;
    o.rain += day.precipitation_sum[i] ?? 0; o.sun += (day.sunshine_duration[i] ?? 0) / 3600;
    o.max = Math.max(o.max, day.temperature_2m_max[i]); if (day.temperature_2m_max[i] >= 35) o.hot++;
    if ((day.precipitation_sum[i] ?? 0) >= 1) o.wet++; // a "rain day": 1 mm or more, as the Bureau counts them
  });
  const r1 = (v) => Math.round(v * 10) / 10;
  have[d.slug] = {
    hi: m.map((o) => r1(o.hi / o.n)), lo: m.map((o) => r1(o.lo / o.n)), rain: m.map((o) => Math.round(o.rain / YEARS)),
    wet: m.map((o) => Math.round(o.wet / YEARS)), sun: m.map((o) => r1(o.sun / o.n)), max: m.map((o) => r1(o.max)), hot: m.map((o) => Math.round(o.hot / YEARS)), years: `${FROM.slice(0, 4)}–${TO.slice(0, 4)}`,
  };
  writeFileSync(out, JSON.stringify(have, null, 1) + '\n');
  console.log(`${d.slug}: done`);
}
writeFileSync(out, JSON.stringify(have, null, 1) + '\n');
