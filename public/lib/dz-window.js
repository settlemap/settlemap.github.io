// When a train or tram notice is in force, as stretches of time: each night's hours for nightly works.
// Shared by the page (what runs tomorrow morning) and the history record (hours without trains).
const next = (ymd) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
export const melb = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });

// Melbourne wall-clock time (date + minutes after midnight) as epoch ms, through daylight saving.
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Melbourne', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const offset = (ms) => { const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value])); return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(ms / 60e3) * 60e3; };
export function melbAt(ymd, min) { const [y, m, d] = ymd.split('-').map(Number), g = Date.UTC(y, m - 1, d) + min * 60e3; return g - offset(g - offset(g)); }
// "To last service" has no clock time in PTV's notice; we count it to 1 am, about when the last trains run.
export const LAST_SERVICE_MIN = 25 * 60;

/** The stretches of time a notice was in force, as [from, to] ms: each night's hours for nightly works. */
export function intervals(x) {
  // History rows use short keys (s, e, h, seen1); live notices use start, end, hours.
  const s = x.s ?? x.start, e = x.e ?? x.end, h = x.h ?? x.hours;
  if (!s) return [];
  const a = Date.parse(s), b = x.seen1 ? Math.min(Date.parse(e || x.seen1), Date.parse(x.seen1) + 864e5) : Date.parse(e || s);
  if (!h) return b > a ? [[a, b]] : [];
  const out = [], to = h.to == null ? LAST_SERVICE_MIN : h.to <= h.from ? h.to + 1440 : h.to;
  // Start a day early so a night that began before the notice's start (past midnight) is not missed.
  for (let d = melb(a - 864e5), last = melb(b); d <= last; d = next(d)) {
    const f = Math.max(melbAt(d, h.from), a), t = Math.min(melbAt(d, to), b);
    if (t > f) out.push([f, t]);
  }
  return out;
}

/** Live notices in force at some point between from and to (ms), e.g. tomorrow's morning peak. */
export function inWindow(items, from, to) {
  return items.filter((x) => intervals(x).some(([f, t]) => f < to && t > from));
}
