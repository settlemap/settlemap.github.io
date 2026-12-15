// A running record of every train and tram notice PTV has posted, so the site can say how often a line was
// disrupted. Transport Victoria's feed only shows what is on now or soon; nothing else keeps the past.
import { intervals } from '../../public/lib/dz-window.js';

const KEEP_DAYS = 400;

/** Adds this run's notices to hist ({ since, items: { id: {...} } }). seen0/seen1: first and last time seen. */
export function record(hist, items, now = Date.now()) {
  const h = { since: hist?.since || new Date(now).toISOString(), items: { ...(hist?.items || {}) } };
  const at = new Date(now).toISOString();
  for (const x of items) {
    const old = h.items[x.id];
    h.items[x.id] = { l: x.lines, k: x.kind, t: x.title, s: x.start || null, e: x.end || null, ...(x.hours ? { h: x.hours } : {}), seen0: old?.seen0 || at, seen1: at };
  }
  const cut = now - KEEP_DAYS * 864e5;
  for (const [id, x] of Object.entries(h.items)) if (Date.parse(x.seen1) < cut) delete h.items[id];
  return h;
}

/**
 * Hours in the last `days` each line had a notice of the given kinds in force, overlaps counted once, up to now
 * (planned works still to come are not counted). n: how many notices. from: when the count starts.
 */
export function lineHours(hist, { days = 30, kinds = ['stop', 'bus'], now = Date.now() } = {}) {
  const lo = Math.max(Date.parse(hist?.since || now), now - days * 864e5), per = {};
  for (const x of Object.values(hist?.items || {})) {
    if (!kinds.includes(x.k)) continue;
    const iv = intervals(x).map(([f, t]) => [Math.max(f, lo), Math.min(t, now)]).filter(([f, t]) => t > f);
    if (!iv.length) continue;
    for (const l of x.l) { (per[l] ||= { iv: [], n: 0 }).iv.push(...iv); per[l].n++; }
  }
  const lines = {};
  for (const [l, { iv, n }] of Object.entries(per)) {
    iv.sort((p, q) => p[0] - q[0]);
    let ms = 0, cur = null;
    for (const [f, t] of iv) { if (cur && f <= cur[1]) cur[1] = Math.max(cur[1], t); else { if (cur) ms += cur[1] - cur[0]; cur = [f, t]; } }
    if (cur) ms += cur[1] - cur[0];
    lines[l] = { h: Math.round(ms / 36e5 * 10) / 10, n };
  }
  return { from: new Date(lo).toISOString(), to: new Date(now).toISOString(), lines };
}
