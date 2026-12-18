import { describe, it, expect } from 'vitest';
import { suburbMetrics, METRIC_KEYS as K1 } from '../scripts/lib/metrics.mjs';
import { METRIC_KEYS as K2, metricOf, bandsFor, rankBy, fmtMetric } from '../public/lib/metrics.js';

const rec = { sales: { house: { median: 1699000 }, unit: { median: 640000 } }, renting: { median: 630 },
  commute: { to: [{ id: 'monash', min: 50 }, { id: 'cbd', min: 35 }] }, transport: { train: [{ km: 1.4 }, { km: 0.2 }] },
  health: { nearestEd: { km: 0.8, medianStayMin: 314 } }, green: { openSpaceShare: 0.1213 }, noise: { mainRoadShare: 0.6, freewayShare: 0.5 },
  people: { weeklyIncome: 1267, medianAge: 33, rentedShare: 0.579 } };

describe('suburb metrics', () => {
  it('keeps both key lists in step', () => expect(K1).toEqual(K2));
  it('picks each figure', () => {
    const m = suburbMetrics(rec);
    expect(m).toEqual([1699000, 640000, 630, 35, 0.2, 0.8, 314, 0.12, 1, 1267, 33, 0.58, null, 50, null, null, null, null]);
  });
  it('drops impossible shares', () => {
    const m = suburbMetrics({ people: { rentedShare: 1.33 }, green: { openSpaceShare: -0.1 } });
    expect(m[7]).toBe(null); expect(m[11]).toBe(null);
  });
  it('gives null where a figure is missing', () => {
    expect(suburbMetrics({}).every((v) => v === null)).toBe(true);
    expect(suburbMetrics(null)).toBe(null);
  });
});

describe('bands and ranks', () => {
  const rows = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((v, i) => ({ name: `s${i}`, pop: 1000, m: [v] }));
  it('splits into five equal-count bands', () => {
    const { band } = bandsFor(rows, 'house');
    expect(rows.map((r) => band(metricOf(r, 'house')))).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(band(null)).toBe(0);
  });
  it('ranks prices cheapest first and income highest first', () => {
    expect(rankBy(rows, 'house')[0].name).toBe('s0');
    const inc = rows.map((r) => ({ ...r, m: Array(9).fill(null).concat(r.m) }));
    expect(rankBy(inc, 'income')[0].name).toBe('s9');
    expect(rankBy([{ m: [] }], 'house')).toEqual([]);
  });
  it('leaves out suburbs with almost no residents', () => {
    expect(metricOf({ pop: 5, m: [100] }, 'house')).toBe(null);
    expect(metricOf({ pop: 500, m: [100] }, 'house')).toBe(100);
  });
  it('formats figures', () => {
    expect(fmtMetric('house', 1699000)).toBe('$1.7m');
    expect(fmtMetric('house', 640000)).toBe('$640k');
    expect(fmtMetric('house', 6110000, true)).toBe('$611万');
    expect(fmtMetric('house', 763000, true)).toBe('$76.3万');
    expect(fmtMetric('edWait', 314, true)).toBe('5 小时 14 分');
    expect(fmtMetric('green', 0.12)).toBe('12%');
    expect(fmtMetric('rent', null)).toBe('');
  });
});
