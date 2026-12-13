import { describe, it, expect } from 'vitest';
import { csvLine, parseSchools, schoolsNear } from '../scripts/lib/schools-near.mjs';

describe('schools near', () => {
  it('reads quoted commas', () => expect(csvLine('a,"b, c",d')).toEqual(['a', 'b, c', 'd']));
  it('keeps open schools with a position and maps sector/type', () => {
    const csv = '﻿Education_Sector,School_No,School_Name,School_Type,School_Status,X,Y\nGovernment,1,"Preston, North PS",Primary,O,145.0,-37.74\nCatholic,2,Closed College,Secondary,C,145.0,-37.74\nIndependent,3,Far School,Pri/Sec,O,146.0,-37.74';
    const s = parseSchools(csv);
    expect(s).toEqual([['1', 'Preston, North PS', 'gov', 'primary', -37.74, 145], ['3', 'Far School', 'ind', 'p12', -37.74, 146]]);
    expect(schoolsNear([-37.745, 145.0], s).map((x) => x.name)).toEqual(['Preston, North PS']);
  });
});
