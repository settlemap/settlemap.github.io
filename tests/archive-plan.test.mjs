import { describe, it, expect } from 'vitest';
import { archivePlan } from '../scripts/lib/archive-plan.mjs';

describe('archivePlan', () => {
  it('copies records daily and government files monthly, never overwriting a dated copy', () => {
    const present = new Set(['dz-history-vic.json', 'liquor-vic.json', 'pokies-vic.json']);
    const first = archivePlan({ have: new Set(), present, day: '2026-12-16' });
    expect(first).toEqual([
      ['dz-history-vic.json', 'records/dz-history-vic/2026-12-16.json'],
      ['liquor-vic.json', 'monthly/liquor-vic/2026-12.json'],
      ['pokies-vic.json', 'monthly/pokies-vic/2026-12.json'],
    ]);
    const later = archivePlan({ have: new Set(first.map((x) => x[1])), present, day: '2026-12-16' });
    expect(later).toEqual([]);
  });
});
