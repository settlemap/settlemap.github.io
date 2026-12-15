// EPA Victoria live air quality for every monitoring site (needs EPA_VIC_KEY, a free key from
// portal.api.epa.vic.gov.au, product "environment-monitoring"). One request a run. Skipped without a key.
import { writeFile } from 'node:fs/promises';
import { epaSites } from './lib/epa-air.mjs';
import { atLeast } from './lib/guard.mjs';
import { recordAir, airDays } from './lib/air-history.mjs';
import { readFile } from 'node:fs/promises';

const key = (process.env.EPA_VIC_KEY || '').trim();
if (!key) { console.error('air-epa: no EPA_VIC_KEY, skipped'); process.exit(0); }
const URL_ = 'https://gateway.api.epa.vic.gov.au/environmentMonitoring/v1/sites/parameters?environmentalSegment=air';
// The portal doesn't name the key header: EPA's gateway is Azure API Management, which takes either of these.
let res;
for (const h of ['X-API-Key', 'Ocp-Apim-Subscription-Key']) {
  res = await fetch(URL_, { headers: { [h]: key, Accept: 'application/json', 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' }, signal: AbortSignal.timeout(60e3) });
  if (res.status !== 401) break;
}
if (!res.ok) throw new Error(`epa ${res.status}`);
const sites = epaSites(await res.json());
atLeast('EPA air sites', sites.length, 15);
// The live site's history file is downloaded first (update.mjs), so the daily record carries on run to run.
const histUrl = new URL('../data/air-history-vic.json', import.meta.url);
const hist = recordAir(await readFile(histUrl, 'utf8').then(JSON.parse, () => null), sites);
await writeFile(histUrl, JSON.stringify(hist));
await writeFile(new URL('../data/air-epa-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), sites, days: airDays(hist) }));
console.log(`air-epa: ${sites.length} sites`);
