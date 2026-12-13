import { describe, it, expect } from 'vitest';
import { langName, build2016 } from '../scripts/lib/census-history.mjs';

describe('census 2016 history', () => {
  it('names languages from columns, dropping totals, other and proficiency splits', () => {
    expect(langName('POL_CL_Cantones_Tot')).toBe('Cantonese');
    expect(langName('POL_Greek_Tot')).toBe('Greek');
    expect(langName('POL_Greek_SOLSE_Tot')).toBe(null);
    expect(langName('POL_CL_Tot_Tot')).toBe(null);
    expect(langName('POL_IAL_Oth_Tot')).toBe(null);
    expect(langName('PSEO_Tot')).toBe(null);
  });
  it('keeps a suburb only when name and area match 2021', () => {
    const row = (c) => ({ SSC_CODE_2016: c });
    const t = {
      g02: [{ ...row('S1'), Median_age_persons: '36', Median_tot_hhd_inc_weekly: '1427', Median_rent_weekly: '350', Average_household_size: '2.5' }, { ...row('S2'), Median_age_persons: '40' }],
      g13: [{ ...row('S1'), P_Tot_Tot: '1000', PSEO_Tot: '540', POL_Greek_Tot: '67', POL_Greek_SOLSE_Tot: '66', POL_Italian_Tot: '5' }, { ...row('S2'), P_Tot_Tot: '50' }],
      g33: [{ ...row('S1'), Total_Total: '400', R_Tot_Total: '160', Total_DS_Flat_apart: '58' }],
    };
    const ssc = new Map([['S1', { name: 'Preston (Vic.)', area: 11.47 }], ['S2', { name: 'Moved', area: 5 }]]);
    const out = build2016(t, ssc, new Map([['preston', 11.5], ['moved', 9]]));
    expect(Object.keys(out)).toEqual(['preston']);
    expect(out.preston).toMatchObject({ year: 2016, medianAge: 36, englishOnly: 54, rentedShare: 40, apartments: 14.5, languages: [{ name: 'Greek', share: 6.7 }] });
  });
});
