// NSW fixed speed and red-light speed camera locations (Transport for NSW open data, CC BY 4.0).
// The published list is from November 2021; the UI says so. No other state publishes locations as open data.
// Writes data/cameras.json { updated, asOf, points: [{ type: 'speed'|'redlight', place, road, school, at }] }.
import { writeFile } from 'node:fs/promises';

const BASE = 'https://opendata.transport.nsw.gov.au/data/dataset/fb34bd89-443a-448c-a4a5-7c8caab70c44/resource/';
const FILES = [['speed', 'bcf2f6f4-ecfb-40e1-a807-0d5eb5f51507/download/fixed-speed-cameras_1.csv'], ['redlight', 'debd70a9-f9f4-471c-81ae-c84098576ea6/download/red-light-speed-cameras_1.csv']];
const row = (line) => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };

const points = [];
for (const [type, path] of FILES) {
  const res = await fetch(BASE + path, { headers: { 'User-Agent': 'SafeMapAustralia/1.0 (+https://settlemap.github.io)' }, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`cameras ${res.status}`); // an error page must not replace the list with nothing
  const text = await res.text();
  for (const line of text.split(/\r?\n/).slice(1)) {
    const c = row(line);
    const lat = +c[4], lon = +c[5];
    if (!lat || !lon) continue;
    points.push({ type, place: c[1], road: c[2].replace(/\s*\(school zone\)/i, ''), school: c[0] === 'Y', at: [Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5] });
  }
}
if (!points.length) { console.error('cameras: no points read; previous file kept'); process.exit(1); }
await writeFile(new URL('../data/cameras.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), asOf: '2021-11', source: 'Transport for NSW, CC BY 4.0', points }));
console.log(`cameras: ${points.length}`);
