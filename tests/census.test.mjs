import { describe, it, expect } from 'vitest';
import { salName, keyOf, csvRows, buildProfiles } from '../scripts/lib/census.mjs';

describe('census profiles', () => {
  it('drops the bracket that tells same-named suburbs apart', () => {
    expect(salName('Abbotsford (NSW)')).toBe('Abbotsford');
    expect(salName('Mount Pleasant (Mackay - Qld)')).toBe('Mount Pleasant (Mackay)');
    expect(salName('Ascot (Ballarat - Vic.)')).toBe('Ascot (Ballarat)');
    expect(salName('Kew (Vic.)')).toBe('Kew');
    expect(keyOf('Kew (Vic.)', 'VIC')).toBe('kew|VIC');
  });
  it('builds a profile with shares, top languages and the state decile', () => {
    const rows = {
      g02: csvRows('MEDAVG,REGION,OBS_VALUE\n1,10002,38\n4,10002,2000\n6,10002,500\n8,10002,2.5\n5,10002,999'),
      g13: csvRows('LANP,REGION,OBS_VALUE\n_T,10002,1000\n1,10002,400\n71,10002,300\n7104,10002,200\n7101,10002,100\n6902,10002,50\n_O,10002,90\n5206,10002,5'),
      tenure: csvRows('TENLLD,REGION,OBS_VALUE\n_T,10002,400\nR_T,10002,100'),
      dwell: csvRows('STRD,REGION,OBS_VALUE\n3,10002,200'),
      seifa: csvRows('SAL,SEIFA_MEASURE,OBS_VALUE\n10002,RWSD,7\n10002,URP,1000'),
    };
    const p = buildProfiles(rows, new Map([['10002', 'Abbotsbury']]))['abbotsbury|NSW'];
    expect(p).toMatchObject({ people: 1000, age: 38, income: 2000, rent: 500, hh: 2.5, enOnly: 40, chinese: 30, rented: 25, flats: 50, seifa: 7 });
    // "Other" groups and languages under 1% are left out; the order is by speakers.
    expect(p.langs).toEqual([['7104', 20], ['7101', 10], ['6902', 5]]);
  });
  it('skips codes outside the states and places with no residents', () => {
    const rows = { g02: [], g13: csvRows('LANP,REGION,OBS_VALUE\n_T,90001,50\n_T,10003,0'), tenure: [], dwell: [], seifa: [] };
    expect(buildProfiles(rows, new Map([['90001', 'Christmas Island'], ['10003', 'Nowhere']]))).toEqual({});
  });
});
