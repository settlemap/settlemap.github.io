import { describe, it, expect } from 'vitest';
import { icsEvent } from '../public/lib/ics-event.js';

describe('icsEvent', () => {
  it('nightly works repeat in Melbourne time until the last night', () => {
    const s = icsEvent({ id: 'a1', start: '2026-12-16T08:45:00Z', end: '2026-12-19T15:00:00Z', hours: { from: 1185, to: null } },
      { title: 'Werribee: buses replace trains', firstNight: '2026-12-16', lastNight: '2026-12-18', stamp: '20261216T000000Z' });
    expect(s).toContain('DTSTART;TZID=Australia/Melbourne:20261216T194500');
    expect(s).toContain('DTEND;TZID=Australia/Melbourne:20261217T010000');
    expect(s).toContain('RRULE:FREQ=DAILY;UNTIL=20261218T235959');
    expect(s).toContain('SUMMARY:Werribee: buses replace trains');
    expect(s.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
  it('other works run start to end in UTC and escape commas', () => {
    const s = icsEvent({ id: 'b', start: '2026-12-20T13:00:00.000Z', end: '2026-12-21T19:00:00.000Z' }, { title: 'Works, Frankston', stamp: 'X' });
    expect(s).toContain('DTSTART:20261220T130000Z');
    expect(s).toContain('DTEND:20261221T190000Z');
    expect(s).toContain('SUMMARY:Works\\, Frankston');
  });
});
