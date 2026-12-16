import { describe, it, expect } from 'vitest';
import { GROUPS, best, idsFromQuery, MAX } from '../public/lib/compare.js';

describe('best', () => {
  it('marks the lowest or highest, ties included', () => {
    expect(best([3, 1, 1, 5], 'low')).toEqual([1, 2]);
    expect(best([3, 1, 5], 'high')).toEqual([2]);
  });
  it('marks nothing without a direction, with one value, or when all tie', () => {
    expect(best([3, 1], null)).toEqual([]);
    expect(best([3, null], 'low')).toEqual([]);
    expect(best([2, 2], 'low')).toEqual([]);
  });
  it('yes/no facts: "out" is best only when some are in', () => {
    expect(best(['in', 'out', 'out'], 'out')).toEqual([1, 2]);
    expect(best(['out', 'out'], 'out')).toEqual([]);
  });
});

describe('idsFromQuery', () => {
  it('cleans, de-duplicates and caps', () => {
    expect(idsFromQuery('?s=Brunswick,coburg,,brunswick,<x>')).toEqual(['brunswick', 'coburg']);
    expect(idsFromQuery('?s=a,b,c,d,e,f,g')).toHaveLength(MAX);
    expect(idsFromQuery('')).toEqual([]);
  });
});

describe('rows read a real-shaped record', () => {
  const rec = { answers: { crime: { rate: 87.8, percentile: 84, total: 2185, prev: 2629 }, crashes: { fatal: 0, serious: 6 }, bushfire: { status: 'out' }, flood: { status: 'in' } },
    renting: { median: 640 }, sales: { house: { median: 1316000 } }, people: { people: 24896, rentedShare: 0.481, seifa: 10 },
    transport: { commute: { minutes: 24 }, train: [{ km: 0.6 }], tram: { stops: 33 } }, schools: { near: [1, 2] }, health: { nearestEd: { km: 4.1, medianStayMin: 253 } } };
  const v = Object.fromEntries(GROUPS.flatMap(([, rows]) => rows).map((r) => [r.k, r.get(rec)]));
  it('reads each figure', () => {
    expect(v).toMatchObject({ crimeRate: 87.8, crimeChange: -16.9, crashes: 6, flood: 'in', rent: 640, renters: 48.1, commute: 24, train: 0.6, schools: 2, edWait: 253 });
    expect(v.unit).toBeNull(); expect(v.bus).toBeNull();
  });
});

import { worst, differs, standouts } from '../public/lib/compare.js';
describe('worst / differs / standouts', () => {
  it('marks the worst only with three or more values', () => {
    expect(worst([1, 2], 'low')).toEqual([]);
    expect(worst([1, 2, 3], 'low')).toEqual([2]);
    expect(worst(['in', 'out', 'out'], 'out')).toEqual([0]);
    expect(worst([1, 2, 3], null)).toEqual([]);
  });
  it('tells whether a row differs', () => {
    expect(differs([1, 1, 1])).toBe(false);
    expect(differs([1, 2])).toBe(true);
    expect(differs([1, null])).toBe(true);
    expect(differs([null, null])).toBe(false);
  });
  it('lists wins and flags per suburb, largest margins first', () => {
    const rec = (rate, rent, pct) => ({ answers: { crime: { rate, percentile: pct } }, renting: { median: rent } });
    const s = standouts([rec(20, 500, 10), rec(100, 400, 90), rec(60, 450, 50)]);
    expect(s[0].wins.map((w) => w.k)).toContain('crimeRate');
    expect(s[1].wins.map((w) => w.k)).toContain('rent');
    expect(s[1].flags.map((f) => f.k)).toContain('crimeRate');
    expect(s[0].flags.map((f) => f.k)).toContain('rent');
    expect(s[2].wins).toEqual([]);
  });
});

import { areaKm2, markable, BIG_KM2 } from '../public/lib/compare.js';
describe('area and big suburbs', () => {
  const sq = (d) => ({ type: 'Polygon', coordinates: [[[145, -37], [145 + d, -37], [145 + d, -37 + d], [145, -37 + d], [145, -37]]] });
  it('measures an outline in km²', () => {
    expect(areaKm2(sq(0.01))).toBeGreaterThan(0.9); expect(areaKm2(sq(0.01))).toBeLessThan(1.1);
    expect(areaKm2(null)).toBe(null);
  });
  it('does not rank centre-based figures of big suburbs', () => {
    const row = { get: (r) => r.v, centre: true };
    expect(markable([{ v: 1, outline: sq(0.01) }, { v: 2, outline: sq(0.05) }], row)).toEqual([1, null]);
    expect(markable([{ v: 2, outline: sq(0.05) }], { get: (r) => r.v })).toEqual([2]);
    expect(BIG_KM2).toBe(10);
  });
});

import { shareRows } from '../public/lib/compare.js';
describe('shareRows', () => {
  it('keeps the asked-about rows that have values, with the best marked', () => {
    const rec = (rate, rent) => ({ answers: { crime: { rate } }, renting: { median: rent } });
    const r = shareRows([rec(20, 500), rec(30, 450)]);
    expect(r.map((x) => x.k)).toEqual(['crimeRate', 'rent']);
    expect(r[0].best).toEqual([0]); expect(r[1].best).toEqual([1]);
  });
});

describe('council rows', () => {
  const rows = Object.fromEntries(GROUPS.find(([g]) => g === 'council')[1].map((r) => [r.k, r]));
  const cx = { rents: { councils: { darebin: { all: { now: 590 } } }, affordable: { councils: { darebin: { pct: 2.1 } } } }, waste: { councils: { darebin: { kg: 151, diverted: 52.3 } } }, pokies: { councils: { darebin: { exp: true, perAdult: 634 }, nillumbik: { exp: false } } } };
  const dar = { civic: { council: 'Darebin City' } };
  it('reads the suburb\'s council figures', () => {
    expect([rows.coRent, rows.coAff, rows.coPokies, rows.coKg, rows.coDiv].map((r) => r.get(dar, { cx }))).toEqual([590, 2.1, 634, 151, 52.3]);
  });
  it('counts a council without machines as no loss, and unknown as blank', () => {
    expect(rows.coPokies.get({ civic: { council: 'Nillumbik Shire' } }, { cx })).toBe(0);
    expect(rows.coRent.get({ civic: { council: 'Nowhere' } }, { cx })).toBeNull();
    expect(rows.coRent.get(dar, {})).toBeNull();
  });
});
