import { describe, it, expect } from 'vitest';
import { parseCfa, cfaDate } from '../scripts/lib/cfa.mjs';
import { epaSites } from '../scripts/lib/epa-air.mjs';

const item = (title, bans, ratings) => `<item><title>${title}</title><description>&lt;p&gt;Today is a day of Total Fire Ban.&lt;/p&gt;&lt;p&gt;${bans}&lt;/p&gt;&lt;p&gt;Fire Danger Ratings&lt;br/&gt;Bureau of Meteorology forecast issued at: Tuesday, 15 December 2026 05:30 AM&lt;/p&gt;&lt;p&gt;${ratings}&lt;/p&gt;</description></item>`;

describe('parseCfa', () => {
  it('reads each day\'s bans and ratings per district', () => {
    const xml = `<rss><channel>${item('Tuesday, 15 December 2026', 'Central: YES - TOTAL FIRE BAN IN FORCE&lt;br&gt;West and South Gippsland: NO - RESTRICTIONS MAY APPLY&lt;br&gt;', 'Central: EXTREME&lt;br&gt;West and South Gippsland: High&lt;br&gt;')}</channel></rss>`;
    expect(parseCfa(xml)).toEqual([{ date: '2026-12-15', tfb: { CENTRAL: true, 'WEST AND SOUTH GIPPSLAND': false }, fdr: { CENTRAL: 'EXTREME', 'WEST AND SOUTH GIPPSLAND': 'HIGH' } }]);
  });
  it('reads the date and skips broken items', () => {
    expect(cfaDate('Wednesday, 6 January 2027')).toBe('2027-01-06');
    expect(parseCfa('<item><title>soon</title><description>x</description></item>')).toEqual([]);
  });
});

describe('epaSites', () => {
  const rec = (coords, name = 'PM2.5') => ({ siteID: 'a', siteName: ' Alphington ', geometry: { type: 'Point', coordinates: coords },
    siteHealthAdvices: [{ healthParameter: name, averageValue: 9, healthAdvice: 'Good', healthAdviceColor: '#42A93C', until: '2026-12-15T03:00:00Z' }],
    parameters: [{ name, timeSeriesReadings: [{ timeSeriesName: '1HR_AV', readings: [{ averageValue: 7.04, until: '2026-12-15T02:00:00Z' }, { averageValue: 9, until: '2026-12-15T03:00:00Z' }] }, { timeSeriesName: '24HR_AV', readings: [{ averageValue: 6, until: '2026-12-15T03:00:00Z' }] }] }] });
  it('keeps the latest PM2.5 and the advice, with lat-lng either way round', () => {
    const want = { id: 'a', name: 'Alphington', at: [-37.78, 145.023], pm1h: 9, pm24h: 6, advice: 'Good', color: '#42A93C', until: '2026-12-15T03:00:00Z' };
    expect(epaSites({ records: [rec([-37.78, 145.023])] })).toEqual([want]);
    expect(epaSites({ records: [rec([145.023, -37.78])] })).toEqual([want]);
  });
  it('skips sites without PM2.5 or a place', () => {
    expect(epaSites({ records: [rec([-37.78, 145.023], 'O3'), rec([0, 0])] })).toEqual([]);
  });
});
