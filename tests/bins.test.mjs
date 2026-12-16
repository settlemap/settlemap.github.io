import { describe, it, expect } from 'vitest';
import { parseZone, binsBySuburb } from '../scripts/lib/bins.mjs';

describe('Casey bins', () => {
  it('reads the zone description', () => {
    expect(parseZone('Monday: Recycling Week 2; Garden(FOGO) Week 1; Glass Week 3', 'Monday')).toEqual({ day: 'Monday', recycle: 2, green: 1, glass: 3 });
    expect(parseZone('nonsense', 'Someday')).toBeNull();
  });
  it('groups areas per suburb without repeats', () => {
    const r = binsBySuburb([
      { suburb: 'Blind Bight', day: 'Thursday', zonedesc: 'Thursday: Recycling Week 2; Garden(FOGO) Week 1; Glass Week 3' },
      { suburb: 'Blind Bight', day: 'Monday', zonedesc: 'Monday: Recycling Week 2; Garden(FOGO) Week 1; Glass Week 3' },
      { suburb: 'Blind Bight', day: 'Monday', zonedesc: 'Monday: Recycling Week 2; Garden(FOGO) Week 1; Glass Week 3' },
    ]);
    expect(r['Blind Bight'].map((z) => z.day)).toEqual(['Monday', 'Thursday']);
  });
});
