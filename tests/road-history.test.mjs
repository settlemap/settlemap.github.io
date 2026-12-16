import { describe, it, expect } from 'vitest';
import { record, nearCounts, newByDay } from '../public/lib/road-history.js';

const now = Date.parse('2026-12-16T02:00:00Z');
const flood = { kind: 'Flooding', title: 'Main Rd, Eltham', state: 'VIC', at: [-37.71, 145.15] };
describe('road history', () => {
  it('keeps VIC weather notices and skips the rest', () => {
    const h = record({}, [flood, { ...flood, kind: 'Roadworks' }, { ...flood, state: 'NSW' }, { ...flood, at: null }], now);
    expect(Object.values(h.items).map((x) => x.k)).toEqual(['flood']);
  });
  it('keeps first-seen time on later runs and drops old ones', () => {
    const a = record({}, [flood], now);
    const b = record(a, [flood], now + 9e5);
    const [x] = Object.values(b.items);
    expect(x.seen0).toBe(new Date(now).toISOString());
    expect(x.seen1).toBe(new Date(now + 9e5).toISOString());
    expect(Object.keys(record(b, [], now + 401 * 864e5).items)).toHaveLength(0);
  });
  it('counts notices near a point, by kind', () => {
    const h = record({}, [flood, { ...flood, kind: 'Hazard', title: 'Tree' }, { ...flood, title: 'Far', at: [-38.5, 146] }], now);
    expect(nearCounts(h, [-37.72, 145.15])).toEqual({ since: '2026-12-16', n: 2, flood: 1, hazard: 1 });
    expect(nearCounts({}, [-37.7, 145])).toBeNull();
  });
  it('lists new notices per Melbourne day', () => {
    const h = record(record({}, [flood], now), [{ ...flood, title: 'B' }], now + 864e5);
    expect(newByDay(h, now + 864e5)).toEqual([{ d: '2026-12-16', v: 1 }, { d: '2026-12-17', v: 1 }]);
  });
});
