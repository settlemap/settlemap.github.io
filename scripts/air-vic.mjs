// EPA Victoria AirWatch sites and last full year's PM2.5 (data.vic, CC BY 4.0), to data/air-vic.json.
// The yearly workbook is ~90 MB of validated hourly data; set AIR_XLSX to use one on disk. Yearly.
import { writeFile, mkdtemp, rm, readFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { tmpdir } from 'node:os';
import { writeBoth } from './lib/derived.mjs';
import { join } from 'node:path';
import XLSX from 'xlsx';
import { parseSites, pm25Year } from './lib/air-vic.mjs';

const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const dir = await mkdtemp(join(tmpdir(), 'air-'));
try {
  let file = process.env.AIR_XLSX, year = +(process.env.AIR_YEAR || 0);
  if (!file) {
    const pkg = (await (await fetch('https://discover.data.vic.gov.au/api/3/action/package_show?id=epa-air-watch-all-sites-air-quality-hourly-averages-yearly', { headers: UA })).json()).result;
    const res0 = pkg.resources.filter((r) => /^Air Quality Readings - \d{4}$/.test(r.name)).sort((a, b) => a.name.localeCompare(b.name)).at(-1);
    year = +res0.name.slice(-4);
    const res = await fetch(res0.url, { headers: UA, signal: AbortSignal.timeout(900e3) });
    if (!res.ok) throw new Error(`air ${res.status}`);
    file = join(dir, 'air.xlsx');
    await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
  }
  const wb = XLSX.read(await readFile(file));
  const sites = parseSites(XLSX.utils.sheet_to_json(wb.Sheets.Metadata, { header: 1 }));
  for (const s of sites) {
    const sheet = wb.SheetNames.find((n) => n.endsWith(`_${s.id}`));
    const pm = sheet && pm25Year(XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1 }));
    if (pm) s.pm25 = pm;
  }
  if (sites.length < 8) throw new Error(`too few sites: ${sites.length}`);
  await writeBoth('air-vic.json', JSON.stringify({ updated: new Date().toISOString(), year, sites }));
  console.log(`air-vic: ${sites.length} sites, ${sites.filter((s) => s.pm25).length} with PM2.5 for ${year}`);
} finally { await rm(dir, { recursive: true, force: true }); }
