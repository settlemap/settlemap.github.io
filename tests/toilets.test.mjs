import { describe, it, expect } from 'vitest';
import { parseCsv, toiletList } from '../scripts/lib/toilets.mjs';

describe('toilets', () => {
  it('parses quoted CSV and packs flags', () => {
    const csv = '﻿FacilityID,Name,Town,State,Latitude,Longitude,OpeningHours,Accessible,BabyChange,DrinkingWater,Shower,DumpPoint,KeyRequired,PaymentRequired,ChangingPlaces\r\n'
      + '7,"Park, North",Bassendean,WA,-31.921836,115.950206,OPEN: 24 hours,True,True,False,False,False,False,False,False\r\n'
      + '8,Bad,X,WA,0,0,,False,False,False,False,False,False,False,False\r\n';
    expect(toiletList(parseCsv(csv))).toEqual([[-31.92184, 115.95021, 'Park, North', 'Bassendean', 'WA', '24h', 3, 7]]);
  });
});
