// Our own daily record of PM2.5 at each EPA air site: EPA's API gives only the latest readings, so nothing else
// keeps the past. A day's figure is the last 24-hour average EPA published that day; a day counts only if that
// average ends at 8 pm or later, so it covers most of the day.
export const DAY_LIMIT = 25; // µg/m³, 1-day average, Environment Reference Standard (no exceedances allowed)
const KEEP_DAYS = 400;
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' });
const parts = (ms) => { const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour }; };

/** hist: { since, days: { 'YYYY-MM-DD': { siteId: [value, hourEnded] } } }; sites from epaSites(). */
export function recordAir(hist, sites, now = Date.now()) {
  const h = { since: hist?.since || new Date(now).toISOString(), days: { ...(hist?.days || {}) } };
  for (const s of sites) {
    if (!Number.isFinite(s.pm24h) || !s.until) continue;
    const { day, hour } = parts(Date.parse(s.until)), d = (h.days[day] = { ...(h.days[day] || {}) });
    if (!d[s.id] || hour >= d[s.id][1]) d[s.id] = [s.pm24h, hour];
  }
  const cut = parts(now - KEEP_DAYS * 864e5).day;
  for (const k of Object.keys(h.days)) if (k < cut) delete h.days[k];
  return h;
}

/** Per site over the last `days`: how many full days were counted and how many were over the 1-day limit. */
export function airDays(hist, { days = 365, now = Date.now() } = {}) {
  const lo = parts(now - days * 864e5).day, out = {};
  for (const [day, d] of Object.entries(hist?.days || {})) {
    if (day < lo) continue;
    for (const [id, [v, hour]] of Object.entries(d)) {
      if (hour < 20) continue;
      const o = (out[id] ||= { n: 0, over: 0, worst: 0 });
      o.n++; if (v > DAY_LIMIT) o.over++; o.worst = Math.max(o.worst, v);
    }
  }
  return { since: hist?.since || null, sites: out };
}
