// Council news headlines from the councils' own RSS feeds: title, date and link only, each linking back to the
// council's page (no story text is copied). City of Greater Bendigo for now. 1 request per council.
// The feed keeps only its latest items, so data/news-council.json keeps every headline seen (newest 300 per
// council) as our own record.
import { readFile, writeFile } from 'node:fs/promises';
import { rssHeadlines } from './lib/council-extra.mjs';

const FEEDS = { 'greater-bendigo': { feed: 'https://www.bendigo.vic.gov.au/about-us/news-and-media/feed', origin: 'https://www.bendigo.vic.gov.au/', page: 'https://www.bendigo.vic.gov.au/about-us/news-and-media' } };
const file = new URL('../data/news-council.json', import.meta.url);
const prev = await readFile(file, 'utf8').then(JSON.parse).catch(() => ({ councils: {} }));
const councils = prev.councils || {};
let ok = 0;
for (const [slug, f] of Object.entries(FEEDS)) {
  try {
    const res = await fetch(f.feed, { headers: { 'User-Agent': 'SafeMapAustralia/1.0' }, signal: AbortSignal.timeout(30e3) });
    if (!res.ok) throw new Error(String(res.status));
    const fresh = rssHeadlines(await res.text(), f.origin, 50);
    const seen = new Map((councils[slug]?.items || []).map((x) => [x.link, x]));
    for (const x of fresh) seen.set(x.link, { ...seen.get(x.link), ...x });
    const items = [...seen.values()].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 300);
    councils[slug] = { page: f.page, items };
    ok++; console.log(`news-council ${slug}: ${fresh.length} in feed, ${items.length} kept`);
  } catch (e) { console.error(`news-council ${slug}: ${e.message}`); }
}
if (!ok && !Object.keys(councils).length) process.exit(1);
await writeFile(file, JSON.stringify({ since: prev.since || new Date().toISOString(), updated: new Date().toISOString(), councils }));
