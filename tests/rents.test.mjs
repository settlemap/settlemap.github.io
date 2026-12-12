import { describe, it, expect } from 'vitest';
import { nswRents, vicRents, saRents, periodOf } from '../scripts/lib/rents.mjs';

describe('rents', () => {
  it('reads NSW postcode rows, skipping suppressed cells', () => {
    const rows = [
      [2067, 'Total', 'Total', '700', '870', '1100', '418', '3,000', '1%', '6.1%'],
      [2067, 'Flat/Unit', '1 Bedroom', '600', '780', '850', 's', '900', '0%', '2%'],
      [2067, 'House', '3 Bedrooms', '-', '-', '-', '-', 's', '-', '-'],
    ];
    expect(nswRents(rows)).toEqual({ 2067: { all: [870, 6.1, 418], f1: [780] } });
  });
  it('splits grouped VIC suburbs and works out the change on a year ago', () => {
    const head = [null, null, ...Array.from({ length: 10 }, (_, i) => `Q${i}`)];
    const row = [null, 'Albert Park-Middle Park', 1, 500, 1, 500, 1, 500, 1, 500, 10, 550];
    const { rents, period } = vicRents({ 'All properties': [[], head, [], row] });
    expect(rents['middle park'].all).toEqual([550, 10, 10]);
    expect(rents['albert park'].all[0]).toBe(550);
    expect(period).toBe('Q9');
  });
  it('reads SA suburb rows and compares with the same quarter a year before', () => {
    const r = (m) => ['Norwood', '*', 600, 5, 650, null, null, null, null, 10, 620, null, null, null, null, 5, 800, null, null, 10, 800, null, null, null, null, 115, m];
    expect(saRents([r(675)], [r(650)]).norwood.all).toEqual([675, 3.8, 115]);
    expect(periodOf([[], ['Reporting period: April to June 2026']])).toBe('April–June 2026');
  });
});
