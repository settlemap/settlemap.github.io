// Daily series from our own records (the files no one else keeps), for the records page: hours without trains
// summed over every line, and how many EPA air sites went over the 1-day PM2.5 standard. Pure.
import { intervals, melb, melbAt } from '../../public/lib/dz-window.js';

const next = (ymd) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

/** Melbourne days from `since` (ISO time) up to and including the day of `now`. */
export function daysFrom(since, now = Date.now()) {
  if (!since) return [];
  const out = [];
  for (let d = melb(Date.parse(since)), last = melb(now); d <= last; d = next(d)) out.push(d);
  return out;
}

/**
 * hist: dz-history-vic.json. For each day since the record began, the hours that train lines had no trains
 * (buses replacing trains or no service), added up over lines: a 3-hour closure on two lines counts 6 hours.
 */
export function trainHoursByDay(hist, { kinds = ['stop', 'bus'], now = Date.now() } = {}) {
  const days = daysFrom(hist?.since, now), items = Object.values(hist?.items || {}).filter((x) => kinds.includes(x.k));
  return days.map((d) => {
    const a = melbAt(d, 0), b = Math.min(melbAt(next(d), 0), now);
    let ms = 0;
    for (const x of items) {
      const lines = (x.l || []).filter((l) => l.startsWith('train:')).length;
      if (!lines) continue;
      for (const [f, t] of intervals(x)) ms += Math.max(0, Math.min(t, b) - Math.max(f, a)) * lines;
    }
    return { d, v: Math.round(ms / 36e5 * 10) / 10 };
  });
}

/** hist: air-history-vic.json. Per day: sites with a reading and how many averaged over `limit` µg/m³. */
export function airOverByDay(hist, limit = 25) {
  return Object.entries(hist?.days || {}).sort(([a], [b]) => a.localeCompare(b)).map(([d, sites]) => {
    const vals = Object.values(sites).map((x) => (Array.isArray(x) ? x[0] : x)).filter((v) => Number.isFinite(v));
    return { d, v: vals.filter((v) => v > limit).length, n: vals.length };
  });
}
