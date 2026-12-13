// Places to eat and things to do near a suburb's centre, from OpenStreetMap (© OpenStreetMap contributors, ODbL).
import { km } from '../../public/lib/labels.js';

const EAT = new Set(['restaurant', 'cafe', 'fast_food', 'pub', 'bar', 'food_court', 'ice_cream']);
const FUN = new Set(['cinema', 'theatre', 'arts_centre', 'nightclub', 'museum', 'gallery', 'zoo', 'theme_park', 'aquarium',
  'bowling_alley', 'sports_centre', 'swimming_pool', 'ice_rink', 'water_park', 'escape_game', 'miniature_golf', 'amusement_arcade']);

/** A point for any geometry: the point itself, else the mean of the outer ring. */
function point(g) {
  if (g.type === 'Point') return g.coordinates;
  const ring = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0][0] : g.type === 'LineString' ? g.coordinates : null;
  if (!ring?.length) return null;
  return [ring.reduce((a, c) => a + c[0], 0) / ring.length, ring.reduce((a, c) => a + c[1], 0) / ring.length];
}

/** GeoJSON features -> [[name, group, kind, cuisine, lat, lng]]: named, public places only. */
export function parsePlaces(features) {
  const out = [], seen = new Set();
  for (const f of features) {
    const p = f.properties || {}, name = p.name?.trim();
    const kind = p.amenity || p.tourism || p.leisure;
    const group = EAT.has(kind) ? 'eat' : FUN.has(kind) ? 'fun' : null;
    if (!name || !group || /^(private|no)$/.test(p.access || '') || p.disused || p['disused:amenity']) continue;
    const c = f.geometry && point(f.geometry);
    if (!c) continue;
    const [lng, lat] = c, k = `${name}|${kind}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(k)) continue; // a place mapped as both a node and a building
    seen.add(k);
    out.push([name, group, kind, p.cuisine ? p.cuisine.split(';')[0].trim().replace(/_/g, ' ') : '', +lat.toFixed(5), +lng.toFixed(5)]);
  }
  return out;
}

/** Up to `max` of each group within `radius` km, nearest first. */
export function foodAnswer(at, places, { radius = 1.5, max = 12 } = {}) {
  const near = places.map((s) => ({ s, d: km(at, [s[4], s[5]]) })).filter((x) => x.d <= radius).sort((a, b) => a.d - b.d);
  const list = (g) => near.filter((x) => x.s[1] === g);
  const one = ({ s, d }) => ({ name: s[0], kind: s[2], ...(s[3] ? { cuisine: s[3] } : {}), km: Math.round(d * 10) / 10, at: [s[4], s[5]] });
  const eat = list('eat'), fun = list('fun');
  return { eat: eat.slice(0, max).map(one), fun: fun.slice(0, max).map(one), counts: { eat: eat.length, fun: fun.length }, radiusKm: radius, source: 'osm' };
}
