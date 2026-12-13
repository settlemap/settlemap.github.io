// Shares of a suburb's area, measured by sampling a grid of points inside its outline:
// how much is public open space (VEAC inventory) and how much lies near a freeway, main road or railway (Vicmap Transport).

const M_LAT = 111320; // metres per degree of latitude
const mLng = (lat) => M_LAT * Math.cos((lat * Math.PI) / 180);

/** Ray casting over one ring of [lng, lat]. */
function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Point [lng, lat] in a GeoJSON Polygon or MultiPolygon (holes respected). */
export function inPolygon(p, g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  return polys.some(([outer, ...holes]) => inRing(p, outer) && !holes.some((h) => inRing(p, h)));
}

const rings = (g) => (g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []);
export function bbox(g) {
  const pts = g.type === 'LineString' ? g.coordinates : g.type === 'MultiLineString' ? g.coordinates.flat() : rings(g).flat();
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of pts) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
  return [a, b, c, d];
}

/** Grid points [lng, lat] inside the outline, about `step` metres apart, at most `max` of them. */
export function samplePoints(outline, { step = 100, max = 20000 } = {}) {
  const [a, b, c, d] = bbox(outline), lat = (b + d) / 2;
  const area = ((c - a) * mLng(lat)) * ((d - b) * M_LAT);
  const s = Math.max(step, Math.sqrt(area / max));
  const dx = s / mLng(lat), dy = s / M_LAT, out = [];
  for (let y = b + dy / 2; y < d; y += dy) for (let x = a + dx / 2; x < c; x += dx) if (inPolygon([x, y], outline)) out.push([x, y]);
  return out;
}

/** Bucket features by 0.02° cells of their bounding box, for quick lookups near a point. */
export function gridIndex(features, cell = 0.02) {
  const idx = new Map();
  for (const f of features) {
    const [a, b, c, d] = f.box ||= bbox(f.geometry);
    for (let i = Math.floor(a / cell); i <= Math.floor(c / cell); i++) for (let j = Math.floor(b / cell); j <= Math.floor(d / cell); j++) {
      const k = `${i},${j}`; if (!idx.has(k)) idx.set(k, []); idx.get(k).push(f);
    }
  }
  return { near([x, y], r = 0) { // features whose cell is within r degrees
    const out = new Set();
    for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (let j = Math.floor((y - r) / cell); j <= Math.floor((y + r) / cell); j++) for (const f of idx.get(`${i},${j}`) || []) out.add(f);
    return out;
  } };
}

/** Metres from point p to segment a-b, all [lng, lat], on a local flat projection. */
function segDist(p, a, b) {
  const kx = mLng(p[1]);
  const ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * M_LAT, bx = (b[0] - p[0]) * kx, by = (b[1] - p[1]) * M_LAT;
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}
/** Metres from p to a LineString / MultiLineString. */
export function lineDist(p, g) {
  const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
  let best = Infinity;
  for (const l of lines) for (let i = 1; i < l.length; i++) best = Math.min(best, segDist(p, l[i - 1], l[i]));
  return best;
}

/** Share (0-1, 3 decimals) of points within `m` metres of any line in the index. */
export function shareNear(points, index, m) {
  if (!points.length) return null;
  const r = (m / M_LAT) * 1.5;
  let hit = 0;
  for (const p of points) for (const f of index.near(p, r)) if (lineDist(p, f.geometry) <= m) { hit++; break; }
  return +(hit / points.length).toFixed(3);
}

/** Share of points inside any polygon in the index. */
export function shareInside(points, index) {
  if (!points.length) return null;
  let hit = 0;
  for (const p of points) for (const f of index.near(p)) {
    const [a, b, c, d] = f.box;
    if (p[0] >= a && p[0] <= c && p[1] >= b && p[1] <= d && inPolygon(p, f.geometry)) { hit++; break; }
  }
  return +(hit / points.length).toFixed(3);
}

/** Nearest line to point p within `maxM` metres: {name, km} or null. */
export function nearestLine(p, index, maxM = 5000) {
  let best = null;
  for (const f of index.near(p, (maxM / M_LAT) * 1.5)) {
    const d = lineDist(p, f.geometry);
    if (d <= maxM && (!best || d < best.d)) best = { d, name: f.name };
  }
  return best && { name: best.name, km: Math.round(best.d / 100) / 10 };
}
