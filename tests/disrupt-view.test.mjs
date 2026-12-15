import { describe, it, expect } from 'vitest';
import { segment, diagram } from '../public/lib/disrupt-view.js';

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
