import { describe, it, expect } from 'vitest';
import { liquorBySuburb } from '../scripts/lib/liquor.mjs';

describe('liquorBySuburb', () => {
  it('skips the letterhead and groups licences per suburb', () => {
    const rows = [['Liquor Control Victoria'], [], ['Licence Number', 'Licence Category', 'Suburb', 'Postcode'],
      [1, 'Packaged Liquor Licence', 'Box Hill', 3128], [2, 'Late night (general)', 'BOX HILL', 3128], [3, 'BYO Permit', 'Box Hill', 3128], [4, 'General', 'Box Hill', 3129]];
    const r = liquorBySuburb(rows);
    expect(r.n).toBe(4);
    expect(r.suburbs['BOX HILL']).toEqual({ bottle: 1, venue: 2, late: 1, food: 0 });
    expect(r.suburbs['BOX HILL|3128']).toEqual({ bottle: 1, venue: 1, late: 1, food: 0 });
  });
});
