import { it, expect } from 'vitest';
import { atLeast } from '../scripts/lib/guard.mjs';
it('throws below the floor, passes at it', () => {
  expect(() => atLeast('x', 3, 5)).toThrow(/only 3, expected at least 5/);
  expect(() => atLeast('x', 5, 5)).not.toThrow();
});
