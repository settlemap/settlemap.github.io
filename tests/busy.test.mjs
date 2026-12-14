import { describe, it, expect } from 'vitest';
import { busyAhead, busyDate } from '../public/lib/busy.js';

describe('busyAhead', () => {
  it('lists the summer school holidays and Christmas days from mid December', () => {
    const b = busyAhead(new Date('2026-12-14T10:00:00'), 42);
    expect(b[0]).toMatchObject({ school: true, from: '2026-12-19', to: '2027-01-27', now: false });
    expect(b.map((x) => x.from)).toContain('2026-12-25');
    expect(b.map((x) => x.from)).toContain('2027-01-01');
  });
  it('marks a holiday that is under way', () => {
    expect(busyAhead(new Date('2027-07-01T09:00:00'), 7)[0]).toMatchObject({ school: true, now: true });
  });
  it('is empty mid term with no holiday near', () => {
    expect(busyAhead(new Date('2027-05-03T09:00:00'), 14)).toEqual([]);
  });
  it('formats dates in both languages', () => {
    expect(busyDate('2027-01-26', true)).toBe('1/26');
    expect(busyDate('2027-01-26', false)).toMatch(/26 Jan/);
  });
});
