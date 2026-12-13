import { describe, it, expect } from 'vitest';
import { parseSales, salesAnswer } from '../scripts/lib/sales.mjs';

const rows = [
  [null, null, null, null, null, null, null, 'Change'],
  ['Locality', 2024, null, 2025, null, 'Prelim', null, '24-25'],
  [null, null, null, null, null, 2026, null, '(%)'],
  ['PRESTON', '1176500', ' ', '1200000', ' ', '1260000', ' ', '2'],
  ['YEA', '522500', ' ', '640000', '^', '700000', '^', '22'],
  ['ASCOT (GREATER BENDIGO)', '', ' ', '500000', ' ', '', ' ', ''],
];

describe('sales', () => {
  const t = parseSales(rows);
  it('reads yearly medians, the preliminary year and the ^ mark', () => {
    expect(t.preston.history).toEqual([{ year: 2024, median: 1176500 }, { year: 2025, median: 1200000 }]);
    expect(t.preston.prelim).toEqual({ year: 2026, median: 1260000 });
    expect(t.yea.history[1]).toEqual({ year: 2025, median: 640000, marked: true });
    expect(t['ascot (greater bendigo)'].history).toEqual([{ year: 2025, median: 500000 }]);
  });
  it('answers per suburb, null when neither table has it', () => {
    expect(salesAnswer('Preston', t, {})).toMatchObject({ house: { median: 1200000, year: 2025 }, unit: null, asOf: 2025 });
    expect(salesAnswer('Nowhere', t, t)).toBe(null);
  });
});
