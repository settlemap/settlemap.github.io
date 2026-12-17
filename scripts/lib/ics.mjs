// iCalendar (.ics) files of public and school holidays per state, from content/travel/holidays.json.
// All-day events; a school holiday range is inclusive in the data, so DTEND (exclusive) is the day after it ends.

export const STATE_EN = { NSW: 'NSW', VIC: 'Victoria', QLD: 'Queensland', SA: 'South Australia', WA: 'Western Australia', TAS: 'Tasmania', ACT: 'ACT', NT: 'Northern Territory' };
const ymd = (s) => s.replace(/-/g, '');
const next = (s) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const escText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

// Fold content lines at 75 octets (RFC 5545 3.1), never splitting a UTF-8 character.
export function fold(line) {
  const out = []; let cur = '', bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

// hol: { school: [[start, end]], public: [[date, en, zh, only?]] }; zh: Chinese names.
export function holidaysIcs(st, hol, { zh = false, stamp = '20260101T000000Z', stateName = st } = {}) {
  const ev = [];
  for (const [d, en, cn, only] of hol.public || []) {
    const name = zh ? cn || en : en;
    const where = only ? (zh ? '（地区性假期）' : ' (regional holiday)') : ''; // the name already says where
    ev.push({ uid: `ph-${st}-${d}-${ymd(en).replace(/[^A-Za-z0-9]/g, '').slice(0, 24)}`, start: d, end: next(d), sum: `${name}${where}` });
  }
  for (const [s, e] of hol.school || []) {
    ev.push({ uid: `sh-${st}-${s}`, start: s, end: next(e), sum: zh ? `${stateName}学校假期` : `${stateName} school holidays` });
  }
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SettleMap Victoria//Holidays//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escText(zh ? `${stateName}公众假期和学校假期` : `${stateName} public and school holidays`)}`, 'X-WR-TIMEZONE:Australia/Sydney'];
  for (const x of ev.sort((a, b) => (a.start > b.start ? 1 : -1))) {
    lines.push('BEGIN:VEVENT', `UID:${x.uid}@settlemap`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(x.start)}`, `DTEND;VALUE=DATE:${ymd(x.end)}`,
      `SUMMARY:${escText(x.sum)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export const BIN_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const ZH_DAYS = { Monday: '周一', Tuesday: '周二', Wednesday: '周三', Thursday: '周四', Friday: '周五', Saturday: '周六', Sunday: '周日' };
const RR = { Monday: 'SU', Tuesday: 'MO', Wednesday: 'TU', Thursday: 'WE', Friday: 'TH', Saturday: 'FR', Sunday: 'SA' };

// A weekly "bin night" reminder at 7 pm the evening before a collection day. Which bins go out each week is not
// in it: Casey publishes no start date for its week 1/2/3 cycle, so the event links to the council's own lookup.
// Times are floating (local), which is what a Victorian's phone wants.
export function binNightIcs(day, { zh = false, link = '', council = 'City of Casey', stamp = '20260101T000000Z' } = {}) {
  if (!RR[day]) throw new Error(`bin day ${day}`);
  // The first evening before `day` on or after 1 Dec 2026 (a Tuesday): RRULE carries it on from there.
  const d = new Date(Date.UTC(2026, 11, 1));
  while (BIN_DAYS[(d.getUTCDay() + 6) % 7] !== BIN_DAYS[(BIN_DAYS.indexOf(day) + 6) % 7]) d.setUTCDate(d.getUTCDate() + 1);
  const date = d.toISOString().slice(0, 10).replace(/-/g, '');
  const sum = zh ? `今晚把垃圾桶放出去（明天${ZH_DAYS[day]}收）` : `Bin night: put the bins out (collection ${day})`;
  const desc = zh ? `${council}每周${ZH_DAYS[day]}收垃圾。这周收哪几种桶，请看市政府的查询页：${link}` : `${council} collects on ${day}s. Which bins this week: check the council's lookup: ${link}`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SettleMap Victoria//Bin night//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escText(zh ? `倒垃圾提醒（${ZH_DAYS[day]}收）` : `Bin night (${day} collection)`)}`,
    'BEGIN:VEVENT', `UID:bin-night-${day.toLowerCase()}@settlemap`, `DTSTAMP:${stamp}`, `DTSTART:${date}T190000`, `DTEND:${date}T191500`,
    `RRULE:FREQ=WEEKLY;BYDAY=${RR[day]}`, `SUMMARY:${escText(sum)}`, `DESCRIPTION:${escText(desc)}`, ...(link ? [`URL:${link}`] : []), 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escText(sum)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}
