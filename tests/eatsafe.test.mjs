import { describe, it, expect } from 'vitest';
import { eatSafeList } from '../scripts/lib/eatsafe.mjs';

describe('eatSafeList', () => {
  it('keeps rated businesses only, tidies and dedupes', () => {
    const rows = [
      { business_name: 'B Cafe', business_address: '1 A St -', business_address_line_1: '1 A St', business_address_suburb: 'Ascot', eat_safe_rating: '4', permit_name: ['Cafe/Restaurant'] },
      { business_name: 'B Cafe', business_address_line_1: '1 A St', business_address_suburb: 'Ascot', eat_safe_rating: '4', permit_name: ['Cafe/Restaurant'] },
      { business_name: 'No Rating', business_address_line_1: '2 A St', eat_safe_rating: null },
      { business_name: 'A  Bakery', business_address: '9 C Rd -', business_address_suburb: 'Oxley', eat_safe_rating: '5', permit_name: 'Bakery' },
    ];
    expect(eatSafeList(rows)).toEqual([
      ['A Bakery', '9 C Rd', 'Oxley', 5, 'Bakery'],
      ['B Cafe', '1 A St', 'Ascot', 4, 'Cafe/Restaurant'],
    ]);
  });
});
