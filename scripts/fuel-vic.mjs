// Petrol prices at every Victorian station from the Fair Fuel Open Data API (Servo Saver, Service Victoria; CC BY 4.0).
// Needs FUEL_VIC_KEY; skipped without it. 2 requests a run (prices, brands); the limit is 10 a minute.
// The feed itself is about 24 hours behind the pump, so a few runs a day is enough. Writes data/fuel-vic.json and our daily record.
import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { stations, record, keepLast } from './lib/fuel.mjs';
import { atLeast } from './lib/guard.mjs';

const key = (process.env.FUEL_VIC_KEY || '').trim();
if (!key) { console.error('fuel-vic: no FUEL_VIC_KEY, skipped'); process.exit(0); }
const BASE = 'https://api.fuel.service.vic.gov.au/open-data/v1';
const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));

// The API guide's own rules: after a 429 wait the full minute, retry a server error twice, never retry a 400 or 403.
// The cap keeps one run under the 10-a-minute limit whatever goes wrong; update.mjs runs it every 6 hours.
let calls = 0;
async function get(path) {
  for (let i = 0; ; i++) {
    if (++calls > 6) throw new Error('fuel: request cap reached');
    const r = await fetch(BASE + path, { headers: { 'User-Agent': 'SettleMap/1.0 (+https://settlemap.github.io)', Accept: 'application/json', 'x-consumer-id': key, 'x-transactionid': randomUUID() }, signal: AbortSignal.timeout(60e3) });
    if (r.ok) return r.json();
    if (i >= (r.status === 429 ? 1 : 2) || ![429, 500, 503, 504].includes(r.status)) throw new Error(`fuel ${path} ${r.status}`);
    await wait(r.status === 429 ? 65 : 7);
  }
}
const prices = await get('/fuel/prices'), brands = await get('/fuel/reference-data/brands');
const fileUrl = new URL('../data/fuel-vic.json', import.meta.url);
const list = keepLast(stations(prices, brands), await readFile(fileUrl, 'utf8').then((t) => JSON.parse(t).stations, () => null));
const priced = list.filter((s) => Object.keys(s.p).length).length;
atLeast('fuel stations', priced, 700);
const histUrl = new URL('../data/fuel-history-vic.json', import.meta.url);
const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });
const hist = record(await readFile(histUrl, 'utf8').then(JSON.parse, () => null), list, day);
await writeFile(histUrl, JSON.stringify(hist));
await writeFile(fileUrl, JSON.stringify({ updated: new Date().toISOString(), stations: list }));
console.log(`fuel-vic: ${list.length} stations, ${priced} with a price, ${list.filter((s) => s.at).length} on the map, ${Object.keys(hist.days).length} days kept`);
