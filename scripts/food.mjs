// Places to eat and things to do, from Geofabrik's daily OpenStreetMap extract for Victoria (ODbL).
// Needs osmium (brew install osmium-tool). Set OSM_PBF to use a file already on disk. Writes data/food-vic.json.
import { writeFile, mkdtemp, rm, readFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { writeBoth } from './lib/derived.mjs';
import { join } from 'node:path';
import { parsePlaces } from './lib/food.mjs';

const dir = await mkdtemp(join(tmpdir(), 'osm-'));
try {
  let pbf = process.env.OSM_PBF;
  if (!pbf) {
    const res = await fetch('https://download.geofabrik.de/australia-oceania/australia/victoria-latest.osm.pbf', { headers: { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' }, signal: AbortSignal.timeout(900e3) });
    if (!res.ok) throw new Error(`osm ${res.status}`);
    pbf = join(dir, 'vic.osm.pbf');
    await pipeline(Readable.fromWeb(res.body), createWriteStream(pbf));
  }
  const cut = join(dir, 'cut.osm.pbf'), geo = join(dir, 'cut.geojsonseq');
  execFileSync('osmium', ['tags-filter', '-O', '-o', cut, pbf,
    'nwr/amenity=restaurant,cafe,fast_food,pub,bar,food_court,ice_cream,cinema,theatre,arts_centre,nightclub',
    'nwr/tourism=museum,gallery,zoo,theme_park,aquarium',
    'nwr/leisure=bowling_alley,sports_centre,swimming_pool,ice_rink,water_park,escape_game,miniature_golf,amusement_arcade']);
  execFileSync('osmium', ['export', '-O', '-f', 'geojsonseq', '-x', 'print_record_separator=false', '-o', geo, cut]);
  const places = parsePlaces((await readFile(geo, 'utf8')).trim().split('\n').map((l) => JSON.parse(l)));
  if (places.length < 10000) throw new Error(`too few places: ${places.length}`);
  await writeBoth('food-vic.json', JSON.stringify({ updated: new Date().toISOString(), places }));
  console.log(`food: ${places.length} places`);
} finally { await rm(dir, { recursive: true, force: true }); }
