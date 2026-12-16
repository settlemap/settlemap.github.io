import { describe, it, expect } from 'vitest';
import { slugs, percentile, crashAnswer, planningAnswers, rentAnswer } from '../scripts/lib/suburbs.mjs';

describe('suburb records', () => {
  it('makes slugs, adding the postcode only to repeated names', () => {
    expect(slugs([{ name: "St Kilda East" }, { name: 'Bellfield', postcode: '3081' }, { name: 'Bellfield', postcode: '3381' }, { name: "O'Connor" }]))
      .toEqual(['st-kilda-east', 'bellfield-3081', 'bellfield-3381', 'oconnor']);
  });
  it('gives the share of suburbs with a lower rate', () => {
    expect(percentile(50, [10, 20, 50, 80, null])).toBe(50);
    expect(percentile(null, [1, 2])).toBeNull();
  });
  it('counts fatal and serious crashes within 500 m only', () => {
    const at = [-37.8, 145.0];
    const pts = [[-37.8, 145.001, 2, 2024, 'VIC'], [-37.8, 145.0005, 1, 2023, 'VIC'], [-37.81, 145.0, 2, 2024, 'VIC']];
    const r = crashAnswer(at, pts, '2022–2026');
    expect([r.status, r.fatal, r.serious, r.points[0][2]]).toEqual(['some', 1, 1, 'fatal']);
    expect(r.byYear).toEqual([{ year: 2023, fatal: 1, serious: 0 }, { year: 2024, fatal: 0, serious: 1 }]);
  });
  it('reads flood, bushfire and planning flags from the lookups', () => {
    const r = planningAnswers({ overlays: [{ scheme: 'LSIO', code: 'LSIO' }, { scheme: 'MAEO', code: 'MAEO2' }], zones: ['GRZ1'], bpa: true });
    expect(r.bushfire.status).toBe('in');
    expect(r.flood).toMatchObject({ status: 'in', overlays: ['LSIO'] });
    expect(r.planning.items.find((x) => x.key === 'MAEO')).toEqual({ key: 'MAEO', status: 'in', code: 'MAEO2' });
    expect(planningAnswers(null).flood.status).toBe('nodata');
  });
  it('turns the rent change percent into a fraction', () => {
    expect(rentAnswer({ f1: [507], f2: [630], h3: [667], all: [630, 5, 2546] }, 'Jun 2026')).toMatchObject({ median: 630, change: 0.05, n: 2546 });
    expect(rentAnswer(null)).toBeNull();
  });
});

import { quarterOf, vicRents } from '../scripts/lib/rents.mjs';
import { rentAnswer as rentA2, crimeAnswer as crimeA2, rentRow } from '../scripts/lib/suburbs.mjs';
it('quarterOf maps sheet headers to quarters', () => {
  expect(quarterOf('Jun 2026')).toBe('2026-Q2');
  expect(quarterOf('Mar 2000')).toBe('2000-Q1');
  expect(quarterOf('Count')).toBe(null);
});
it('vicRents keeps every quarter as history, per suburb in a joined row', () => {
  const rows = [[], ['All properties', null, 'Mar 2025', 'Mar 2025', 'Jun 2025', 'Jun 2025'], [null, null, 'Count', 'Median', 'Count', 'Median'],
    ['Inner', 'Albert Park-Middle Park', 10, '-', 12, 520]];
  const { rents } = vicRents({ 'All properties': rows });
  expect(rents['middle park'].hist.all).toEqual([['2025-Q2', 520]]);
  const a = rentA2({ ...rents['albert park'], all: [500, null, 10] }, 'Jun 2025');
  expect(a.history).toEqual([{ period: '2025-Q2', median: 520 }]);
  expect(a.historyByType['3house']).toEqual([]);
});
it('crime history: totals every year, rate only for the latest', () => {
  const c = crimeA2({ rate: 50, band: 3, total: 9, trend: [7, 8, 9] }, [10, 50, 90], { labels: ['2024', '2025', '2026'] });
  expect(c.history).toEqual([{ year: '2024', total: 7, rate: null }, { year: '2025', total: 8, rate: null }, { year: '2026', total: 9, rate: 50 }]);
});

it('crime byType history per year, null without per-type data', () => {
  const s = { rate: 50, band: 3, total: 9, trend: [7, 9], typeRate: { theft: 10 }, groups: { theft: 4 }, groupTrend: { theft: [3, 4] } };
  expect(crimeA2(s, [50], { labels: ['2025', '2026'] }).byType[0].history).toEqual([{ year: '2025', count: 3 }, { year: '2026', count: 4 }]);
  expect(crimeA2({ ...s, groupTrend: undefined }, [50], { labels: ['2025', '2026'] }).byType[0].history).toBe(null);
});
import { peopleBaseline } from '../scripts/lib/suburbs.mjs';
it('baseline is the population-weighted median', () => {
  const b = peopleBaseline([{ people: 100, medianAge: 30, languages: [{ code: '7104', share: 0.2 }] }, { people: 300, medianAge: 40, languages: [] }, null]);
  expect(b.medianAge).toBe(40);
  expect(b.people).toBe(400);
  expect(b.langShareFloor['7104']).toBe(0.05);
});

import { otherEds, nearestEd, childrensEd } from '../scripts/lib/suburbs.mjs';
it('otherEds lists the next emergency departments after the nearest', () => {
  const H = [{ n: 'A', st: 'VIC', at: [-37.8, 145] }, { n: 'B', st: 'VIC', at: [-37.9, 145] }, { n: 'C', st: 'VIC', at: [-38, 145] }, { n: 'D', st: 'NSW', at: [-37.8, 145] }];
  expect(otherEds([-37.8, 145], H).map((x) => x.name)).toEqual(['B', 'C']);
});
it('specialist EDs are skipped and children\'s hospitals flagged', () => {
  const H = [{ n: 'Mercy Hospital for Women', st: 'VIC', at: [-37.8, 145] }, { n: 'Royal Children\'s Hospital', st: 'VIC', at: [-37.81, 145] }, { n: 'B', st: 'VIC', at: [-37.9, 145] }];
  expect(nearestEd([-37.8, 145], H).name).toBe('B');
  expect(childrensEd([-37.8, 145], H).name).toBe('Royal Children\'s Hospital');
});

describe('crime where too few people live to rank', () => {
  it('keeps the recorded counts instead of saying there is no data', () => {
    const r = crimeA2({ total: 6, prev: 5, trend: [2, 6], rate: null }, [], { periodEnd: '2026-06', labels: ['2025', '2026'] });
    expect(r).toMatchObject({ status: 'nodata', small: true, total: 6, prev: 5, trendYears: ['2025', '2026'] });
    expect(crimeA2({ rate: null }, [], {})).toEqual({ status: 'nodata', source: 'csa-vic' });
  });
});

describe('rentRow', () => {
  const rows = { newtown: { area: 'Geelong', all: [400] }, carlton: { all: [500] } };
  it('matches a bracketed name only when the bracket names the report area', () => {
    expect(rentRow(rows, 'carlton')).toBe(rows.carlton);
    expect(rentRow(rows, 'newtown (greater geelong)')).toBe(rows.newtown);
    expect(rentRow(rows, 'newtown (golden plains)')).toBe(null);
    expect(rentRow(null, 'x')).toBe(null);
  });
});
