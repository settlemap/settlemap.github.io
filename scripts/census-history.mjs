// Census 2016 profiles for VIC suburbs whose boundary hasn't changed since, for the suburb pages' history.
// ABS 2016 GCP DataPack (State Suburbs, VIC) and the ABS 2021 SAL areas, both CC BY 4.0. The 2016 Census
// doesn't change, so this runs by hand (node scripts/census-history.mjs). Writes data/census-2016.json.
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import XLSX from 'xlsx';
import { csv, build2016 } from './lib/census-history.mjs';
import { salName } from './lib/census.mjs';

const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const ZIP = 'https://www.abs.gov.au/census/find-census-data/datapacks/download/2016_GCP_SSC_for_VIC_short-header.zip';
const SAL = 'https://geo.abs.gov.au/arcgis/rest/services/ASGS2021/SAL/MapServer/0/query';

const dir = await mkdtemp(join(tmpdir(), 'c16-'));
try {
  const zip = join(dir, 'g.zip');
  const res = await fetch(ZIP, { headers: UA, signal: AbortSignal.timeout(300e3) });
  if (!res.ok) throw new Error(`2016 GCP ${res.status}`);
  await writeFile(zip, Buffer.from(await res.arrayBuffer()));
  const read = (pat) => execFileSync('unzip', ['-p', zip, pat], { maxBuffer: 1 << 28 });
  const table = (t) => csv(read(`*2016Census_${t}_VIC_SSC.csv`).toString());
  // G13 is split over four files by column; join them back per suburb.
  const g13 = new Map();
  for (const part of ['G13A', 'G13B', 'G13C', 'G13D']) for (const r of table(part)) Object.assign(g13.get(r.SSC_CODE_2016) ?? g13.set(r.SSC_CODE_2016, {}).get(r.SSC_CODE_2016), r);
  const wb = XLSX.read(read('*geog_desc_1st_and_2nd_release.xlsx'));
  const ssc = new Map();
  for (const r of XLSX.utils.sheet_to_json(wb.Sheets['2016_ASGS_Non-ABS_Structures'], { header: 1 })) {
    if (r[0] === 'SSC' && String(r[1]).startsWith('SSC2')) ssc.set(String(r[1]), { name: String(r[3]), area: Number(r[4]) });
  }
  // 2021 suburb areas for VIC, paged.
  const sal = new Map();
  for (let off = 0; ; off += 1000) {
    const q = new URLSearchParams({ where: "state_code_2021='2'", outFields: 'sal_name_2021,area_albers_sqkm', returnGeometry: 'false', resultOffset: off, resultRecordCount: 1000, f: 'json' });
    const j = await (await fetch(`${SAL}?${q}`, { headers: UA, signal: AbortSignal.timeout(120e3) })).json();
    if (j.error) throw new Error(`SAL: ${j.error.message}`);
    for (const f of j.features) sal.set(salName(f.attributes.sal_name_2021).toLowerCase(), f.attributes.area_albers_sqkm);
    if (!j.exceededTransferLimit && j.features.length < 1000) break;
  }
  const suburbs = build2016({ g02: table('G02'), g13: [...g13.values()], g33: table('G33') }, ssc, sal);
  await writeFile(new URL('../data/census-2016.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), census: 2016, suburbs }));
  console.log(`census 2016: ${Object.keys(suburbs).length} of ${ssc.size} SSC matched (VIC SAL ${sal.size})`);
} finally { await rm(dir, { recursive: true, force: true }); }
