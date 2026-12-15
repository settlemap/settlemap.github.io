// Samples how late Melbourne's trains, trams and buses are running right now (Transport Victoria GTFS Realtime,
// CC BY 4.0, needs TRANSPORT_VIC_KEY) and adds it to data/punctuality-vic.json, which keeps the last 28 days.
// Three requests a run. Only as good as how often it runs: the 15-minute timer (docs/data-sources.md) fills it.
import { readFile, writeFile } from 'node:fs/promises';
import GtfsRt from 'gtfs-realtime-bindings';
import { sample, addSample, addOdd, summary, melbNow, bandOf, routeKey } from './lib/punctuality.mjs';

const key = (process.env.TRANSPORT_VIC_KEY || '').split(',')[0].trim();
if (!key) { console.error('punctuality: no TRANSPORT_VIC_KEY, skipped'); process.exit(0); }
const file = new URL('../data/punctuality-vic.json', import.meta.url);
const store = await readFile(file, 'utf8').then(JSON.parse, () => ({}));
const tp = await readFile(new URL('../data/transport-vic.json', import.meta.url), 'utf8').then(JSON.parse, () => ({}));
const names = tp.rid || {};

const FEED = 'https://api.opendata.transport.vic.gov.au/opendata/public-transport/gtfs/realtime/v1';
const counts = {}, odd = [];
for (const [path, kind] of [['metro/trip-updates', 'train'], ['tram/trip-updates', 'tram'], ['bus/trip-updates', 'bus']]) {
  const res = await fetch(`${FEED}/${path}`, { headers: { KeyID: key }, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  const msg = GtfsRt.transit_realtime.FeedMessage.decode(new Uint8Array(await res.arrayBuffer()));
  Object.assign(counts, sample(msg.entity, kind, (rid, tripId) => routeKey(rid, names, tripId), odd));
}
const now = melbNow(Date.now());
addSample(store, { day: now.day, band: bandOf(now.dow, now.hour) }, counts);
store.updated = new Date().toISOString();
addOdd(store, store.updated, odd); // very late trips with their time, to tell a real incident from a feed glitch
store.samples = (store.samples || 0) + 1;
delete store.lines; // older files carried the summary inside; it now has its own small file
// A guard on size: the store is downloaded and republished every run. Over the cap, drop the oldest days.
const CAP = 5e6;
let text = JSON.stringify(store);
while (text.length > CAP && Object.keys(store.days).length > 7) {
  delete store.days[Object.keys(store.days).sort()[0]];
  console.error(`punctuality: store over ${CAP / 1e6} MB, dropped the oldest day`);
  text = JSON.stringify(store);
}
await writeFile(file, text);
// What the pages read: the summary only, a few hundred KB at most.
await writeFile(new URL('../data/punctuality-lines-vic.json', import.meta.url), JSON.stringify({ updated: store.updated, since: Object.keys(store.days).sort()[0], days: Object.keys(store.days).length, lines: summary(store) }));
console.log(`punctuality: ${Object.keys(counts).length} lines this sample, ${store.samples} samples, store ${(text.length / 1e6).toFixed(2)} MB`);
