import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { busyAhead, busyDate, schoolNow, longWeekend } from '../public/lib/busy.js';
const VIC = JSON.parse(readFileSync(new URL('../content/travel/holidays.json', import.meta.url), 'utf8')).VIC;

describe('busyAhead', () => {
  it('lists the summer school holidays and Christmas days from mid December', () => {
    const b = busyAhead(VIC, new Date('2026-12-14T10:00:00'), 42);
    expect(b[0]).toMatchObject({ school: true, from: '2026-12-19', to: '2027-01-27', now: false });
    expect(b.map((x) => x.from)).toContain('2026-12-25');
    expect(b.map((x) => x.from)).toContain('2027-01-01');
  });
  it('marks a holiday that is under way', () => {
    expect(busyAhead(VIC, new Date('2027-07-01T09:00:00'), 7)[0]).toMatchObject({ school: true, now: true });
  });
  it('is empty mid term with no holiday near', () => {
    expect(busyAhead(VIC, new Date('2027-05-03T09:00:00'), 14)).toEqual([]);
  });
  it('shortens long official names', () => {
    const n = busyAhead(VIC, new Date('2026-12-27T09:00:00'), 3).map((x) => x.en);
    expect(n).toContain('Boxing Day (extra day)');
    expect(busyAhead(VIC, new Date('2027-11-01T09:00:00'), 3).find((x) => !x.school).zh).toBe('墨尔本杯日');
  });
  it('formats dates in both languages', () => {
    expect(busyDate('2027-01-26', true)).toBe('1/26');
    expect(busyDate('2027-01-26', false)).toMatch(/26 Jan/);
  });
});

describe('schoolNow', () => {
  const h = { school: [['2026-12-19', '2027-01-27'], ['2027-03-26', '2027-04-11']] };
  it('says how long until the next break in term time', () => {
    expect(schoolNow(h, new Date(2026, 11, 15))).toEqual({ now: 'term', from: '2026-12-19', days: 4 });
  });
  it('says when a break ends', () => {
    expect(schoolNow(h, new Date(2027, 0, 5))).toEqual({ now: 'break', to: '2027-01-27' });
  });
  it('gives up past the list', () => { expect(schoolNow(h, new Date(2027, 5, 1))).toBe(null); });
  it('spots long weekends', () => { expect(longWeekend('2026-12-28')).toBe(true); expect(longWeekend('2026-12-26')).toBe(false); });
});
