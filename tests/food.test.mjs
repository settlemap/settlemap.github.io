import { describe, it, expect } from 'vitest';
import { parsePlaces, foodAnswer } from '../scripts/lib/food.mjs';

const pt = (lng, lat, properties) => ({ geometry: { type: 'Point', coordinates: [lng, lat] }, properties });
describe('food', () => {
  it('keeps named public places and folds node/building twins', () => {
    const p = parsePlaces([
      pt(145, -37.74, { amenity: 'cafe', name: 'Bean', cuisine: 'coffee_shop;cake' }),
      { geometry: { type: 'Polygon', coordinates: [[[145, -37.74], [145.0001, -37.74], [145, -37.7401], [145, -37.74]]] }, properties: { amenity: 'cafe', name: 'Bean' } },
      pt(145, -37.74, { amenity: 'cafe' }),
      pt(145, -37.74, { leisure: 'swimming_pool', name: 'Home pool', access: 'private' }),
      pt(145, -37.741, { amenity: 'cinema', name: 'Pictures' }),
      pt(145, -37.741, { amenity: 'bench', name: 'Seat' }),
    ]);
    expect(p).toEqual([['Bean', 'eat', 'cafe', 'coffee shop', -37.74, 145], ['Pictures', 'fun', 'cinema', '', -37.741, 145]]);
  });
  it('lists the nearest within the radius', () => {
    const r = foodAnswer([-37.74, 145], [['Bean', 'eat', 'cafe', 'coffee shop', -37.741, 145], ['Far', 'eat', 'pub', '', -37.9, 145]]);
    expect(r.eat).toEqual([{ name: 'Bean', kind: 'cafe', cuisine: 'coffee shop', km: 0.1, at: [-37.741, 145] }]);
    expect(r.counts).toEqual({ eat: 1, fun: 0 });
  });
});
