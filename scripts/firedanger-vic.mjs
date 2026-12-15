// Victoria's Total Fire Bans and Fire Danger Ratings for today and the next days, per fire district, from CFA's
// forecast feed (CC BY 4.0). One request a run. Writes data/firedanger-vic.json { updated, days }.
import { writeFile } from 'node:fs/promises';
import { parseCfa } from './lib/cfa.mjs';
import { atLeast } from './lib/guard.mjs';

const res = await fetch('https://www.cfa.vic.gov.au/cfa/rssfeed/tfbfdrforecast_rss.xml', { headers: { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' }, signal: AbortSignal.timeout(60e3) });
if (!res.ok) throw new Error(`cfa ${res.status}`);
const days = parseCfa(await res.text());
atLeast('CFA forecast days', days.length, 3);
await writeFile(new URL('../data/firedanger-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), days }));
console.log(`firedanger-vic: ${days.length} days`);
