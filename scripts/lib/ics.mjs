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
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SettleMap Australia//Holidays//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escText(zh ? `${stateName}公众假期和学校假期` : `${stateName} public and school holidays`)}`, 'X-WR-TIMEZONE:Australia/Sydney'];
  for (const x of ev.sort((a, b) => (a.start > b.start ? 1 : -1))) {
    lines.push('BEGIN:VEVENT', `UID:${x.uid}@settlemap`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(x.start)}`, `DTEND;VALUE=DATE:${ymd(x.end)}`,
      `SUMMARY:${escText(x.sum)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
