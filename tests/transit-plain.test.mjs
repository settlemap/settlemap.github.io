import { describe, it, expect } from 'vitest';
import { plain, ease, walkMins } from '../public/lib/transit-plain.js';

describe('transit-plain', () => {
  it('rates how easy getting around is', () => {
    expect(ease([])).toBe('none');
    expect(ease([{ x: { every: 8 } }])).toBe('great');
    expect(ease([{ x: { every: 18 } }, { x: null }])).toBe('ok');
    expect(ease([{ x: { every: 40 } }])).toBe('poor');
  });
  it('walk minutes', () => { expect(walkMins(0.4)).toBe(7); expect(walkMins(0)).toBe(1); });
  it('picks the station line and the most frequent tram or bus', () => {
    const tp = { train: [{ name: 'Thomastown Station', km: 0.4, lines: ['Mernda'] }], commute: { minutes: 37 } };
    const routes = [{ kind: 'train', r: 'Mernda', x: { every: 18 } }, { kind: 'bus', r: '570', x: { every: 19, name: 'Thomastown - RMIT Bundoora' } }];
    expect(plain(tp, routes)).toEqual({ ease: 'ok', station: { name: 'Thomastown', walk: 7, lines: [{ line: 'Mernda', every: 18 }] }, ride: { kind: 'bus', r: '570', every: 19, name: 'Thomastown → RMIT Bundoora' }, city: 37 });
  });
  it('leaves out a far station', () => { expect(plain({ train: [{ name: 'X', km: 5 }] }, []).station).toBeNull(); });
});
