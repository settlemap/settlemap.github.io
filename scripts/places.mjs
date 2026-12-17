// Police stations across Australia from OpenStreetMap (Overpass API, ODbL licence).
// Writes data/places.json { updated, licence, police: [{ name, at: [lat, lon], phone? }] }.
// Runs weekly; stations rarely change.
import { writeFile } from 'node:fs/promises';

const query = `[out:json][timeout:180];
area["ISO3166-1"="AU"][admin_level=2]->.au;
nwr["amenity"="police"](area.au);
out center tags;`;

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'SafeMapAustralia/1.0 (+https://settlemap.github.io; weekly police-station list)' },
  body: 'data=' + encodeURIComponent(query),
});
if (!res.ok) throw new Error(`Overpass ${res.status}`);
const { elements } = await res.json();
const police = [];
for (const e of elements) {
  const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, tg = e.tags || {};
  const name = tg.name || tg['official_name'];
  if (!name || lat == null) continue;
  // Skip things tagged police that are not stations people can walk into.
  if (/headquarters|training|academy|depot|garage|impound/i.test(name)) continue;
  police.push({ name, at: [+lat.toFixed(5), +lon.toFixed(5)], ...(tg.phone || tg['contact:phone'] ? { phone: tg.phone || tg['contact:phone'] } : {}) });
}
if (!police.length) { console.error('places: Overpass returned nothing; previous file kept'); process.exit(1); }
await writeFile(new URL('../data/places.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), licence: '© OpenStreetMap contributors, ODbL', police }));
console.log(`police stations: ${police.length}`);
