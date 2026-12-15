// Drawing helpers for /disruptions/: the piece of track between two stations, and the short station diagram.

const d2 = (p, s) => (p[0] - s[3]) ** 2 + (p[1] - s[2]) ** 2;
const near = (path, s) => path.reduce((b, p, i) => (d2(p, s) < d2(path[b], s) ? i : b), 0);

/** The track between stations[a] and stations[b] ([code, name, lat, lng]), as [lng, lat] points, ends on the stations. */
export function segment(path, stations, a, b) {
  const A = stations[a], B = stations[b];
  if (!A || !B) return [];
  if (a === b || !path?.length) return [[A[3], A[2]], [B[3], B[2]]];
  let i = near(path, A), j = near(path, B);
  const mid = i <= j ? path.slice(i, j + 1) : path.slice(j, i + 1).reverse();
  return [[A[3], A[2]], ...mid, [B[3], B[2]]];
}

/**
 * The line as a short list for the diagram: each station in the stretch, one either side (where you change to the
 * bus, or where trains still run), the line's ends, and gaps in between.
 * -> [{ i, name, hit, end } | { gap: n }]
 */
export function diagram(stations, a, b, most = 9) {
  const keep = new Set([0, stations.length - 1, Math.max(0, a - 1), Math.min(stations.length - 1, b + 1)]);
  // A long stretch shows its first and last few stations; the count of the rest stands in a gap.
  const long = b - a + 1 > most;
  for (let i = a; i <= b; i++) if (!long || i < a + 3 || i > b - 3) keep.add(i);
  const out = [];
  let last = -1;
  for (const i of [...keep].sort((x, y) => x - y)) {
    if (i - last > 1) out.push({ gap: i - last - 1, hit: last >= a && i <= b });
    out.push({ i, name: stations[i][1], hit: i >= a && i <= b, end: i === 0 || i === stations.length - 1 });
    last = i;
  }
  return out;
}
