// Samples how late Melbourne's trains and trams are running right now (Transport Victoria GTFS Realtime,
// CC BY 4.0, needs TRANSPORT_VIC_KEY) and adds it to data/punctuality-vic.json, which keeps the last 28 days.
// Two requests a run. Only as good as how often it runs: the 15-minute timer (docs/data-sources.md) fills it.
import { readFile, writeFile } from 'node:fs/promises';
import GtfsRt from 'gtfs-realtime-bindings';
import { sample, addSample, summary, melbNow, isPeak, routeKey } from './lib/punctuality.mjs';

const key = (process.env.TRANSPORT_VIC_KEY || '').split(',')[0].trim();
if (!key) { console.error('punctuality: no TRANSPORT_VIC_KEY, skipped'); process.exit(0); }
const file = new URL('../data/punctuality-vic.json', import.meta.url);
const store = await readFile(file, 'utf8').then(JSON.parse, () => ({}));
const tp = await readFile(new URL('../data/transport-vic.json', import.meta.url), 'utf8').then(JSON.parse, () => ({}));
const names = tp.rid || {};

const FEED = 'https://api.opendata.transport.vic.gov.au/opendata/public-transport/gtfs/realtime/v1';
const counts = {};
for (const [path, kind] of [['metro/trip-updates', 'train'], ['tram/trip-updates', 'tram']]) {
  const res = await fetch(`${FEED}/${path}`, { headers: { KeyID: key }, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  const msg = GtfsRt.transit_realtime.FeedMessage.decode(new Uint8Array(await res.arrayBuffer()));
  Object.assign(counts, sample(msg.entity, kind, (rid) => routeKey(rid, names)));
}
const now = melbNow(Date.now());
addSample(store, { day: now.day, peak: isPeak(now.dow, now.hour) }, counts);
store.updated = new Date().toISOString();
store.samples = (store.samples || 0) + 1;
store.lines = summary(store.days);
await writeFile(file, JSON.stringify(store));
console.log(`punctuality: ${Object.keys(counts).length} lines this sample, ${store.samples} samples kept`);
