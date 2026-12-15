import { describe, it, expect } from 'vitest';
import { ready } from '../public/lib/ontime-ready.js';

describe('ontime ready', () => {
  it('needs 7 days and 100 trips', () => {
    expect(ready({ days: 7, n: 100 })).toBe(true);
    expect(ready({ days: 6, n: 900 })).toBe(false);
    expect(ready({ days: 9, n: 99 })).toBe(false);
    expect(ready(null)).toBe(false);
  });
});
