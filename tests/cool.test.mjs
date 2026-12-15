import { describe, it, expect } from 'vitest';
import { coolKind, centroid } from '../scripts/lib/cool.mjs';

describe('coolKind', () => {
  it('keeps libraries, swimming centres and water parks, not private ones', () => {
    expect(coolKind({ amenity: 'library' })).toBe('library');
    expect(coolKind({ leisure: 'sports_centre', sport: 'swimming;fitness' })).toBe('pool');
    expect(coolKind({ leisure: 'sports_centre', sport: 'tennis' })).toBe(null);
    expect(coolKind({ amenity: 'library', name: 'Coburg Station Book Fridge' })).toBe(null);
    expect(coolKind({ amenity: 'library', name: 'Kirrip biik Park Free mini library' })).toBe(null);
    expect(coolKind({ amenity: 'library', name: 'Coburg Library' })).toBe('library');
    expect(coolKind({ leisure: 'water_park', access: 'private' })).toBe(null);
    expect(coolKind({ amenity: 'library', name: '1 John Street Little Library' })).toBe(null);
    expect(coolKind({ leisure: 'sports_centre', sport: 'swimming', name: 'Elite Swimming School' })).toBe(null);
  });
});
describe('centroid', () => {
  it('handles points and polygons', () => {
    expect(centroid({ type: 'Point', coordinates: [145, -37.8] })).toEqual([-37.8, 145]);
    expect(centroid({ type: 'Polygon', coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]] })).toEqual([1, 1]);
  });
});
