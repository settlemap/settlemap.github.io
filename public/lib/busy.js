// Victorian public holidays and government school holidays, copied from the
// official pages (checked 2026-12-14). Busy days for trips: expect crowds,
// booked-out stays and holiday hours at shops.
export const BUSY_SOURCES = [
  { name: 'Business Victoria: public holidays', url: 'https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2027' },
  { name: 'vic.gov.au: school term dates', url: 'https://www.vic.gov.au/school-term-dates-and-holidays-victoria' },
];
const PH = [
  ['2026-12-25', 'Christmas Day', '圣诞节'], ['2026-12-26', 'Boxing Day', '节礼日'], ['2026-12-28', 'Boxing Day (extra day)', '节礼日补假'],
  ['2027-01-01', "New Year's Day", '元旦'], ['2027-01-26', 'Australia Day', '澳大利亚日'], ['2027-03-08', 'Labour Day', '劳动节'],
  ['2027-03-26', 'Good Friday', '耶稣受难日'], ['2027-03-27', 'Easter Saturday', '复活节周六'], ['2027-03-28', 'Easter Sunday', '复活节'],
  ['2027-03-29', 'Easter Monday', '复活节周一'], ['2027-04-25', 'Anzac Day', '澳新军团日'], ['2027-06-14', "King's Birthday", '国王生日'],
  ['2027-11-02', 'Melbourne Cup', '墨尔本杯'], ['2027-12-25', 'Christmas Day', '圣诞节'], ['2027-12-26', 'Boxing Day', '节礼日'],
  ['2027-12-27', 'Christmas Day (extra day)', '圣诞节补假'], ['2027-12-28', 'Boxing Day (extra day)', '节礼日补假'],
];
// Gaps between government school terms (terms from vic.gov.au).
const SCHOOL = [
  ['2026-12-19', '2027-01-27'], ['2027-03-26', '2027-04-11'], ['2027-06-26', '2027-07-11'],
  ['2027-09-18', '2027-10-03'], ['2027-12-18', '2028-01-26'],
];
const day = (s) => new Date(s + 'T00:00:00');
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Busy periods that touch the next `days` days, soonest first.
export function busyAhead(now = new Date(), days = 42) {
  const a = iso(now), b = iso(new Date(now.getTime() + days * 864e5));
  const out = [];
  for (const [f, t] of SCHOOL) if (t >= a && f <= b) out.push({ from: f, to: t, school: true, now: f <= a });
  for (const [d, en, zh] of PH) if (d >= a && d <= b) out.push({ from: d, to: d, en, zh, now: d === a });
  return out.sort((x, y) => x.from.localeCompare(y.from));
}
export const busyDate = (s, zh) => { const d = day(s); return zh ? `${d.getMonth() + 1}/${d.getDate()}` : d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }); };
