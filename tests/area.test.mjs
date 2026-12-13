import { describe, it, expect } from 'vitest';
import { inPolygon, samplePoints, gridIndex, shareNear, shareInside, nearestLine, lineDist } from '../scripts/lib/area.mjs';

// A 1 km square near Melbourne (about 0.0113° lng by 0.009° lat).
const sq = (x, y, w = 0.0113, h = 0.009) => ({ type: 'Polygon', coordinates: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]] });
describe('area', () => {
  it('respects holes', () => {
    const g = { type: 'Polygon', coordinates: [sq(0, 0, 10, 10).coordinates[0], sq(4, 4, 2, 2).coordinates[0]] };
    expect(inPolygon([1, 1], g)).toBe(true);
    expect(inPolygon([5, 5], g)).toBe(false);
  });
  it('samples about one point per hectare', () => {
    expect(samplePoints(sq(145, -37.8))).toHaveLength(100);
  });
  it('measures shares near a line and inside parks', () => {
    const pts = samplePoints(sq(145, -37.8));
    const road = gridIndex([{ name: 'Edge Rd', geometry: { type: 'LineString', coordinates: [[145, -37.8], [145, -37.791]] } }]);
    expect(shareNear(pts, road, 200)).toBe(0.2); // two of ten columns lie within 200 m
    expect(shareInside(pts, gridIndex([{ geometry: sq(145, -37.8, 0.00565, 0.009) }]))).toBe(0.5);
    expect(nearestLine([145.0113, -37.7955], road)).toEqual({ name: 'Edge Rd', km: 1 });
  });
  it('measures distance to a segment', () => {
    expect(Math.round(lineDist([145, -37.8], { type: 'LineString', coordinates: [[145.01, -37.81], [145.01, -37.79]] }))).toBe(880);
  });
});
