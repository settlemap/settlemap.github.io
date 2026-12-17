// Fatal and serious-injury road crashes, last 5 years in each dataset, as map points.
// QLD: "Crash data from Queensland roads" (data.qld.gov.au, CC BY 4.0).
// NSW: TfNSW "NSW crash data" (opendata.transport.nsw.gov.au, CC BY 4.0), xlsx with lat/lon.
// SA: "Road crash data" (data.sa.gov.au, CC BY 4.0), zipped CSV, coordinates in GDA94 / SA Lambert.
// VIC: "Victoria Road Crash Data" (opendata.transport.vic.gov.au, CC BY 4.0), accident.csv joined to node.csv for coordinates.
// Writes data/crashes.json { updated, sources, points: [[lat, lon, sev, year, state]] }, sev 1 = fatal, 2 = serious.
import { writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import XLSX from 'xlsx';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saLambert } from './sa-lambert.mjs';

const UA = { 'User-Agent': 'SafeMapAustralia/1.0 (+https://settlemap.github.io)' };
const csvLine = (l) => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
async function* rows(url) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  let head = null;
  for await (const line of createInterface({ input: Readable.fromWeb(res.body), crlfDelay: Infinity })) {
    const cells = csvLine(line.replace(/^﻿/, ''));
    if (!head) { head = cells; continue; }
    yield Object.fromEntries(head.map((h, i) => [h, cells[i]]));
  }
}
const r5 = (n) => Math.round(n * 1e4) / 1e4;

async function qld() {
  const all = [];
  for await (const r of rows('https://www.data.qld.gov.au/dataset/f3e0ca94-2d7b-44ee-abef-d6b06e9b0729/resource/e88943c0-5968-4972-a15f-38e120d72ec0/download/_1_crash_locations.csv')) {
    const sev = r.Crash_Severity === 'Fatal' ? 1 : r.Crash_Severity === 'Hospitalisation' ? 2 : 0;
    if (!sev) continue;
    const lat = +r.Crash_Latitude, lon = +r.Crash_Longitude;
    if (!lat || !lon) continue;
    all.push([r5(lat), r5(lon), sev, +r.Crash_Year, 'QLD']);
  }
  const last = all.reduce((m, p) => Math.max(m, p[3]), 0);
  return { points: all.filter((p) => p[3] > last - 5), years: `${last - 4}–${last}` };
}

async function vic() {
  const base = 'https://opendata.transport.vic.gov.au/dataset/bb77800e-1857-4edc-bf9e-e188437a1c8e/resource/';
  const keep = new Map();
  for await (const r of rows(base + '20772c1a-8b19-424a-a733-eb84f725f611/download/accident.csv')) {
    const sev = +r.SEVERITY; // 1 fatal, 2 serious injury, 3 other injury
    if (sev === 1 || sev === 2) keep.set(r.ACCIDENT_NO, [sev, +r.ACCIDENT_DATE.slice(0, 4)]);
  }
  const all = [];
  for await (const r of rows(base + '466fd3b5-201b-42b5-b10d-e926324fa215/download/node.csv')) {
    const k = keep.get(r.ACCIDENT_NO);
    if (!k || !+r.LATITUDE) continue;
    keep.delete(r.ACCIDENT_NO); // one point per crash
    all.push([r5(+r.LATITUDE), r5(+r.LONGITUDE), k[0], k[1], 'VIC']);
  }
  const last = all.reduce((m, p) => Math.max(m, p[3]), 0);
  return { points: all.filter((p) => p[3] > last - 5), years: `${last - 4}–${last}` };
}

async function nsw() {
  const res = await fetch('https://opendata.transport.nsw.gov.au/data/dataset/06f9cf3d-0a9d-4098-b0f0-fa9efbdd3921/resource/5accfb16-ef51-4b07-b2de-e46761fac721/download/nsw_road_crash_data_2021-2025_crash.xlsx', { headers: UA });
  if (!res.ok) throw new Error(`NSW ${res.status}`);
  const wb = XLSX.read(Buffer.from(await res.arrayBuffer()), { dense: true });
  const all = [];
  for (const r of XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]])) {
    const d = r['Degree of crash - detailed'];
    const sev = r['Degree of crash'] === 'Fatal' ? 1 : d === 'Serious Injury' ? 2 : 0;
    if (!sev || !r.Latitude) continue;
    all.push([r5(+r.Latitude), r5(+r.Longitude), sev, +r['Year of crash'], 'NSW']);
  }
  const last = all.reduce((m, p) => Math.max(m, p[3]), 0);
  return { points: all.filter((p) => p[3] > last - 5), years: `${last - 4}–${last}` };
}

async function sa() {
  const res = await fetch('https://data.sa.gov.au/data/dataset/21386a53-56a1-4edf-bd0b-61ed15f10acf/resource/7631278e-cf4b-49e3-bea3-4f02f55920db/download/2021-2025_data_sa_crash_as_at_20261009.zip', { headers: UA });
  if (!res.ok) throw new Error(`SA ${res.status}`);
  const dir = mkdtempSync(join(tmpdir(), 'sa-crash-'));
  try {
    const zip = join(dir, 'c.zip');
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    const name = execFileSync('unzip', ['-Z1', zip]).toString().split('\n').find((l) => /_Crash\.csv$/i.test(l));
    const text = execFileSync('unzip', ['-p', zip, name], { maxBuffer: 1 << 28 }).toString();
    const [head, ...lines] = text.split(/\r?\n/).filter(Boolean).map(csvLine);
    const col = (k) => head.indexOf(k);
    const [iF, iS, iY, iX, iYc] = ['Total Fats', 'Total SI', 'Year', 'ACCLOC_X', 'ACCLOC_Y'].map(col);
    const all = [];
    for (const c of lines) {
      const sev = +c[iF] > 0 ? 1 : +c[iS] > 0 ? 2 : 0;
      if (!sev || !+c[iX]) continue;
      const [lat, lon] = saLambert(+c[iX], +c[iYc]);
      all.push([r5(lat), r5(lon), sev, +c[iY], 'SA']);
    }
    const last = all.reduce((m, p) => Math.max(m, p[3]), 0);
    return { points: all.filter((p) => p[3] > last - 5), years: `${last - 4}–${last}` };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const sources = {}, points = [], failed = [];
for (const [st, fn] of [['NSW', nsw], ['QLD', qld], ['VIC', vic], ['SA', sa]]) {
  try { const r = await fn(); points.push(...r.points); sources[st] = r.years; console.log(st, r.years, r.points.length); }
  catch (e) { console.log(`${st} failed: ${e.message}`); failed.push(st); }
}
// A state that failed would vanish from the map for a month: keep the whole previous file and try again next run.
if (failed.length && existsSync(new URL('../data/crashes.json', import.meta.url))) { console.error(`crashes: ${failed.join(', ')} failed; previous file kept`); process.exit(1); }
if (!points.length) { console.error('crashes: nothing read'); process.exit(1); }
await writeFile(new URL('../data/crashes.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), sources, points }));
