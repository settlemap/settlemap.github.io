import { describe, it, expect } from 'vitest';
import { runFinder, finderRows, FINDER_DEFAULT } from '../public/lib/finder.js';

const rows = [
  { id: 'a', crimePct: 10, rent: { '2br': 450 }, bpa: false, flood: false, schoolKm: 1, edKm: 4 },
  { id: 'b', crimePct: 40, rent: { '2br': 650 }, bpa: true, flood: false, schoolKm: 3, edKm: 12 },
  { id: 'c', crimePct: 20, rent: null, bpa: false, flood: true, schoolKm: 0.5, edKm: 8 },
  { id: 'd', crimePct: 80, rent: { '2br': 380 }, bpa: null, flood: null, schoolKm: null, edKm: null },
];
const q = (o) => ({ ...FINDER_DEFAULT, ...o });

describe('runFinder', () => {
  it('with no filter keeps everything, safest first', () => {
    expect(runFinder(rows, q({})).found.map((r) => r.id)).toEqual(['a', 'c', 'b', 'd']);
  });
  it('applies crime, rent and hazard filters together', () => {
    expect(runFinder(rows, q({ safer: 50, rent: 500, noFire: true, noFlood: true })).found.map((r) => r.id)).toEqual(['a']);
  });
  it('counts rows left out only for missing data', () => {
    const r = runFinder(rows, q({ rent: 700 }));
    expect(r.found.map((x) => x.id)).toEqual(['a', 'b', 'd']);
    expect(r.missing).toBe(1);
  });
  it('names the filter that would let in the most if dropped', () => {
    const r = runFinder(rows, q({ safer: 50, noFlood: true }));
    expect(r.found.map((x) => x.id)).toEqual(['a', 'b']);
    expect(r.loosen).toEqual({ key: 'noFlood', n: 1 });
  });
  it('filters on school and ED distance', () => {
    expect(runFinder(rows, q({ school: 2, ed: 10 })).found.map((r) => r.id)).toEqual(['a', 'c']);
  });
});
describe('finderRows', () => {
  it('reads the array rows the build writes', () => {
    expect(finderRows([['vic/preston', 93, { '1br': 450 }, false, false, 0.4, 4.7, false]])[0]).toMatchObject({ id: 'vic/preston', crimePct: 93, schoolKm: 0.4, edKm: 4.7, hub: false });
  });
  it('reads the fields/rows form', () => {
    expect(finderRows({ fields: ['id', 'crimePct'], rows: [['x', 5]] })).toEqual([{ id: 'x', crimePct: 5 }]);
  });
});
import { finderToParam, finderFromParam } from '../public/lib/finder.js';
describe('finder in the address', () => {
  it('round-trips every filter', () => {
    const q = { ...FINDER_DEFAULT, safer: 75, bed: '3h', rent: 600, noFire: true, noFlood: true, school: 2, ed: 10 };
    expect(finderToParam(q)).toBe('safer75,3h600,fire,flood,school2,ed10');
    expect(finderFromParam(finderToParam(q))).toEqual(q);
  });
  it('ignores values that are not offered', () => {
    expect(finderFromParam('safer99,2br123,school7,<x>')).toEqual(FINDER_DEFAULT);
  });
});
