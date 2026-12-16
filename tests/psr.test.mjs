import { describe, it, expect } from 'vitest';
import { psrSites } from '../scripts/lib/psr.mjs';

describe('psrSites', () => {
  it('keeps place, what it was and what EPA requires', () => {
    const g = { features: [
      { geometry: { coordinates: [145.115646, -37.823727] }, properties: { municipality: 'Whitehorse ', address: '14 Federation Street, Box Hill, Victoria, 3128, Australia', psr_description: 'Former Landfill', psr_management: 'Requires ongoing management', notice_number: 'SMO-1' } },
      { geometry: { coordinates: [144.95, -37.81] }, properties: { address: '65-69 Keele Street Collingwood 3066', psr_description: 'Former petroleum storage site', psr_management: 'Requires assessment and/or clean up' } },
      { geometry: null, properties: {} },
    ] };
    expect(psrSites(g)).toEqual([
      { at: [-37.82373, 145.11565], what: 'Former Landfill', need: 'manage', council: 'Whitehorse', addr: '14 Federation Street, Box Hill', notice: 'SMO-1' },
      { at: [-37.81, 144.95], what: 'Former petroleum storage site', need: 'clean', council: '', addr: '65-69 Keele Street Collingwood', notice: '' },
    ]);
  });
});
