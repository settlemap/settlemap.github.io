// Public transport "arrive by" times to one destination, for every stop at once: a reverse connection scan
// over one weekday morning's timetable, with short walks between nearby stops. Pure; scripts/commute-to.mjs
// feeds it the PTV timetable.

/**
 * conns: connections sorted by departure, latest first: [dep, arr, from, to, trip] (seconds, stop and trip ids
 * as small integers). targets: Map stop -> seconds to walk from that stop to the destination.
 * foot: Map stop -> [[otherStop, walkSeconds]] (both ways listed). arriveBy: seconds.
 * -> { latest: Map stop -> latest time to be at the stop, first: Map stop -> trip boarded there,
 *      legs: Map stop -> vehicles used }
 */
export function reverseScan(conns, targets, foot, arriveBy, { change = 60 } = {}) {
  const latest = new Map(), first = new Map(), legs = new Map(), tripLegs = new Map();
  const set = (s, t, trip, n) => {
    if (t <= (latest.get(s) ?? -Infinity)) return false;
    latest.set(s, t); first.set(s, trip); legs.set(s, n); return true;
  };
  const walkOut = (s, t, trip, n) => { for (const [o, w] of foot.get(s) || []) set(o, t - w, trip, n); };
  for (const [s, w] of targets) { latest.set(s, arriveBy - w); legs.set(s, 0); first.set(s, null); }
  for (const [dep, arr, from, to, trip] of conns) {
    let n = tripLegs.get(trip);
    if (n === undefined) {
      // Getting off here works if the destination is reachable from `to` in time (with a change buffer,
      // unless `to` is next to the destination).
      const at = latest.get(to);
      if (at === undefined) continue;
      const buf = targets.has(to) && legs.get(to) === 0 ? 0 : change;
      if (arr + buf > at) continue;
      n = (legs.get(to) || 0) + 1;
      tripLegs.set(trip, n);
    }
    if (set(from, dep, trip, n)) walkOut(from, dep, trip, n);
  }
  return { latest, first, legs };
}

/** Straight-line km between [lat, lng] points. */
export function kmBetween(a, b) {
  const R = 6371, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Walking seconds for a straight-line distance: 4.8 km/h, streets 1.3x longer than the straight line. */
export const walkSecs = (km) => Math.round((km * 1.3) / 4.8 * 3600);

/** Pairs of stops within `maxKm` of each other, by a grid: [[i, j, walkSeconds]]. pts: [[lat, lng]]. */
export function nearPairs(pts, maxKm = 0.3) {
  const cell = maxKm / 111, grid = new Map(), key = (a, b) => `${a},${b}`, out = [];
  pts.forEach((p, i) => { const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell)); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  pts.forEach((p, i) => {
    const gy = Math.floor(p[0] / cell), gx = Math.floor(p[1] / cell);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 2; dx++) for (const j of grid.get(key(gy + dy, gx + dx)) || []) {
      if (j <= i) continue;
      const d = kmBetween(p, pts[j]); if (d <= maxKm) out.push([i, j, walkSecs(d)]);
    }
  });
  return out;
}

/**
 * Best trip from a place: over the stops within walking distance, the latest time to leave home.
 * near: [[stop, walkSeconds]]. -> { leave, stop, trip, legs } or null.
 */
export function bestFrom(near, scan) {
  let best = null;
  for (const [s, w] of near) {
    const t = scan.latest.get(s); if (t === undefined) continue;
    const leave = t - w;
    if (!best || leave > best.leave) best = { leave, stop: s, trip: scan.first.get(s), legs: scan.legs.get(s) || 0 };
  }
  return best;
}
