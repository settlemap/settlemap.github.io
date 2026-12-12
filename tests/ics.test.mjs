import { describe, it, expect } from 'vitest';
import { holidaysIcs, fold } from '../scripts/lib/ics.mjs';

describe('holiday calendars', () => {
  const hol = { school: [['2026-12-18', '2027-01-27']], public: [['2026-12-25', 'Christmas Day', '圣诞节'], ['2026-10-23', 'Show Day', '展会日', { places: ['X'] }]] };
  it('writes all-day events, school holidays ending the day after their last day', () => {
    const ics = holidaysIcs('NSW', hol, { stateName: 'NSW' });
    expect(ics).toContain('DTSTART;VALUE=DATE:20261225\r\nDTEND;VALUE=DATE:20261226');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261218\r\nDTEND;VALUE=DATE:20270128');
    expect(ics).toContain('SUMMARY:Show Day (regional holiday)');
    expect(ics.split('BEGIN:VEVENT').length - 1).toBe(3);
  });
  it('folds long lines without splitting characters', () => {
    const long = 'SUMMARY:' + '假'.repeat(40);
    const lines = fold(long).split('\r\n');
    expect(lines.every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(lines.map((l, i) => (i ? l.slice(1) : l)).join('')).toBe(long);
  });
});
