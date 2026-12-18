// The routes a home can walk to: every distinct route at the stops within r km of the home itself (not the
// suburb centre), nearest stop first, at most n. With no stop that close, the routes at the single nearest stop.
// `all` rows are the suburb file's [name, lat, lon, kmFromCentre, ["555|Epping - Northland", ...]].
const R = 6371, rad = (d) => (d * Math.PI) / 180;
const dist = (a, b) => { const x = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

export function nearRoutes(all, at, { r = 0.8, n = 4 } = {}) {
  if (!all?.length) return [];
  const stops = all.map((s) => ({ s, d: at ? dist(at, [s[1], s[2]]) : s[3] })).sort((a, b) => a.d - b.d);
  const near = stops.filter((x) => x.d <= r);
  const out = [], seen = new Set();
  for (const { s, d } of near.length ? near : stops.slice(0, 1)) {
    for (const full of s[4] || []) {
      const id = full.split('|')[0];
      if (seen.has(id)) continue;
      seen.add(id); out.push({ id, name: full.slice(id.length + 1), stop: s[0], km: Math.round(d * 10) / 10 });
      if (out.length >= n) return out;
    }
  }
  return out;
}
