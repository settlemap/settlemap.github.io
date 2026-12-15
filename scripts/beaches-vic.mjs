// Port Phillip Bay beach samples from EPA Victoria's Beach Report (CC BY 4.0, © State Government of Victoria):
// lab results for 36 beaches, sampled about weekly from September to May. 1 request (~400 KB). Writes
// data/beaches-vic.json. EPA has no feed for the daily forecast, so pages link to Beach Report for that.
import { writeFile } from 'node:fs/promises';
import XLSX from 'xlsx';
import { beachSites } from './lib/beach-vic.mjs';

const URL_ = 'https://apps.epa.vic.gov.au/datavic/Data_Vic/BeachReport/Beach_Report_enterococci_data.xlsx';
const res = await fetch(URL_, { signal: AbortSignal.timeout(60e3) });
if (!res.ok) throw new Error(`beach report ${res.status}`);
const wb = XLSX.read(Buffer.from(await res.arrayBuffer()));
const sheet = (n) => XLSX.utils.sheet_to_json(wb.Sheets[n] || {});
const sites = beachSites(sheet('Beach_Report'), sheet('site_metadata'));
if (sites.length < 20) throw new Error(`beach report: only ${sites.length} beaches, keeping the last file`);
await writeFile(new URL('../data/beaches-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), modified: res.headers.get('last-modified'), sites }));
console.log(`beaches-vic: ${sites.length} beaches, latest sample ${sites.map((s) => s.s[0].at).sort().at(-1)}`);
