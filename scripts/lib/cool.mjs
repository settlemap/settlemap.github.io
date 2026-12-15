// Pure helpers for cool-places.mjs.

/** OSM tags -> 'library' | 'pool' | null. Private or members-only places are left out. */
export function coolKind(p) {
  if (/^(private|no|members|customers)$/.test(p.access || '')) return null;
  // Street book boxes (little free libraries) and swim schools are not places to sit out the heat.
  const name = p.name || '';
  if (/(little|free|mini|street|community) (free |mini )?library|book (box|exchange|nook|fridge|swap|shelf|library)|pantry/i.test(name) || p.library === 'little_free_library' || p.amenity === 'public_bookcase') return null;
  if (/swim(ming)? school|elite swimming|learn to swim|swim academy/i.test(name)) return null;
  if (p.amenity === 'library') return 'library';
  if (p.leisure === 'water_park' || (p.leisure === 'sports_centre' && /swimming/.test(p.sport || ''))) return 'pool';
  return null;
}

/** GeoJSON Point or Polygon -> [lat, lng] (a polygon's outer-ring average), or null. */
export function centroid(g) {
  if (g?.type === 'Point') return [g.coordinates[1], g.coordinates[0]];
  const r = g?.type === 'Polygon' ? g.coordinates[0] : g?.type === 'MultiPolygon' ? g.coordinates[0][0] : null;
  if (!r?.length) return null;
  const pts = r.slice(0, -1).length ? r.slice(0, -1) : r;
  return [pts.reduce((a, p) => a + p[1], 0) / pts.length, pts.reduce((a, p) => a + p[0], 0) / pts.length];
}
