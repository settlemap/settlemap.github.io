// Places to cool down on a hot day near a home: public libraries, swimming pools (sports centres with swimming)
// and water parks, from OpenStreetMap (ODbL) via osmium. Writes cool-vic.json { updated, places: [[kind, name, lat, lng]] }.
// Needs osmium and data/victoria.osm.pbf (Geofabrik). Monthly at most, laptop only.
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeBoth } from './lib/derived.mjs';
import { coolKind, centroid } from './lib/cool.mjs';

const pbf = new URL('../data/victoria.osm.pbf', import.meta.url).pathname;
const dir = await mkdtemp(join(tmpdir(), 'cool-'));
try {
  execFileSync('osmium', ['tags-filter', pbf, 'nwr/amenity=library', 'nwr/leisure=sports_centre', 'nwr/leisure=water_park', '-o', join(dir, 'c.pbf'), '--overwrite']);
  execFileSync('osmium', ['export', join(dir, 'c.pbf'), '-f', 'geojsonseq', '-o', join(dir, 'c.json'), '--overwrite', '--geometry-types=point,polygon']);
  const places = [];
  for (const l of (await readFile(join(dir, 'c.json'), 'utf8')).split('\n')) {
    if (!l.trim()) continue;
    const f = JSON.parse(l.replace(/^\x1e/, '')), k = coolKind(f.properties), at = centroid(f.geometry);
    if (k && f.properties.name && at) places.push([k, f.properties.name, +at[0].toFixed(5), +at[1].toFixed(5)]);
  }
  if (places.length < 200) throw new Error(`only ${places.length} places`);
  await writeBoth('cool-vic.json', JSON.stringify({ updated: new Date().toISOString(), places }));
  console.log(`cool places: ${places.length}`);
} finally { await rm(dir, { recursive: true, force: true }); }
