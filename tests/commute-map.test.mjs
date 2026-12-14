import { describe, it, expect } from 'vitest';
import { band, within, destFrom, LIMITS, COLOURS } from '../public/lib/commute-map.js';

describe('commute map', () => {
  it('puts minutes into bands', () => {
    expect(LIMITS.length).toBe(COLOURS.length);
    expect(band(10)).toBe(0); expect(band(30)).toBe(0); expect(band(31)).toBe(1);
    expect(band(90)).toBe(3); expect(band(91)).toBe(-1); expect(band(null)).toBe(-1);
  });
  it('lists suburbs within a limit, shortest first', () => {
    const data = { suburbs: { a: [[50, '08:10', 'bus', '1', 1]], b: [[20, '08:40', 'train', 'X', 1]], c: [null], d: [[95, '07:25', 'tram', '2', 2]] } };
    const names = new Map([['a', ['Aa', '3000']], ['b', ['Bb', '3001']]]);
    expect(within(data, 0, 60, names).map((x) => [x.id, x.name, x.min])).toEqual([['b', 'Bb', 20], ['a', 'Aa', 50]]);
    expect(within(data, 0, 30, names).length).toBe(1);
  });
  it('reads the destination from the address, then the saved one', () => {
    const ids = ['cbd', 'monash'];
    expect(destFrom('?to=monash', 'cbd', ids)).toBe('monash');
    expect(destFrom('?to=nope', 'cbd', ids)).toBe('cbd');
    expect(destFrom('', null, ids)).toBe(null);
  });
});
