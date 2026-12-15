import { describe, it, expect } from 'vitest';
import { beachSites } from '../scripts/lib/beach-vic.mjs';
import { beachRating, daysAgo } from '../public/lib/beach-rating.js';

describe('beach-vic', () => {
  it('groups samples by beach, newest first, in Melbourne time', () => {
    const rows = [
      { 'Site ID': 1, 'Sample datetime': 46364.5, 'Enterococci value (orgs/100 mL)': 10, 'Enterococci qualifier': '<' },
      { 'Site ID': 1, 'Sample datetime': 46370.25, 'Enterococci value (orgs/100 mL)': 620, 'Enterococci qualifier': '=' },
      { 'Site ID': 2, 'Sample datetime': 46370, 'Enterococci value (orgs/100 mL)': 'x' },
    ];
    const s = beachSites(rows, [{ site_ID: 1, site_name: 'A', latitude: -37.8, longitude: 144.9 }, { site_ID: 2, site_name: 'B', latitude: -38, longitude: 145 }]);
    expect(s).toEqual([{ id: 1, name: 'A', at: [-37.8, 144.9], s: [{ at: '2026-12-14T06:00', v: 620, q: '' }, { at: '2026-12-08T12:00', v: 10, q: '<' }] }]);
  });
  it('rates against the single and consecutive limits', () => {
    expect(beachRating([{ v: 620 }])).toBe('over');
    expect(beachRating([{ v: 300 }, { v: 250 }])).toBe('over');
    expect(beachRating([{ v: 300 }, { v: 40 }])).toBe('high');
    expect(beachRating([{ v: 10 }])).toBe('ok');
    expect(beachRating([])).toBeNull();
    expect(daysAgo('2026-12-10T08:00', Date.parse('2026-12-16T09:00'))).toBe(6);
  });
});
