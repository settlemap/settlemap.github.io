// Liquor licences per suburb from Liquor Control Victoria's monthly list (data.vic, CC BY 4.0,
// © State Government of Victoria). The file name changes each month, so the newest one is looked up on data.vic.
// 2 requests (~5 MB). Writes data/liquor-vic.json.
import { writeFile } from 'node:fs/promises';
import XLSX from 'xlsx';
import { liquorBySuburb } from './lib/liquor.mjs';

const pkg = await fetch('https://discover.data.vic.gov.au/api/3/action/package_show?id=victorian-liquor-licences-by-location', { signal: AbortSignal.timeout(60e3) }).then((r) => r.json());
const res = (pkg?.result?.resources || []).filter((r) => /xlsx?$/i.test(r.url || '') || /xlsx?/i.test(r.format || '')).sort((a, b) => String(b.created).localeCompare(String(a.created)))[0];
if (!res) throw new Error('liquor: no spreadsheet on data.vic');
const file = await fetch(res.url, { signal: AbortSignal.timeout(120e3) });
if (!file.ok) throw new Error(`liquor ${file.status}`);
const wb = XLSX.read(Buffer.from(await file.arrayBuffer()));
const out = liquorBySuburb(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }));
if (out.n < 15000) throw new Error(`liquor: only ${out.n} licences, keeping the last file`);
// "…_30_November_2026.xlsx" -> 2026-11-30, so pages can write the date in their own language.
const m = res.url.match(/(\d{1,2})_([A-Za-z]+)_(\d{4})\.xlsx/i), mi = m ? new Date(`${m[2]} 1, 2000`).getMonth() : -1;
const asOf = m && mi >= 0 ? `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
await writeFile(new URL('../data/liquor-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), asOf, url: res.url, n: out.n, suburbs: out.suburbs }));
console.log(`liquor-vic: ${out.n} licences, ${Object.keys(out.suburbs).length} keys, as of ${asOf}`);
