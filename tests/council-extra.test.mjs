import { describe, it, expect } from 'vitest';
import { lgaRents, lgaAffordable, lgaKey, wasteByCouncil, rssHeadlines, places } from '../scripts/lib/council-extra.mjs';

describe('lgaRents', () => {
  const q = ['Jun 2025', 'Jun 2025', 'Sep 2025', 'Sep 2025', 'Dec 2025', 'Dec 2025', 'Mar 2026', 'Mar 2026', 'Jun 2026', 'Jun 2026'];
  const rows = [['Quarterly median rents by Local Government Area'], ['All properties', null, ...q], [null, null, ...Array(5).fill(['Count', 'Median']).flat()],
    ['Metro', 'Darebin', 100, 500, 1, 1, 1, 1, 1, 1, 120, 560], [null, "Mornington Penin'a", 5, 400, 1, 1, 1, 1, 1, 1, 6, '-'],
    [null, 'Group Total', 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], ['METRO NON-METRO', 'Victoria', 9, 450, 1, 1, 1, 1, 1, 1, 9, 520]];
  const r = lgaRents({ 'All properties': rows, Notes: [] });
  it('reads the newest quarter and the one a year before', () => {
    expect(r.period).toBe('Jun 2026');
    expect(r.councils.darebin).toEqual({ name: 'Darebin', all: { now: 560, count: 120, ago: 500 } });
    expect(r.state.all.now).toBe(520);
  });
  it('skips suppressed values and totals', () => {
    expect(r.councils[lgaKey("Mornington Penin'a")]).toBeUndefined();
    expect(Object.keys(r.councils)).toEqual(['darebin']);
  });
  it('maps the shortened name', () => expect(lgaKey("Mornington Penin'a")).toBe('mornington peninsula'));
});

describe('wasteByCouncil', () => {
  const row = (fy, c, g, rc, o, p) => ({ financial_year: fy, council: c, Population: p, garbage_collected_total_tonnes: g, kerbside_recycling_total_collected_tonnes: rc,
    kerbside_organics_collected_tonnes: o, kerbside_organics_premises_residential: o ? 10 : 0, kerbside_organics_bin_frequency: 'Fortnightly', kerbside_organics_fogo_included: 'Yes',
    garbage_service_frequency: 'Weekly', kerbside_recycling_service_frequency: 'Fortnightly' });
  const years = ['2018-2019', '2019-2020', '2020-2021', '2021-2022', '2022-2023', '2023-2024'];
  const rows = years.flatMap((y, i) => [row(y, 'Darebin City Council', 100, i === 0 ? 50 : 60, i === 0 ? 0 : 40, 1000), row(y, 'Alpine Shire Council', 50, 50, 0, 500)]);
  const w = wasteByCouncil(rows);
  it('uses the newest year and five years before', () => { expect(w.fy).toBe('2023-2024'); expect(w.back).toBe('2018-2019'); });
  it('works out rubbish per person and the diverted share', () => {
    expect(w.councils.darebin).toMatchObject({ kg: 100, diverted: 50, divertedAgo: 33.3, fogo: true, freq: { waste: 'Weekly', recycle: 'Fortnightly', organics: 'Fortnightly', glass: null } });
    expect(w.councils.alpine.freq.organics).toBeNull();
    expect(w.state).toEqual({ kg: 100, diverted: Math.round((150 / 300) * 1000) / 10 });
  });
});

describe('rssHeadlines', () => {
  const xml = `<rss><channel><item><title>Old &amp; gold</title><link>https://www.bendigo.vic.gov.au/a</link><pubDate>Mon, 14 Dec 2026 13:45:19 +1100</pubDate></item>
    <item><title><![CDATA[New one]]></title><link>https://www.bendigo.vic.gov.au/b</link><pubDate>Wed, 16 Dec 2026 09:14:16 +1100</pubDate></item>
    <item><title>Elsewhere</title><link>https://evil.example/x</link></item></channel></rss>`;
  it('keeps titles, links and dates on the council site, newest first', () => {
    const h = rssHeadlines(xml, 'https://www.bendigo.vic.gov.au/');
    expect(h.map((x) => x.title)).toEqual(['New one', 'Old & gold']);
    expect(h[0].date).toBe('2026-12-15T22:14:16.000Z');
  });
});

describe('places', () => {
  it('keeps existing Casey dog spaces with a point', () => {
    const p = places.caseyDogs([{ reserve: 'A Reserve', address: '1 X Rd', suburb: 'CRANBOURNE EAST', status: 'Existing Dog Friendly Space', geo_point_2d: { lat: -38.1, lon: 145.3 } },
      { reserve: 'B', status: 'Proposed', geo_point_2d: { lat: -38, lon: 145 } }, { reserve: 'C', status: 'Existing', geo_point_2d: null }]);
    expect(p).toEqual([{ name: 'A Reserve', addr: '1 X Rd', suburb: 'Cranbourne East', at: [-38.1, 145.3] }]);
  });
  it('keeps council playgrounds only', () => {
    const p = places.ballaratPlay([{ name: 'Park', area: 'Sebastopol', type: 'PG-Playground', maintain: 'City of Ballarat', geo_point_2d: { lat: -37.5, lon: 143.8 } },
      { name: 'Kinder', area: 'Mount Helen', type: 'PG-Child Minding Playground', maintain: 'Tenant', geo_point_2d: { lat: -37.6, lon: 143.8 } }]);
    expect(p.map((x) => x.name)).toEqual(['Park']);
  });
  it('reads the suburb from a Ballarat address', () => {
    expect(places.ballaratDogs([{ site: 'Cuthberts Road Reserve', location: '164a Cuthberts Road, Alfredton, VIC  3350', geo_point_2d: { lat: -37.5, lon: 143.8 } }])[0].suburb).toBe('Alfredton');
  });
});

describe('lgaAffordable', () => {
  const q = ['Jun 2025', 'Jun 2025', 'Sep 2025', 'Sep 2025', 'Dec 2025', 'Dec 2025', 'Mar 2026', 'Mar 2026', 'Jun 2026', 'Jun 2026'];
  const rows = [['Affordable rental dwellings by Local Government Area'], ['All properties', ...q], [null, ...Array(5).fill(['Affordable', 'Percent']).flat()],
    ['Darebin', 50, 0.035, 1, 1, 1, 1, 1, 1, 25, 0.021], ['Table Total', 9, 0.3, 1, 1, 1, 1, 1, 1, 12, 0.308], [], ['Metro', 1, 0.1, 1, 1, 1, 1, 1, 1, 1, 0.164], ['Table Total', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.9]];
  it('reads the share now and a year before, with Victoria from the first total', () => {
    const a = lgaAffordable(rows);
    expect(a.period).toBe('Jun 2026');
    expect(a.councils).toEqual({ darebin: { pct: 2.1, n: 25, ago: 3.5 } });
    expect(a.state.pct).toBe(30.8);
  });
  it('drops closed Ballarat early learning centres', () => {
    const p = places.ballaratEarly([{ name: 'Open ELC', address: '1 Main St', suburb: 'Ballarat Central', active: 'True', latitude: -37.55, longitude: 143.85 }, { name: 'Shut', active: 'False', latitude: -37.5, longitude: 143.8 }]);
    expect(p).toEqual([{ name: 'Open ELC', addr: '1 Main St', suburb: 'Ballarat Central', at: [-37.55, 143.85] }]);
  });
});
