import { describe, it, expect } from 'vitest';
import { codeDue } from '../scripts/lib/schedule.mjs';

describe('codeDue', () => {
  it('first sighting only records the fingerprint', () => {
    const runs = {};
    expect(codeDue(runs, 'a.mjs', 'h1')).toBe(false);
    expect(runs._code['a.mjs']).toBe('h1');
  });
  it('is due when the code changed since the last run', () => {
    expect(codeDue({ _code: { 'a.mjs': 'h1' } }, 'a.mjs', 'h2')).toBe(true);
    expect(codeDue({ _code: { 'a.mjs': 'h1' } }, 'a.mjs', 'h1')).toBe(false);
  });
  it('a new rerun tag forces one run, then stops once recorded', () => {
    const runs = { _code: { 'a.mjs': 'h1' } };
    expect(codeDue(runs, 'a.mjs', 'h1', { 'a.mjs': 'fix-1' })).toBe(true);
    runs._tag['a.mjs'] = 'fix-1'; // what update.mjs writes after a successful run
    expect(codeDue(runs, 'a.mjs', 'h1', { 'a.mjs': 'fix-1' })).toBe(false);
  });
});
