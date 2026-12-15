// Busy days for trips, from the shared holiday list (/holidays.json, built from
// content/travel/holidays.json: Business Victoria public holidays and vic.gov.au
// school term dates). Expect crowds, booked-out stays and holiday hours.
export const BUSY_SOURCES = [
  { name: 'Business Victoria: public holidays', url: 'https://business.vic.gov.au/business-information/public-holidays' },
  { name: 'vic.gov.au: school term dates', url: 'https://www.vic.gov.au/school-term-dates-and-holidays-victoria' },
];
const day = (s) => new Date(s + 'T00:00:00');
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Short names for the one-line list; the full official name stays in holidays.json.
const SHORT = [[/^Additional day \((.+)\)$/i, (m) => `${m[1]} (extra day)`], [/^Saturday before Easter Sunday$/i, () => 'Easter Saturday'], [/^Melbourne Cup Day.*/i, () => 'Melbourne Cup'], [/^Friday before the AFL Grand Final$/i, () => 'Grand Final Friday']];
const short = (en) => { for (const [re, f] of SHORT) { const m = en.match(re); if (m) return f(m); } return en; };
const shortZh = (zh) => zh.replace(/（全州.*）$/, '');

// Busy periods that touch the next `days` days, soonest first. `h` is one state's
// entry of holidays.json: { school: [[from, to]], public: [[date, en, zh]] }.
export function busyAhead(h, now = new Date(), days = 42) {
  if (!h) return [];
  const a = iso(now), b = iso(new Date(now.getTime() + days * 864e5));
  const out = [];
  for (const [f, t] of h.school || []) if (t >= a && f <= b) out.push({ from: f, to: t, school: true, now: f <= a });
  for (const [d, en, zh] of h.public || []) if (d >= a && d <= b) out.push({ from: d, to: d, en: short(en), zh: shortZh(zh), now: d === a });
  return out.sort((x, y) => x.from.localeCompare(y.from));
}
export const busyDate = (s, zh) => { const d = day(s); return zh ? `${d.getMonth() + 1}/${d.getDate()}` : d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }); };

// Today against the school holidays in `h` (dates as busyAhead): { now: 'break', to } while a break is on (to = its
// last day; school goes back the next day), { now: 'term', from, days } with the next break, or null past the list.
export function schoolNow(h, now = new Date()) {
  const a = iso(now);
  for (const [f, t] of h?.school || []) {
    if (f <= a && t >= a) return { now: 'break', to: t };
    if (f > a) return { now: 'term', from: f, days: Math.round((day(f) - day(a)) / 864e5) };
  }
  return null;
}
// A public holiday on a Monday or Friday makes a long weekend.
export const longWeekend = (s) => [1, 5].includes(day(s).getDay());
