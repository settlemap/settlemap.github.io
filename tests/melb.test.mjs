import { it, expect } from 'vitest';
import { melbToday } from '../public/lib/melb.js';
it('gives Melbourne\'s calendar day whatever the reader\'s clock', () => {
  // 1:30am Saturday in Melbourne (AEDT, UTC+11) is still Friday in UTC and in China.
  const d = melbToday(new Date('2026-12-18T14:30:00Z'));
  expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getDay()]).toEqual([2026, 12, 19, 6]);
});
