import { describe, it, expect } from 'vitest';
import { councils, councilSlug } from '../scripts/lib/council.mjs';

describe('councils', () => {
  it('groups suburbs by council and adds council-level figures', () => {
    const recs = [
      { id: 'vic/box-hill', name: 'Box Hill', postcode: '3128', civic: { council: 'Whitehorse City', stateRegion: 'NE' }, pop: { value: 100 }, answers: { crime: { percentile: 91 } }, renting: { median: 550 } },
      { id: 'vic/blackburn', name: 'Blackburn', postcode: '3130', civic: { council: 'Whitehorse City' }, pop: { value: 50 } },
      { id: 'vic/x', name: 'X', civic: null },
    ];
    const r = councils(recs, { pokies: { councils: { whitehorse: { perAdult: 454 } } }, liquor: { suburbs: { 'BOX HILL': { bottle: 11, venue: 15, late: 2, food: 61 } } }, psr: { sites: [{ council: 'Whitehorse' }, { council: 'Yarra' }] } });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ name: 'Whitehorse City', slug: 'whitehorse', pop: 150, pokies: { perAdult: 454 }, liquor: { bottle: 11, venue: 15, late: 2, food: 61 } });
    expect(r[0].suburbs.map((s) => s.name)).toEqual(['Blackburn', 'Box Hill']);
    expect(r[0].psr).toHaveLength(1);
    expect(councilSlug('Colac Otway Shire')).toBe('colac-otway');
  });
});
