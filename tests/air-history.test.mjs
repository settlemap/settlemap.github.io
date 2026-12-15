import { describe, it, expect } from 'vitest';
import { recordAir, airDays } from '../scripts/lib/air-history.mjs';

describe('air-history', () => {
  it('keeps each day\'s latest 24-hour average and counts days over 25', () => {
    let h = recordAir(null, [{ id: 'a', pm24h: 30, until: '2026-12-15T10:00:00Z' }], Date.parse('2026-12-15T10:00:00Z')); // 9 pm Melbourne
    h = recordAir(h, [{ id: 'a', pm24h: 31, until: '2026-12-15T12:00:00Z' }]); // 11 pm
    h = recordAir(h, [{ id: 'a', pm24h: 8, until: '2026-12-16T00:00:00Z' }]); // 11 am next day: not a full day
    h = recordAir(h, [{ id: 'a', pm24h: null, until: '2026-12-16T01:00:00Z' }]);
    expect(h.days['2026-12-15'].a).toEqual([31, 23]);
    const r = airDays(h, { now: Date.parse('2026-12-16T02:00:00Z') });
    expect(r.sites.a).toEqual({ n: 1, over: 1, worst: 31 });
    expect(r.since).toBe('2026-12-15T10:00:00.000Z');
  });
});
