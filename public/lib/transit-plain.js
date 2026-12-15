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
 * tp: a suburb's transport answer; routes: [{ kind, r, x: { every, name } | null }] (most frequent first).
 * -> { ease, station: { name, walk, lines: [{ line, every }] } | null, ride: { kind, r, every, name } | null, city: minutes | null }
 */
export function plain(tp, routes) {
  const st = tp?.train?.[0];
  const lines = (st?.lines || []).map((l) => ({ line: l, every: routes.find((x) => x.kind === 'train' && x.r === l)?.x?.every ?? null }));
  const ride = routes.find((x) => x.kind !== 'train' && x.x?.every);
  return {
    ease: ease(routes),
    station: st && st.km <= 2 ? { name: st.name.replace(/ Station$/, ''), walk: walkMins(st.km), lines } : null,
    ride: ride ? { kind: ride.kind, r: ride.r, every: ride.x.every, name: (ride.x.name || '').replace(/ - /g, ' → ') } : null,
    city: tp?.commute?.minutes ?? null,
  };
}
