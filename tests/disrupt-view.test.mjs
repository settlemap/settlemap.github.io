import { describe, it, expect } from 'vitest';
import { segment, diagram, lineNotices } from '../public/lib/disrupt-view.js';

const st = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((n, i) => [n, n, -37 - i * 0.01, 145]);
const path = Array.from({ length: 71 }, (_, k) => [145, -37 - k * 0.001]);

describe('disrupt view', () => {
  it('cuts the track between two stations, ends on the stations', () => {
    const s = segment(path, st, 2, 4);
    expect(s[0]).toEqual([145, -37.02]); expect(s.at(-1)).toEqual([145, -37.04]);
    expect(s.length).toBe(2 + 21);
  });
  it('draws a single station as a point pair', () => {
    expect(segment(path, st, 3, 3)).toEqual([[145, -37.03], [145, -37.03]]);
  });
  it('keeps the stretch, a station either side and the ends, with gaps', () => {
    const d = diagram(st, 3, 4);
    expect(d.map((x) => x.gap ? `…${x.gap}` : `${x.name}${x.hit ? '*' : ''}`)).toEqual(['A', '…1', 'C', 'D*', 'E*', 'F', '…1', 'H']);
  });
  it('shortens a long stretch to its first and last 3', () => {
    const many = Array.from({ length: 20 }, (_, i) => [`s${i}`, `s${i}`, 0, 0]);
    const d = diagram(many, 2, 17);
    expect(d.find((x) => x.gap === 10)).toMatchObject({ hit: true });
    expect(d.filter((x) => x.name && x.hit).length).toBe(6);
  });
  it('no gap when the stretch touches the end', () => {
    expect(diagram(st, 6, 7).map((x) => x.gap ?? x.name)).toEqual(['A', 4, 'F', 'G', 'H']);
  });
});

import { status } from '../public/lib/disrupt-view.js';
import { dailyHours } from '../scripts/lib/disruption.mjs';
describe('nightly works', () => {
  const x = { start: '2026-12-14T09:45:00Z', end: '2026-12-16T16:45:00Z', hours: dailyHours('7.45pm to last service each night, Monday 14 December to Wednesday 16 December') };
  // Melbourne is UTC+11 in December.
  const at = (local) => new Date(`${local}+11:00`);
  it('reads daily hours from PTV words', () => {
    expect(x.hours).toEqual({ from: 1185, to: null });
    expect(dailyHours('9pm to 4am each night')).toEqual({ from: 1260, to: 240 });
    expect(dailyHours('Until mid December')).toBeNull();
  });
  it('is not on during the day, starts tonight', () => {
    expect(status(x, at('2026-12-15T16:56:00'))).toMatchObject({ state: 'later', startsMin: 1185, lastNight: '2026-12-16', tonight: true });
  });
  it('is on in the evening and after midnight until last service', () => {
    expect(status(x, at('2026-12-15T21:00:00')).state).toBe('now');
    expect(status(x, at('2026-12-16T00:30:00')).state).toBe('now');
  });
  it('is over after the last night', () => {
    expect(status(x, at('2026-12-17T10:00:00')).state).toBe('off');
  });
  it('keeps plain windows as they are', () => {
    expect(status({ start: '2026-12-15T00:00:00Z', end: null }, new Date('2026-12-15T05:00:00Z')).state).toBe('now');
  });
});

describe('lineNotices', () => {
  const lines = { Upfield: { stations: [[0, 'Flinders Street'], [1, 'Coburg'], [2, 'Upfield']] } };
  const now = new Date('2026-12-16T02:00:00Z');
  const items = [
    { id: 'a', kind: 'buses', lines: ['train:Upfield'], spans: { Upfield: { a: 1, b: 2 } }, start: '2026-12-17T00:00:00Z' },
    { id: 'b', kind: 'buses', lines: ['train:Upfield'], spans: { Upfield: { a: 0, b: 1 } }, start: '2026-12-15T00:00:00Z' },
    { id: 'c', kind: 'station', lines: ['train:Upfield'], spans: {} },
    { id: 'd', kind: 'buses', lines: ['train:Upfield'], spans: {}, start: '2026-12-01T00:00:00Z', end: '2026-12-10T00:00:00Z' },
    { id: 'e', kind: 'buses', lines: ['train:Sunbury'], spans: {} },
  ];
  it('keeps this line only, on-now first, names the stretch', () => {
    const r = lineNotices(items, 'train:Upfield', lines, now);
    expect(r.map((o) => o.x.id)).toEqual(['b', 'a']);
    expect(r[0]).toMatchObject({ from: 'Flinders Street', to: 'Coburg' });
    expect(r[0].s.state).toBe('now');
  });
});
