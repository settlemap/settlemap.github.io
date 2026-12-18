// Openly licensed photos for the VIC suburb pages, from Wikimedia Commons (geosearch around each suburb's centre).
// Writes data/photos-vic.json { "vic/<slug>": { at, photos } }; scripts/suburbs.mjs copies each entry into the record.
// One request a suburb (two when the first finds nothing), a month's reuse, and a cap per run, per Wikimedia API etiquette.
import { readFile, writeFile } from 'node:fs/promises';
import { pickPhotos } from './lib/photos.mjs';

const D = (f) => new URL(`../data/${f}`, import.meta.url);
const UA = { 'User-Agent': 'SettleMapAustralia/1.0 (https://settlemap.github.io; suburb photos with credit)' };
const MONTH = 30 * 864e5;
const API = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=geosearch&ggslimit=100&ggsnamespace=6&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1600&iiextmetadatafilter=LicenseShortName|Artist|LicenseUrl';

async function near([lat, lon], r) {
  const res = await fetch(`${API}&ggscoord=${lat}|${lon}&ggsradius=${r}`, { headers: UA, signal: AbortSignal.timeout(30e3) });
  if (!res.ok) throw new Error(`commons ${res.status}`);
  const d = await res.json();
  // An API error (e.g. "search too busy") is a failure to retry later, not "no photos here".
  if (d.error) throw new Error(`commons ${d.error.code}`);
  return d.query?.pages || [];
}

const idx = JSON.parse(await readFile(D('suburbs/vic/index.json'), 'utf8')).suburbs;
const cache = JSON.parse(await readFile(D('photos-vic.json'), 'utf8').catch(() => '{}'));
// The cache restarted empty when the site moved domains. content/photos-seed-vic.json (a laptop copy)
// fills suburbs the cache doesn't have yet, so pages get their photos back without a full re-query.
const seed = JSON.parse(await readFile(new URL('../content/photos-seed-vic.json', import.meta.url), 'utf8').catch(() => '{}'));
for (const [id, v] of Object.entries(seed)) if (!cache[id] || cache[id].at < v.at) cache[id] = v;
const only = process.argv[2];
const todo = idx.filter(([id, name]) => (!only || name.toLowerCase() === only.toLowerCase()) && (only || !cache[id] || Date.now() - cache[id].at > MONTH))
  .slice(0, +(process.env.PHOTO_BATCH || 600));
let n = 0, found = 0, failed = 0;
// Stop well inside the deploy: 2,617 suburbs on a monthly re-check need ~90 a day, and the rest wait for the
// next run. Hitting update.mjs's 15-minute kill instead lost up to 99 unsaved results and doubled deploy time.
const deadline = Date.now() + +(process.env.PHOTO_SECONDS || 240) * 1000;
for (const [id] of todo) {
  if (Date.now() > deadline) break;
  try {
    const rec = JSON.parse(await readFile(D(`suburbs/${id}.json`), 'utf8'));
    // 1 km first; widen to 3 km when that gives fewer than a hero and three gallery photos.
    const close = await near(rec.centre, 1000);
    let photos = pickPhotos(close);
    if (!photos || photos.gallery.length < 3) photos = pickPhotos([...close, ...(await near(rec.centre, 3000))].filter((p, i, a) => a.findIndex((q) => q.title === p.title) === i)) || photos;
    cache[id] = { at: Date.now(), photos };
    if (photos) found++;
  } catch { failed++; await new Promise((ok) => setTimeout(ok, 5000)); } // back off when Commons is busy
  if (++n % 100 === 0) await writeFile(D('photos-vic.json'), JSON.stringify(cache));
  await new Promise((ok) => setTimeout(ok, 300)); // one request at a time, gently
}
await writeFile(D('photos-vic.json'), JSON.stringify(cache));
console.log(`photos: ${n} checked, ${found} with photos, ${failed} failed${n < todo.length ? `, ${todo.length - n} left for next run` : ''}`);
