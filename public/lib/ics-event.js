// One planned disruption as an .ics file, built in the browser. Works on some hours each night repeat daily in
// Melbourne time until their last night; anything else runs from its start to its end.
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const utc = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00`;
const next = (ymd) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
// Lines longer than 75 octets fold (RFC 5545), never inside a character.
function fold(line) {
  const enc = new TextEncoder(), out = []; let cur = '', n = 0;
  for (const ch of line) { const b = enc.encode(ch).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; }
  out.push(cur); return out.join('\r\n ');
}

/**
 * x: { id, start, end, hours?: { from, to } } (minutes after midnight, to null = last service), firstNight and
 * lastNight as YYYY-MM-DD for nightly works; title, desc, url as text. stamp: DTSTAMP (UTC, for tests).
 */
export function icsEvent(x, { title, desc = '', url = '', firstNight, lastNight, stamp = utc(new Date().toISOString()) }) {
  const ev = ['BEGIN:VEVENT', `UID:${x.id}@settlemap`, `DTSTAMP:${stamp}`];
  if (x.hours && firstNight) {
    const to = x.hours.to == null ? 25 * 60 : x.hours.to <= x.hours.from ? x.hours.to + 1440 : x.hours.to;
    const endDay = to >= 1440 ? next(firstNight) : firstNight;
    ev.push(`DTSTART;TZID=Australia/Melbourne:${firstNight.replace(/-/g, '')}T${hhmm(x.hours.from)}`, `DTEND;TZID=Australia/Melbourne:${endDay.replace(/-/g, '')}T${hhmm(to % 1440)}`);
    if (lastNight && lastNight > firstNight) ev.push(`RRULE:FREQ=DAILY;UNTIL=${lastNight.replace(/-/g, '')}T235959`);
  } else {
    ev.push(`DTSTART:${utc(x.start)}`, `DTEND:${utc(x.end || x.start)}`);
  }
  ev.push(`SUMMARY:${esc(title)}`, ...(desc ? [`DESCRIPTION:${esc(desc)}`] : []), ...(url ? [`URL:${url}`] : []), 'END:VEVENT');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SettleMap Victoria//Disruptions//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
