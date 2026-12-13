import { describe, it, expect } from 'vitest';
import { firesAnswer } from '../scripts/lib/fires.mjs';

describe('firesAnswer', () => {
  it('lists bushfires newest first, blank names as null, hectares rounded', () => {
    const f = (p) => ({ properties: p });
    const r = firesAnswer([f({ season: 1939, name: ' ', area_ha: 2383892.4 }), f({ season: 2013, name: 'WARBURTON - MOUNT LITTLE JOE', area_ha: 0.2, start_date: '2013-01-04T00:00:00Z' }), f({ season: null })]);
    expect(r.count).toBe(2);
    expect(r.items[0]).toEqual({ year: 2013, name: 'WARBURTON - MOUNT LITTLE JOE', ha: 0, date: '2013-01-04' });
    expect(r.items[1]).toMatchObject({ year: 1939, name: null, ha: 2383892 });
  });
  it('says none when there are no fires', () => {
    expect(firesAnswer([])).toMatchObject({ status: 'none', count: 0, items: [] });
  });
});
