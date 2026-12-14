import { describe, it, expect } from 'vitest';
import { reverseScan, bestFrom, nearPairs, walkSecs, kmBetween } from '../scripts/lib/reach.mjs';

const h = (x) => Math.round(x * 3600);
const sortDesc = (c) => c.sort((a, b) => b[0] - a[0]);

describe('reverseScan', () => {
  // Stops: 0 home stop, 1 interchange, 2 next to the destination. Trips: 10 (0 -> 1), 20 (1 -> 2), 30 (0 -> 2, too late).
  const conns = sortDesc([
    [h(8), h(8.25), 0, 1, 10],
    [h(8.3), h(8.75), 1, 2, 20],
    [h(8.5), h(9.2), 0, 2, 30],
  ]);
  const targets = new Map([[2, 120]]);
  it('finds the latest way to arrive in time, with a change', () => {
    const s = reverseScan(conns, targets, new Map(), h(9));
    expect(s.latest.get(0)).toBe(h(8));
    expect(s.first.get(0)).toBe(10);
    expect(s.legs.get(0)).toBe(2);
    expect(s.latest.get(1)).toBe(h(8.3));
  });
  it('needs time to change', () => {
    const tight = sortDesc([[h(8), h(8.3), 0, 1, 10], [h(8.3), h(8.75), 1, 2, 20]]);
    expect(reverseScan(tight, targets, new Map(), h(9)).latest.has(0)).toBe(false);
  });
  it('walks between nearby stops', () => {
    const foot = new Map([[0, [[5, 300]]], [5, [[0, 300]]]]);
    const s = reverseScan(conns, targets, foot, h(9));
    expect(s.latest.get(5)).toBe(h(8) - 300);
  });
  it('picks the stop near home that lets you leave latest', () => {
    const s = reverseScan(conns, targets, new Map(), h(9));
    expect(bestFrom([[0, 600], [1, 900]], s)).toMatchObject({ stop: 1, leave: h(8.3) - 900, trip: 20, legs: 1 });
    expect(bestFrom([[7, 60]], s)).toBe(null);
  });
});

describe('walking helpers', () => {
  it('measures and pairs nearby points', () => {
    expect(kmBetween([-37.8, 145], [-37.8, 145.01])).toBeCloseTo(0.88, 1);
    expect(walkSecs(1)).toBe(975);
    const pairs = nearPairs([[-37.8, 145], [-37.8, 145.002], [-37.9, 145]], 0.3);
    expect(pairs.map((p) => p.slice(0, 2))).toEqual([[0, 1]]);
  });
});
