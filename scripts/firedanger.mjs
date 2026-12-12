// NSW fire danger ratings and Total Fire Bans for today and tomorrow, by fire weather district.
// NSW RFS feed fdrToban.xml, CC BY (data.nsw.gov.au/data/dataset/fire-danger-ratings-and-total-fire-ban-feed).
// Writes data/firedanger.json, read by the Today tab. Ratings are issued daily; update.mjs runs this every 2 hours.
import { writeFile, readFile } from 'node:fs/promises';
import { parseFireDanger } from './lib/firedanger.mjs';

const URL_FEED = 'https://www.rfs.nsw.gov.au/feeds/fdrToban.xml';
const out = new URL('../data/firedanger.json', import.meta.url);
try {
  const res = await fetch(URL_FEED, { headers: { 'User-Agent': 'SafeMapAustralia/1.0 (+https://safemapaustralia.github.io)' }, signal: AbortSignal.timeout(60e3) });
  if (!res.ok) throw new Error(`RFS ${res.status}`);
  const districts = parseFireDanger(await res.text());
  if (!districts.length) throw new Error('RFS feed had no districts');
  await writeFile(out, JSON.stringify({ updated: new Date().toISOString(), source: 'NSW Rural Fire Service, CC BY', link: 'https://www.rfs.nsw.gov.au/fire-information/fdr-and-tobans', status: { NSW: { ok: true } }, districts }));
  console.log(`firedanger: ${districts.length} districts, ${districts.filter((d) => d.banToday).length} bans today`);
} catch (e) {
  console.error(`firedanger: ${e.message}`);
  const prev = await readFile(out, 'utf8').catch(() => null);
  if (!prev) process.exit(1); // keep the previous file; its date shows how old it is
}
