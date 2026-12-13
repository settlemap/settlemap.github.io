// Openly licensed photos for the VIC suburb pages, from Wikimedia Commons (geosearch around each suburb's centre).
// Writes data/photos-vic.json { "vic/<slug>": { at, photos } }; scripts/suburbs.mjs copies each entry into the record.
// One request a suburb (two when the first finds nothing), a month's reuse, and a cap per run, per Wikimedia API etiquette.
import { readFile, writeFile } from 'node:fs/promises';
import { pickPhotos } from './lib/photos.mjs';

const D = (f) => new URL(`../data/${f}`, import.meta.url);
const UA = { 'User-Agent': 'SettleMapAustralia/1.0 (https://safemapaustralia.github.io; suburb photos with credit)' };
const MONTH = 30 * 864e5;
const API = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=geosearch&ggslimit=50&ggsnamespace=6&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1600&iiextmetadatafilter=LicenseShortName|Artist|LicenseUrl';

async function near([lat, lon], r) {
  const res = await fetch(`${API}&ggscoord=${lat}|${lon}&ggsradius=${r}`, { headers: UA, signal: AbortSignal.timeout(30e3) });
  if (!res.ok) throw new Error(`commons ${res.status}`);
  return (await res.json()).query?.pages || [];
}

const idx = JSON.parse(await readFile(D('suburbs/vic/index.json'), 'utf8')).suburbs;
const cache = JSON.parse(await readFile(D('photos-vic.json'), 'utf8').catch(() => '{}'));
const only = process.argv[2];
const todo = idx.filter(([id, name]) => (!only || name.toLowerCase() === only.toLowerCase()) && (only || !cache[id] || Date.now() - cache[id].at > MONTH))
  .slice(0, +(process.env.PHOTO_BATCH || 600));
let n = 0, found = 0, failed = 0;
for (const [id] of todo) {
  try {
    const rec = JSON.parse(await readFile(D(`suburbs/${id}.json`), 'utf8'));
    const photos = pickPhotos(await near(rec.centre, 1000)) || pickPhotos(await near(rec.centre, 2000));
    cache[id] = { at: Date.now(), photos };
    if (photos) found++;
  } catch { failed++; }
  if (++n % 100 === 0) await writeFile(D('photos-vic.json'), JSON.stringify(cache));
  await new Promise((ok) => setTimeout(ok, 300)); // one request at a time, gently
}
await writeFile(D('photos-vic.json'), JSON.stringify(cache));
console.log(`photos: ${n} checked, ${found} with photos, ${failed} failed`);
