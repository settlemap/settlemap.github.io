// Public hospital emergency departments with their latest yearly ED times, from the AIHW MyHospitals API
// (no key; AIHW material is CC BY 4.0, aihw.gov.au/copyright). Writes data/hospitals.json for the Area page.
// Figures are yearly, so update.mjs runs this every 30 days (2 measures, about 14 MB in all).
import { writeFile, readFile } from 'node:fs/promises';
import { latestAll, hospitalList } from './lib/hospitals.mjs';

const API = 'https://myhospitalsapi.aihw.gov.au/api/v1';
const UA = { 'User-Agent': 'SafeMapAustralia/1.0 (+https://safemapaustralia.github.io)' };
const get = async (p) => {
  const res = await fetch(`${API}/${p}`, { headers: UA, signal: AbortSignal.timeout(180e3) });
  if (!res.ok) throw new Error(`${p} ${res.status}`);
  return (await res.json()).result;
};
const meta = new Map();
const dataset = async (id) => { if (!meta.has(id)) meta.set(id, await get(`datasets/${id}`)); return meta.get(id); };

// measure code -> field: departed within 4 hours (%), median time in ED (minutes). MYH0010 (treated on time)
// is published only per triage category, with no all-patients figure, so it isn't read.
const MEASURES = { MYH0005: 'in4', MYH0036: 'med' };
const out = new URL('../data/hospitals.json', import.meta.url);
try {
  const units = await get('reporting-units?reporting_unit_type=H');
  const values = {}; let period = null;
  for (const [code, field] of Object.entries(MEASURES)) {
    const items = await get(`measures/${code}/data-items`);
    const pick = await latestAll(items, dataset);
    if (!pick) { console.error(`hospitals: no "all patients" figures for ${code}`); continue; }
    if (field === 'med') period = [pick.start, pick.end];
    for (const x of items) if (x.data_set_id === pick.id && x.value != null) (values[x.reporting_unit_summary.reporting_unit_code] ??= {})[field] = Math.round(+x.value * 10) / 10;
  }
  const list = hospitalList(units, values);
  if (list.length < 100) throw new Error(`only ${list.length} hospitals with ED figures`);
  await writeFile(out, JSON.stringify({ updated: new Date().toISOString(), period, source: 'Australian Institute of Health and Welfare, MyHospitals, CC BY 4.0', link: 'https://www.aihw.gov.au/myhospitals', hospitals: list }));
  console.log(`hospitals: ${list.length} emergency departments, ${period?.join(' to ')}`);
} catch (e) {
  console.error(`hospitals: ${e.message}`);
  if (!(await readFile(out, 'utf8').catch(() => null))) process.exit(1);
}
