// "Right now nearby": the site's live feeds (emergency warnings, road incidents, police news) filtered to one
// place. Pure; suburb pages and the compare page fetch /news.json, /roads.json and /incidents.json and call this.
import { km } from './spot.js';

/**
 * feeds: { news, roads, incidents } as the site serves them. at: [lat, lng]. Items with a position within `r` km,
 * warnings first by level (emergency, watch and act, advice), then newest first, at most `n`:
 * [{ kind: 'warn' | 'road' | 'police', title, sub, km, date, link, level? }].
 * Road items that ended before `now` are left out, and so is anything older than `maxDays` (a crash logged months
 * ago is not "right now"); warnings and road works with an end date still ahead stay whatever their age.
 */
const LEVELS = ['emergency', 'watch', 'advice'];
const rank = (x) => (x.kind !== 'warn' ? 9 : LEVELS.includes(x.level) ? LEVELS.indexOf(x.level) : 3);

export function liveNear(feeds, at, { r = 5, n = 8, now = Date.now(), maxDays = 14 } = {}) {
  const out = [], oldest = now - maxDays * 864e5;
  const fresh = (x) => { const t = Date.parse(x.date || x.since); return !Number.isFinite(t) || t >= oldest; };
  const add = (kind, x, title, sub, link) => {
    if (!Array.isArray(x?.at) || x.at[0] == null) return;
    const d = km(at, x.at); if (d > r) return;
    out.push({ kind, title: title || '', sub: sub || '', at: x.at, km: Math.round(d * 10) / 10, date: x.date || x.since || null, link: link || x.link || null, ...(kind === 'warn' && x.level ? { level: x.level } : {}) });
  };
  for (const x of feeds.news?.live || []) add('warn', x, x.title, [x.kind, x.level, x.status].filter(Boolean).join(' · '), x.link);
  for (const x of feeds.roads?.items || []) { if (x.until && Date.parse(x.until) < now) continue; if (!x.until && !fresh(x)) continue; add('road', x, x.title, [x.kind, x.status].filter(Boolean).join(' · '), x.link); }
  for (const x of feeds.incidents?.items || []) if (fresh(x)) add('police', x, x.title, x.outlet || x.place || '', x.link);
  for (const x of feeds.news?.items || []) if (fresh(x)) add('police', x, x.title, x.source || '', x.link);
  const seen = new Set();
  return out.filter((x) => { const k = `${x.kind}|${x.title}`; if (seen.has(k)) return false; seen.add(k); return true; })
    // Warnings by the national warning system's level first, as warning apps rank them; then newest first.
    .sort((a, b) => rank(a) - rank(b) || (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)).slice(0, n);
}

/** "12 min ago", "3 h ago", "2 days ago" in the reader's language. words: { min, h, d } with {n}. */
export function ago(date, now, words) {
  const m = Math.max(0, Math.round((now - Date.parse(date)) / 60000));
  if (!Number.isFinite(m)) return '';
  return m < 60 ? words.min.replace('{n}', m) : m < 48 * 60 ? words.h.replace('{n}', Math.round(m / 60)) : words.d.replace('{n}', Math.round(m / 1440));
}
