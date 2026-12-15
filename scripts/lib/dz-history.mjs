// A running record of every train and tram notice PTV has posted, so the site can say how often a line was
// disrupted. Transport Victoria's feed only shows what is on now or soon; nothing else keeps the past.
const KEEP_DAYS = 400;
const next = (ymd) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const melb = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });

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

// Melbourne wall-clock time (date + minutes after midnight) as epoch ms, through daylight saving.
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Melbourne', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const offset = (ms) => { const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value])); return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(ms / 60e3) * 60e3; };
export function melbAt(ymd, min) { const [y, m, d] = ymd.split('-').map(Number), g = Date.UTC(y, m - 1, d) + min * 60e3; return g - offset(g - offset(g)); }
// "To last service" has no clock time in PTV's notice; we count it to 1 am, about when the last trains run.
export const LAST_SERVICE_MIN = 25 * 60;

/** The stretches of time a notice was in force, as [from, to] ms: each night's hours for nightly works. */
export function intervals(x) {
  if (!x.s) return [];
  const a = Date.parse(x.s), b = Math.min(Date.parse(x.e || x.seen1), Date.parse(x.seen1) + 864e5);
  if (!x.h) return b > a ? [[a, b]] : [];
  const out = [], to = x.h.to == null ? LAST_SERVICE_MIN : x.h.to <= x.h.from ? x.h.to + 1440 : x.h.to;
  // Start a day early so a night that began before the notice's start (past midnight) is not missed.
  for (let d = melb(a - 864e5), last = melb(b); d <= last; d = next(d)) {
    const f = Math.max(melbAt(d, x.h.from), a), t = Math.min(melbAt(d, to), b);
    if (t > f) out.push([f, t]);
  }
  return out;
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
