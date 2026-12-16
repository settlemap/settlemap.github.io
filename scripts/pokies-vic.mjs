// Poker machine losses per council, from the VGCCC's yearly density release (CC BY 4.0, © State Government of
// Victoria). The file's folder changes with each release, so its link is read from the VGCCC data page.
// 2 requests (~100 KB). Writes data/pokies-vic.json.
import { writeFile } from 'node:fs/promises';
import XLSX from 'xlsx';
import { pokiesByCouncil } from './lib/pokies.mjs';

const PAGE = 'https://www.vgccc.vic.gov.au/for-community/gambling-victoria/gambling-data';
const html = await fetch(PAGE, { signal: AbortSignal.timeout(60e3) }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`vgccc ${r.status}`))));
const href = html.match(/href="([^"]*Density[^"]*\.xlsx)"/i)?.[1];
if (!href) throw new Error('pokies: density file link not found');
const url = new URL(href, PAGE).href, res = await fetch(url, { signal: AbortSignal.timeout(60e3) });
if (!res.ok) throw new Error(`pokies ${res.status}`);
const wb = XLSX.read(Buffer.from(await res.arrayBuffer()));
const sheet = wb.SheetNames.filter((n) => /^Detail Data \d{4}-\d{2}$/.test(n)).sort().at(-1);
const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '' });
const out = pokiesByCouncil(rows);
if (Object.keys(out.councils).length < 70) throw new Error(`pokies: only ${Object.keys(out.councils).length} councils`);
const published = rows.flat().map(String).find((c) => /^Published:/.test(c))?.replace(/^Published:\s*/, '') || null;
await writeFile(new URL('../data/pokies-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), fy: sheet.replace('Detail Data ', ''), published, url, ...out }));
console.log(`pokies-vic: ${Object.keys(out.councils).length} councils, ${out.ranked} with machines, FY ${sheet}, state $${out.state.perAdult}/adult`);
