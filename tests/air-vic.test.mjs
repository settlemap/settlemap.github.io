import { describe, it, expect } from 'vitest';
import { parseSites, pm25Year, airAnswer } from '../scripts/lib/air-vic.mjs';

describe('air-vic', () => {
  it('reads the site table from the metadata sheet', () => {
    const meta = [['x'], ['location_id', 'location_name', 'latitude', 'longitude'], [720, 'Alphington', -37.7784081, 145.0306], [], ['Part E']];
    expect(parseSites(meta)).toEqual([{ id: 720, name: 'Alphington', at: [-37.77841, 145.0306] }]);
  });
  it('averages full days and counts days over the limit', () => {
    const rows = [['datetime_AEST', 'SBPM25']];
    for (let d = 0; d < 210; d++) for (let h = 0; h < 24; h++) rows.push([`2025-${String(1 + Math.floor(d / 28)).padStart(2, '0')}-${String(1 + (d % 28)).padStart(2, '0')} ${h}:00`, d === 0 ? 30 : 5]);
    rows.push(['2025-12-31 00:00', 999]); // a day with one hour is not a day
    expect(pm25Year(rows)).toEqual({ mean: 5.1, days: 210, daysOver: 1 });
    expect(pm25Year([['datetime_AEST', 'PM10']])).toBeNull();
  });
  it('gives the nearest site within 25 km', () => {
    const air = { year: 2025, sites: [{ name: 'Alphington', at: [-37.778, 145.03], pm25: { mean: 7.3 } }] };
    expect(airAnswer([-37.74, 145.0], air)).toMatchObject({ name: 'Alphington', pm25: { mean: 7.3 }, year: 2025 });
    expect(airAnswer([-36.0, 146.0], air)).toBeNull();
  });
});
