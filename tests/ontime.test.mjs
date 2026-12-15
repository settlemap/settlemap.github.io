import { describe, it, expect } from 'vitest';
import { table, ready, grade, parse } from '../public/lib/ontime.js';

const L = {
  'train:Upfield': { n: 900, on: 93, days: 14, bands: { am: { on: 80 } } },
  'train:Mernda': { n: 1200, on: 88, days: 14, bands: { am: { on: 85 } } },
  'train:Sunbury': { n: 50, on: 40, days: 14 }, // too few trips to rank
  'train:Werribee': { n: 800, on: 88, days: 6 }, // too few days
  'tram:86': { n: 3000, on: 70, days: 14 },
};

describe('ontime table', () => {
  it('ranks only lines with enough counted, worst first, ties by trips counted', () => {
    const t = table(L, 'train');
    expect(t.rows.map((r) => r.id)).toEqual(['Mernda', 'Upfield']);
    expect(t.waiting).toBe(2);
    expect(table({ ...L, 'train:Belgrave': { n: 1500, on: 88, days: 14 } }, 'train').rows.map((r) => r.id)).toEqual(['Belgrave', 'Mernda', 'Upfield']);
  });
  it('sorts by morning peak and by name, and searches', () => {
    expect(table(L, 'train', '', 'am').rows.map((r) => r.id)).toEqual(['Upfield', 'Mernda']);
    expect(table(L, 'train', '', 'best').rows[0].id).toBe('Upfield');
    expect(table(L, 'train', 'mern').rows.map((r) => r.id)).toEqual(['Mernda']);
    expect(table(L, 'tram').rows[0]).toMatchObject({ key: 'tram:86', id: '86', mode: 'tram' });
  });
  it('grades and parses', () => {
    expect([grade(95), grade(85), grade(60)]).toEqual(['good', 'ok', 'bad']);
    expect(ready(null)).toBe(false);
    expect(parse('bus:903')).toEqual({ mode: 'bus', id: '903' });
  });
});
