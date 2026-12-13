import { describe, it, expect } from 'vitest';
import { titleCase, civicAnswer } from '../scripts/lib/civic.mjs';

describe('civic', () => {
  it('title-cases boundary names', () => {
    expect(titleCase('NORTHERN METROPOLITAN')).toBe('Northern Metropolitan');
    expect(titleCase('MOONEE VALLEY CITY')).toBe('Moonee Valley City');
    expect(titleCase('MCKINNON')).toBe('McKinnon');
  });
  it('shapes the answer and tolerates a missing ward', () => {
    expect(civicAnswer({ lga_official_name: 'DAREBIN CITY' }, { district: 'PRESTON', region: 'NORTHERN METROPOLITAN' }, null))
      .toMatchObject({ council: 'Darebin City', ward: null, stateDistrict: 'Preston', stateRegion: 'Northern Metropolitan' });
    expect(civicAnswer(null, null, null)).toBe(null);
  });
});
