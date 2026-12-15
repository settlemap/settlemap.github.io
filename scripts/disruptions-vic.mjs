// Train and tram disruptions on now or starting in the next 2 days, from Transport Victoria's service alerts
// (CC BY 4.0), with the stretch of line each covers. 2 requests a run. Writes data/disruptions-vic.json.
import { readFile, writeFile } from 'node:fs/promises';
import GtfsRt from 'gtfs-realtime-bindings';
import { disruptions } from './lib/disruption.mjs';
import { record, lineHours } from './lib/dz-history.mjs';

const KEY = (process.env.TRANSPORT_VIC_KEY || '').split(',')[0].trim();
if (!KEY) throw new Error('TRANSPORT_VIC_KEY is not set');
const json = (f) => readFile(new URL(`../data/${f}`, import.meta.url), 'utf8').then(JSON.parse, () => ({}));
const [tp, ln] = await Promise.all([json('transport-vic.json'), json('lines-vic.json')]);
const entities = [];
for (const m of ['metro', 'tram']) {
  const res = await fetch(`https://api.opendata.transport.vic.gov.au/opendata/public-transport/gtfs/realtime/v1/${m}/service-alerts`, { headers: { KeyID: KEY }, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`${m} alerts ${res.status}`);
  entities.push(...GtfsRt.transit_realtime.FeedMessage.decode(Buffer.from(await res.arrayBuffer())).entity.map((e) => ({ ...e, id: `${m}-${e.id}` })));
}
const items = disruptions(entities, Date.now() / 1000, { rid: tp.rid || {}, lines: ln.lines || {} });
// The live site's history file is downloaded first (update.mjs), so the record carries on run to run.
const hist = record(await json('dz-history-vic.json'), items);
await writeFile(new URL('../data/dz-history-vic.json', import.meta.url), JSON.stringify(hist));
await writeFile(new URL('../data/disruptions-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), items, hours: { d30: lineHours(hist), d7: lineHours(hist, { days: 7 }) } }));
console.log(`disruptions-vic: ${items.length} (${items.filter((x) => Object.keys(x.spans).length).length} with a stretch)`);
