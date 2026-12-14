// Openly licensed photos for travel spots (events, landmarks, attractions, restaurants), from Wikimedia Commons
// geosearch around each pinned item. Only photos whose title names the item are used: near a restaurant, a random
// street shot would mislead. Writes content/travel/spot-photos.json { id: { title, thumb, author, licence, licenceUrl, page } }.
// Runs by hand (node scripts/spot-photos.mjs [id]); one request per item, gently, per Wikimedia API etiquette.
import { readFile, writeFile } from 'node:fs/promises';
import { pickPhotos } from './lib/photos.mjs';
import { km } from '../public/lib/labels.js';

const C = (f) => new URL(`../content/travel/${f}`, import.meta.url);
const UA = { 'User-Agent': 'SettleMapAustralia/1.0 (https://safemapaustralia.github.io; travel photos with credit)' };
const API = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=geosearch&ggslimit=100&ggsnamespace=6&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1600&iiextmetadatafilter=LicenseShortName|Artist|LicenseUrl';
const SEARCH = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=search&gsrnamespace=6&gsrlimit=50&prop=imageinfo|coordinates&iiprop=url|size|extmetadata&iiurlwidth=1600&iiextmetadatafilter=LicenseShortName|Artist|LicenseUrl';
const STOP = new Set(['the', 'and', 'of', 'at', 'hotel', 'estate', 'wines', 'bar', 'restaurant', 'melbourne', 'victoria', 'grill', 'factory', 'kitchen', 'island', 'house']);
// The words that must appear in a photo's title: the item's own distinctive name words.
export const keyWords = (name) => name.toLowerCase().replace(/[^a-z0-9\s']/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));

const hl = JSON.parse(await readFile(C('highlights.json'), 'utf8'));
const out = JSON.parse(await readFile(C('spot-photos.json'), 'utf8').catch(() => '{}'));
const only = process.argv[2];
let found = 0;
for (const [id, h] of Object.entries(hl)) {
  if (!h.at || ['caution', 'highlight', 'event'].includes(h.kind) /* event photos are mostly people */ || (only && id !== only) || (!only && out[id]) || h.noPhoto) continue; // noPhoto: the only matches were a shopfront or a close-up, not the place
  // Other names a photo may use for the same place (Skydeck photos are titled "Eureka Tower"): h.aka.
  const names = [h.name.en.split(',')[0], ...(h.aka || [])].map(keyWords).filter((w) => w.length);
  if (!names.length) continue;
  try {
    const res = await fetch(`${API}&ggscoord=${h.at[0]}|${h.at[1]}&ggsradius=${['restaurant', 'cafe'].includes(h.kind) ? 150 : 600}`, { headers: UA, signal: AbortSignal.timeout(30e3) });
    const d = await res.json();
    if (d.error) throw new Error(d.error.code);
    // The photo must show the item itself: views taken from it and vehicles passing it don't count.
    const fits = (p) => names.some((ws) => ws.every((w) => p.title.toLowerCase().includes(w))) && !/\bfrom\b|\btrams?\b|\btrains?\b|xtrapolis|comeng|siemens/i.test(p.title);
    let pick = pickPhotos((d.query?.pages || []).filter(fits), 1);
    // In a busy city centre the nearest 100 files can all be other things. Then search Commons by name, and keep
    // only files whose own coordinates sit next to the item, so a same-named place elsewhere never slips in.
    for (const n of pick ? [] : [h.name.en.split(',')[0], ...(h.aka || [])]) {
      await new Promise((ok) => setTimeout(ok, 400));
      const s2 = await (await fetch(`${SEARCH}&gsrsearch=${encodeURIComponent(`intitle:"${n}" filetype:bitmap`)}`, { headers: UA, signal: AbortSignal.timeout(30e3) })).json();
      const near = (s2.query?.pages || []).filter((p) => p.coordinates?.[0] && km(h.at, [p.coordinates[0].lat, p.coordinates[0].lon]) <= (['restaurant', 'cafe'].includes(h.kind) ? 0.3 : /national park/i.test(h.name.en) ? 15 : 1.5));
      if ((pick = pickPhotos(near.filter(fits), 1))) break;
    }
    out[id] = pick ? pick.hero : null;
    if (pick) found++;
  } catch (e) { console.error(id, e.message); }
  await new Promise((ok) => setTimeout(ok, 400));
}
await writeFile(C('spot-photos.json'), JSON.stringify(out, null, 1));
console.log(`spot photos: ${found} found, ${Object.values(out).filter(Boolean).length} in total`);
