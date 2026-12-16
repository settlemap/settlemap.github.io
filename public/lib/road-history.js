// A running record of the weather-related road notices VicTraffic posts (flooded roads, hazards such as fallen
// trees, landslips, fires on or near roads). The feed only shows what is on now; after a storm the record is the
// only way to say how often a place's roads were cut. Storm warnings themselves are not here: no Victorian
// warnings feed has a licence that allows republishing (docs/data-sources.md).
import { km } from './labels.js';

const KEEP_DAYS = 400;
// VicTraffic incident type -> our short kind. Roadworks and crashes are left out: works are planned, and crashes
// have their own official dataset on the suburb pages.
export const KINDS = { Flooding: 'flood', Hazard: 'hazard', Landslip: 'slip', Fire: 'fire', 'Emergency Incident': 'emerg' };

/** Adds this run's Victorian road notices to hist ({ since, items: { id: { k, t, at, seen0, seen1 } } }). */
export function record(hist, items, now = Date.now()) {
  const h = { since: hist?.since || new Date(now).toISOString(), items: { ...(hist?.items || {}) } };
  const iso = new Date(now).toISOString();
  for (const x of items || []) {
    const k = KINDS[x.kind];
    if (!k || x.state !== 'VIC' || !Array.isArray(x.at)) continue;
    const id = `${k}|${x.title}|${x.at[0]},${x.at[1]}`, old = h.items[id];
    h.items[id] = { k, t: x.title, at: x.at, seen0: old?.seen0 || iso, seen1: iso };
  }
  const cut = now - KEEP_DAYS * 864e5;
  for (const [id, x] of Object.entries(h.items)) if (Date.parse(x.seen1) < cut) delete h.items[id];
  return h;
}

/** Notices first seen within r km of a point, by kind: { since, flood, hazard, ... , n }, or null with no record. */
export function nearCounts(hist, at, r = 5) {
  if (!hist?.since || !at) return null;
  const out = { since: hist.since.slice(0, 10), n: 0 };
  for (const x of Object.values(hist.items || {})) {
    if (km(at, x.at) > r) continue;
    out[x.k] = (out[x.k] || 0) + 1; out.n++;
  }
  return out;
}

/** New notices per Melbourne day since the record began: [{ d: 'YYYY-MM-DD', v }], days with none included. */
export function newByDay(hist, now = Date.now()) {
  if (!hist?.since) return [];
  const day = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });
  const per = {};
  for (const x of Object.values(hist.items || {})) { const d = day(x.seen0); per[d] = (per[d] || 0) + 1; }
  const out = [];
  for (let d = day(hist.since), end = day(now); d <= end; d = day(Date.parse(`${d}T12:00:00+10:00`) + 864e5)) out.push({ d, v: per[d] || 0 });
  return out;
}
