// Public transport in a few plain lines, for a reader who does not want to read timetables: how easy it is overall,
// the nearest station and how often it runs, the most frequent tram or bus, and the trip to the city. Pure.

/** Walking minutes for a straight-line km (streets about 1.3x longer, 4.8 km/h), at least 1. */
export const walkMins = (km) => Math.max(1, Math.round((km * 1.3) / 4.8 * 60));

/** 'great' when something runs every 10 min or better, 'ok' up to every 20, 'poor' beyond, 'none' with no service. */
export function ease(routes) {
  const best = Math.min(...routes.map((x) => x.x?.every || Infinity));
  if (!routes.length) return 'none';
  return best <= 10 ? 'great' : best <= 20 ? 'ok' : 'poor';
}

/**
 * tp: a suburb's transport answer; routes: [{ kind, r, x: { every, pk, last, sat, sun, name } | null }] (most
 * frequent first). Says what serves the suburb rather than a walk from its centre, which few readers stand at:
 * -> { ease, stations: { inside: [names], nearest: { name, km } | null }, lines: [{ line, every, peak, last, sun }],
 *      ride: { kind, r, every, peak, sun, name } | null, city: { minutes, from } | null }
 */
export function plain(tp, routes) {
  const st = tp?.train || [], inside = st.filter((x) => x.in);
  // No station inside: the nearest one, if it is close enough to matter (2 km).
  const nearest = !inside.length && st[0] && st[0].km <= 2 ? { name: short(st[0].name), km: st[0].km } : null;
  const used = inside.length ? inside : nearest ? [st[0]] : [];
  const lineNames = [...new Set(used.flatMap((x) => x.lines || []))];
  const svc = (x) => ({ every: x?.every ?? null, peak: x?.pk ?? null, last: x?.last ?? null, sun: x?.sun === null ? 0 : x?.sun?.every ?? null });
  // Most frequent first, so a city suburb with a dozen lines can show the top few.
  const lines = lineNames.map((l) => ({ line: l, ...svc(routes.find((y) => y.kind === 'train' && y.r === l)?.x) }))
    .sort((a, b) => (a.every || 999) - (b.every || 999));
  const ride = routes.find((x) => x.kind !== 'train' && x.x?.every);
  return {
    ease: ease(routes),
    stations: { inside: inside.map((x) => short(x.name)), nearest },
    lines,
    ride: ride ? { kind: ride.kind, r: ride.r, ...svc(ride.x), name: (ride.x.name || '').replace(/ - /g, ' → ') } : null,
    city: tp?.commute?.minutes ? { minutes: tp.commute.minutes, from: short(tp.commute.from || '') } : null,
  };
}
const short = (n) => String(n || '').replace(/ (Railway )?Station$/, '');

/**
 * Trips in a window when a route runs too rarely for "every N min" to mean much: every (minutes between trips)
 * over `hours` -> the trip count when trips are an hour or more apart, else null. "Every 150 min" reads oddly;
 * "only 2 trips" does not.
 */
export function sparse(every, hours = 5) {
  return every && every >= 60 ? Math.max(1, Math.round((hours * 60) / every)) : null;
}
