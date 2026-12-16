import { describe, it, expect } from 'vitest';
import { wasteView, fyShort, binDays, affLines, binFreq } from '../public/lib/council-text.js';
import { T } from '../public/i18n.js';

describe('council text', () => {
  it('shortens a financial year', () => expect(fyShort('2023-2024')).toBe('2023-24'));
  const w = { freq: { waste: 'Weekly', recycle: 'Fortnightly', organics: 'Fortnightly', glass: null }, fogo: false, kg: 151, diverted: 52.3, divertedAgo: 49, fy: '2023-2024', back: '2018-2019', state: { kg: 162, diverted: 52.7 } };
  it('gives one row per bin and two plain lines', () => {
    const v = wasteView(w, T.en.co);
    expect(v.rows).toEqual([['Rubbish', 'weekly'], ['Recycling', 'fortnightly'], ['Garden', 'fortnightly']]);
    expect(v.lines[0]).toContain('151 kg');
    expect(v.lines[1]).toContain('49%');
  });
  it('says FOGO when food goes in the green bin', () => expect(wasteView({ ...w, fogo: true }, T.en.co).rows[2][0]).toContain('FOGO'));
  it('drops what is missing', () => expect(wasteView({ ...w, divertedAgo: null, kg: null, freq: {} }, T.en.co)).toEqual({ rows: [], lines: [expect.stringContaining('52.3%')] }));
  it('lists bin days once each, in week order', () => expect(binDays([{ day: 'Friday' }, { day: 'Monday' }, { day: 'Friday' }])).toEqual(['Monday', 'Friday']));
  it('words affordable lettings', () => {
    const l = affLines({ pct: 2.1, n: 25, ago: 3.5 }, { period: 'Jun 2026', state: { pct: 30.8 } }, T.en.co);
    expect(l[0]).toBe('New leases a lower-income household could afford: 2.1% (25 homes). Victoria 30.8%; a year earlier 3.5%.');
    expect(affLines(null, null, T.en.co)).toBeNull();
  });
});

describe('binFreq', () => {
  it('reads councils\' own wording', () => {
    expect(binFreq('weekly until the 08/04/2024 changed to fortnightly service')).toBe('Fortnightly');
    expect(binFreq('4 weekly, 13 times per year')).toBe('Four-weekly');
    expect(binFreq('every 4 weeks')).toBe('Four-weekly');
    expect(binFreq('bimonthly')).toBe('bimonthly');
    expect(binFreq('Every 8 weeks')).toBe('Eight-weekly');
    expect(binFreq('First and Third Friday of each Month')).toBe('Twice-monthly');
    expect(binFreq('Weekly')).toBe('Weekly');
    expect(binFreq('on request')).toBe('on request');
  });
});
