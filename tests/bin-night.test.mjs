import { describe, it, expect } from 'vitest';
import { binNightIcs } from '../scripts/lib/ics.mjs';

describe('bin night calendar', () => {
  it('repeats weekly at 7 pm the evening before the collection day', () => {
    const s = binNightIcs('Monday', { link: 'https://example.org/bins' });
    expect(s).toContain('RRULE:FREQ=WEEKLY;BYDAY=SU');
    expect(s).toContain('DTSTART:20261206T190000'); // Sunday 6 Dec 2026
    expect(s).toContain('BEGIN:VALARM');
    expect(s.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
  it('starts a Wednesday collection on a Tuesday evening, in Chinese too', () => {
    const s = binNightIcs('Wednesday', { zh: true });
    expect(s).toContain('DTSTART:20261201T190000');
    expect(s).toContain('周三');
  });
  it('refuses an unknown day', () => { expect(() => binNightIcs('Someday')).toThrow(); });
});
