// City of Casey waste collection areas (CC BY 3.0, City of Casey open data) per suburb. 1 request.
// Writes data/bins-casey.json. Casey publishes no anchor date for "Week 1/2/3", so pages link to Casey's own
// lookup for which week is current.
import { writeFile } from 'node:fs/promises';
import { binsBySuburb } from './lib/bins.mjs';

const URL_ = 'https://data.casey.vic.gov.au/api/explore/v2.1/catalog/datasets/waste-collection-area/exports/json?select=suburb,zonedesc,day';
const res = await fetch(URL_, { signal: AbortSignal.timeout(60e3) });
if (!res.ok) throw new Error(`casey bins ${res.status}`);
const suburbs = binsBySuburb(await res.json());
if (Object.keys(suburbs).length < 15) throw new Error(`casey bins: only ${Object.keys(suburbs).length} suburbs`);
await writeFile(new URL('../data/bins-casey.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), suburbs }));
console.log(`bins-casey: ${Object.keys(suburbs).length} suburbs`);
