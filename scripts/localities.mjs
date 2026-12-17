// Every suburb and locality in Australia with a centre point, for the place search: ABS Australian Statistical
// Geography Standard 2021, Suburbs and Localities (SAL), from the ABS ArcGIS REST service
// (https://geo.abs.gov.au/arcgis/rest/services/ASGS2021/SAL/MapServer/0, CC BY 4.0). About 15,300 places in
// 8 requests of 2,000 (the service's page size); shapes are asked for simplified (~200 m) since only a centre is kept.
// Boundaries change with each ASGS edition (every five years), so a monthly run is plenty.
// Writes data/localities.json { updated, source, fields, items: [[name, state, lat, lon], ...] }, sorted by name.
// The point is inside the locality (scripts/lib/hazards.mjs areaCentre). On failure nothing is written.
import { writeFile } from 'node:fs/promises';
import { salRow } from './lib/localities.mjs';

const BASE = 'https://geo.abs.gov.au/arcgis/rest/services/ASGS2021/SAL/MapServer/0/query';
const PAGE = 2000, MAX_PAGES = 12; // ~15,350 records today: 8 pages; the cap stops a runaway loop
const rows = [];
let total = 0;
for (let page = 0; page < MAX_PAGES; page++) {
  const q = new URLSearchParams({
    where: '1=1', outFields: 'sal_name_2021,state_code_2021', returnGeometry: 'true', outSR: '4326',
    maxAllowableOffset: '0.002', geometryPrecision: '4', orderByFields: 'objectid', resultOffset: String(page * PAGE), resultRecordCount: String(PAGE), f: 'json',
  });
  const res = await fetch(`${BASE}?${q}`, { headers: { 'User-Agent': 'SafeMapAustralia/1.0 (+https://settlemap.github.io)' }, signal: AbortSignal.timeout(90000) });
  if (!res.ok) { console.error(`localities HTTP ${res.status}`); process.exit(1); }
  const d = await res.json();
  if (d.error || !Array.isArray(d.features)) { console.error(`localities: ${d.error?.message || 'no features'}`); process.exit(1); }
  total += d.features.length;
  for (const f of d.features) { const r = salRow(f); if (r) rows.push(r); }
  if (!d.exceededTransferLimit || d.features.length < PAGE) break;
}
if (rows.length < 10000) { console.error(`localities: only ${rows.length} places, keeping the previous file`); process.exit(1); }
rows.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
// One row per line keeps the file readable in a diff; it compresses to about a third with gzip.
const body = rows.map((r) => JSON.stringify(r)).join(',\n');
await writeFile(new URL('../data/localities.json', import.meta.url),
  `{"updated":"${new Date().toISOString()}","source":"ABS ASGS 2021 Suburbs and Localities, CC BY 4.0","fields":["name","state","lat","lon"],"items":[\n${body}\n]}\n`);
console.log(`localities: ${rows.length} of ${total}`);
