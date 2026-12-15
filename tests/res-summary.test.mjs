import { describe, it, expect } from 'vitest';
import { lifeItems, noiseLine } from '../public/lib/res-summary.js';

describe('res-summary', () => {
  it('leaves "not sure" out of each share', () => {
    const r = lifeItems({ n: 12, q: { quiet: { yes: 6, no: 2, unsure: 4 } } });
    expect(r).toEqual({ n: 12, min: 10, items: [{ key: 'quiet', yes: 6, n: 8 }] });
    expect(lifeItems(null)).toEqual({ n: 0, min: 10, items: [] });
  });
  it('sums aircraft noise reports, none while hidden', () => {
    expect(noiseLine({ n: 11, q: { level: { more: 8, same: 3 }, night: { yes: 5, no: 6 } } })).toEqual({ n: 11, more: 8, night: 5 });
    expect(noiseLine({ n: 3, hidden: true })).toBeNull();
  });
});
