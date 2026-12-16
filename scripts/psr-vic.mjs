// EPA Victoria Priority Sites Register points from Vicmap's open WFS (CC BY 4.0). 1 request (~80 KB).
// Writes data/psr-vic.json.
import { writeFile } from 'node:fs/promises';
import { psrSites } from './lib/psr.mjs';

const URL_ = 'https://opendata.maps.vic.gov.au/geoserver/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=open-data-platform:psr_point&outputFormat=application/json';
const res = await fetch(URL_, { signal: AbortSignal.timeout(60e3) });
if (!res.ok) throw new Error(`psr ${res.status}`);
const sites = psrSites(await res.json());
if (sites.length < 50) throw new Error(`psr: only ${sites.length} sites, keeping the last file`);
await writeFile(new URL('../data/psr-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), sites }));
console.log(`psr-vic: ${sites.length} sites`);
