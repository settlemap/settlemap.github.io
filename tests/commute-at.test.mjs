import { describe, it, expect } from 'vitest';
import { nearestCell, decode, leaveAt, geocodeUrl, places } from '../public/lib/commute-at.js';

describe('commute-at', () => {
  it('finds the nearest grid point, or none when too far', () => {
    const cells = [[-37.8, 144.9], [-37.8, 145.0]];
    expect(nearestCell(cells, [-37.8, 144.99]).i).toBe(1);
    expect(nearestCell(cells, [-36, 144])).toBeNull();
  });
  it('decodes a flat list into suburb times', () => {
    const m = decode([1, 35, 2, 0, 0, 12, 0, 1], { subs: ['a', 'b'], routes: ['bus|903', 'walk|'] });
    expect(m.get('b')).toEqual({ min: 35, leave: '08:25', kind: 'bus', route: '903', legs: 2 });
    expect(m.get('a').kind).toBe('walk');
  });
  it('leave time counts back from the file\'s arrival time', () => { expect(decode([0, 30, 1, 0], { subs: ['a'], routes: ['bus|1'], arriveBy: '07:00' }).get('a').leave).toBe('06:30'); });
  it('leave time pads hours and minutes', () => { expect(leaveAt(61)).toBe('07:59'); expect(leaveAt(0)).toBe('09:00'); });
  it('builds a bounded Victorian search and reads answers', () => {
    expect(geocodeUrl('1 Main St')).toMatch(/bounded=1.*accept-language=en/);
    expect(places([{ display_name: 'A, B, C, D', lat: '-37.8', lon: '145' }, { lat: 'x', lon: 1 }])).toEqual([{ name: 'A, B', at: [-37.8, 145] }]);
    expect(places([{ name: '', address: { house_number: '10', road: 'Station St', suburb: 'Box Hill' }, lat: 1, lon: 2 }])[0].name).toBe('10 Station St, Box Hill');
    expect(places([{ name: 'Box Hill Hospital', address: { road: 'Nelson Rd', suburb: 'Box Hill' }, lat: 1, lon: 2 }])[0].name).toBe('Box Hill Hospital, Box Hill');
  });
});
import { reverseUrl } from '../public/lib/commute-at.js';
describe('reverseUrl', () => {
  it('asks for the street address at a point', () => {
    expect(reverseUrl([-37.8, 145.123456789])).toBe('https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=-37.800000&lon=145.123457&zoom=18&addressdetails=1&accept-language=en');
  });
});
