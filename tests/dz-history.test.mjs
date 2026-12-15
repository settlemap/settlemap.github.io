import { describe, it, expect } from 'vitest';
import { record } from '../scripts/lib/dz-history.mjs';

const T = (s) => Date.parse(s);
describe('dz-history', () => {
  it('keeps first and last seen, and drops old notices', () => {
    let h = record(null, [{ id: 'a', lines: ['train:Lilydale'], kind: 'bus', title: 'x', start: '2026-12-16T09:00:00Z', end: '2026-12-17T16:00:00Z' }], T('2026-12-16T10:00:00Z'));
    h = record(h, [], T('2026-12-16T11:00:00Z'));
    h = record(h, [{ id: 'a', lines: ['train:Lilydale'], kind: 'bus', title: 'x', start: '2026-12-16T09:00:00Z' }], T('2026-12-16T12:00:00Z'));
    expect(h.items.a.seen0).toBe('2026-12-16T10:00:00.000Z');
    expect(h.items.a.seen1).toBe('2026-12-16T12:00:00.000Z');
    expect(h.since).toBe('2026-12-16T10:00:00.000Z');
    expect(record(h, [], T('2028-02-01T00:00:00Z')).items.a).toBeUndefined();
  });
});

import { lineHours, intervals, melbAt } from '../scripts/lib/dz-history.mjs';
describe('lineHours', () => {
  it('converts Melbourne time through daylight saving', () => {
    expect(new Date(melbAt('2026-12-16', 19 * 60 + 45)).toISOString()).toBe('2026-12-16T08:45:00.000Z'); // AEDT +11
    expect(new Date(melbAt('2026-07-01', 0)).toISOString()).toBe('2026-06-30T14:00:00.000Z'); // AEST +10
  });
  it('counts each night\'s hours for nightly works, last service as 1 am', () => {
    const x = { s: '2026-12-14T08:45:00Z', e: '2026-12-16T14:00:00Z', h: { from: 1185, to: null }, seen1: '2026-12-16T14:00:00Z' };
    expect(intervals(x).map(([f, t]) => (t - f) / 36e5)).toEqual([5.25, 5.25, 5.25]);
  });
  it('merges overlaps, counts only the past and only from when records began', () => {
    const h = { since: '2026-12-14T00:00:00Z', items: {
      a: { l: ['train:Lilydale'], k: 'bus', s: '2026-12-14T00:00:00Z', e: '2026-12-14T06:00:00Z', seen1: '2026-12-14T06:00:00Z' },
      b: { l: ['train:Lilydale'], k: 'stop', s: '2026-12-14T03:00:00Z', e: '2026-12-14T09:00:00Z', seen1: '2026-12-14T09:00:00Z' },
      c: { l: ['train:Lilydale'], k: 'bus', s: '2026-12-15T22:00:00Z', e: '2026-12-16T10:00:00Z', seen1: '2026-12-16T00:00:00Z' },
      d: { l: ['train:Lilydale'], k: 'delay', s: '2026-12-14T00:00:00Z', e: '2026-12-15T00:00:00Z', seen1: 'x' },
    } };
    const r = lineHours(h, { now: Date.parse('2026-12-16T00:00:00Z') });
    expect(r.lines['train:Lilydale']).toEqual({ h: 11, n: 3 });
  });
});
