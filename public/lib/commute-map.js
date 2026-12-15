// Commute map (/commute/): suburbs by public transport time to one place, arriving by 9 am on a weekday.
// Pure; public/commute.js draws the page from /commute-vic.json (scripts/commute-to.mjs).

/** Time limits a reader can pick, in minutes, and the colour each band is drawn in (shortest first). */
export const LIMITS = [30, 45, 60, 90];
export const COLOURS = ['#1a7f5a', '#7cb342', '#e2b32f', '#e0783a'];
export const FAR = '#c4cad3';

/** Minutes -> band index into LIMITS (0 = up to 30 min), or -1 when longer than the last or unknown. */
export function band(min) {
  if (min == null) return -1;
  const i = LIMITS.findIndex((l) => min <= l);
  return i;
}

/**
 * Suburbs reachable within `limit` minutes of destination column `col`, shortest first.
 * data: commute-vic.json; names: Map id -> [name, postcode].
 * -> [{ id, name, postcode, min, leave, kind, route, legs }]
 */
export function within(data, col, limit, names) {
  const out = [];
  for (const [id, v] of Object.entries(data?.suburbs || {})) {
    const x = v[col];
    if (!x || x[0] > limit) continue;
    const [name, postcode] = names.get(id) || [id, ''];
    out.push({ id, name, postcode, min: x[0], leave: x[1], kind: x[2], route: x[3], legs: x[4] });
  }
  return out.sort((a, b) => a.min - b.min || a.name.localeCompare(b.name));
}

/** Destination id from the address (?to=monash), or the saved choice, or null. */
export function destFrom(search, saved, ids) {
  const q = new URLSearchParams(search).get('to');
  if (q && ids.includes(q)) return q;
  return saved && ids.includes(saved) ? saved : null;
}

/** Ray-casting test: is [lat, lng] inside a GeoJSON Polygon or MultiPolygon geometry (holes respected)? */
export function inside(geom, at) {
  const [y, x] = at, ring = (r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const poly = (p) => ring(p[0]) && !p.slice(1).some(ring);
  return geom?.type === 'Polygon' ? poly(geom.coordinates) : geom?.type === 'MultiPolygon' ? geom.coordinates.some(poly) : false;
}

/** The outline feature a point falls in, or null. */
export const suburbAt = (features, at) => features.find((f) => inside(f.geometry, at)) || null;
