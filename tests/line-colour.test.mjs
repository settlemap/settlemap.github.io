import { describe, it, expect } from 'vitest';
import { chipColours, chipStyle } from '../public/lib/line-colour.js';

describe('chipColours', () => {
  it('puts dark text on light line colours and white on dark ones', () => {
    expect(chipColours('#FFBE00').fg).toBe('#111111'); // Upfield and Craigieburn yellow
    expect(chipColours('#FF8200').fg).toBe('#111111'); // bus orange
    expect(chipColours('#152C6B').fg).toBe('#FFFFFF'); // Burnley group blue
    expect(chipColours('#BE1014').fg).toBe('#FFFFFF');
  });
  it('ignores missing colours', () => { expect(chipColours('3')).toBe(null); expect(chipStyle(undefined)).toBe(''); });
});
