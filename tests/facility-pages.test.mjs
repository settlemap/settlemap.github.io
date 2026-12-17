import { describe, it, expect } from 'vitest';
import { parseSchoolDetails, schoolSlug } from '../scripts/lib/schools-near.mjs';
import { hospitalSlug } from '../scripts/lib/suburbs.mjs';

describe('facility slugs and details', () => {
  it('school slug keeps the school number so names never collide', () => {
    expect(schoolSlug('20', "St Damian's School")).toBe('st-damian-s-school-20');
  });
  it('hospital slug drops the campus bracket', () => {
    expect(hospitalSlug('Casey Hospital')).toBe('casey-hospital');
    expect(hospitalSlug('West Gippsland Healthcare Group [Warragul]')).toBe('west-gippsland-healthcare-group');
  });
  it('parseSchoolDetails reads address, town, postcode, phone and council', () => {
    const csv = 'Education_Sector,Entity_Type,School_No,School_Name,School_Type,School_Status,Address_Line_1,Address_Line_2,Address_Town,Address_State,Address_Postcode,Postal_Address_Line_1,Postal_Address_Line_2,Postal_Town,Postal_State,Postal_Postcode,Full_Phone_No,LGA_ID,LGA_Name,X,Y\nCatholic,1,20,Parade College,Secondary,O,1436 Plenty Road,,BUNDOORA,VIC,3083,,,,,,03 9468 3300,1,Banyule,145.06,-37.69\n';
    expect(parseSchoolDetails(csv)['cath:20']).toEqual(['1436 Plenty Road', 'BUNDOORA', '3083', '03 9468 3300', 'Banyule']);
  });
});
