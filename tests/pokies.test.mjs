import { describe, it, expect } from 'vitest';
import { pokiesByCouncil } from '../scripts/lib/pokies.mjs';
import { councilKey } from '../public/lib/council-key.js';

describe('pokies', () => {
  it('matches council names written either way', () => {
    expect(councilKey('City of Greater Geelong')).toBe(councilKey('Greater Geelong City'));
    expect(councilKey('Rural City of Ararat')).toBe(councilKey('Ararat Rural City'));
    expect(councilKey('Shire of Nillumbik')).toBe('nillumbik');
    expect(councilKey('Shire of Colac-Otway')).toBe(councilKey('Colac Otway Shire'));
    expect(councilKey('City of Merri-bek')).toBe(councilKey('Moreland City'));
  });
  it('reads the density table, ranks by loss per adult, works out the state figure', () => {
    const rows = [['title'], [], ['Total'], ['LGA Name', 'LGA', 'Region', 'Net Expenditure ($)', 'Population 2026', 'per Venue 2026', 'per 1,000 Adults 2026', 'per Adult 2026'],
      ['City of A', 'M1', 'Metro', 1000, 10, 5, 3.45, 100], ['Shire of B', 'C1', 'Country', 300, 10, 5, 1, 30], ['Shire of C', 'C2', 'Country', 0, 20, 0, 0, 0], ['Published: x']];
    const r = pokiesByCouncil(rows);
    expect(r.state.perAdult).toBe(33);
    expect(r.councils.a).toMatchObject({ rank: 1, perAdult: 100, per1000: 3.5 });
    expect(r.councils.c.rank).toBeUndefined();
    expect(r.ranked).toBe(2);
  });
});
