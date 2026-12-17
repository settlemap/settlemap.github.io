import { describe, it, expect } from 'vitest';
import { csvLine, parseSchools, schoolsNear, schoolName } from '../scripts/lib/schools-near.mjs';

describe('schools near', () => {
  it('reads quoted commas', () => expect(csvLine('a,"b, c",d')).toEqual(['a', 'b, c', 'd']));
  it('keeps open schools with a position and maps sector/type', () => {
    const csv = '﻿Education_Sector,School_No,School_Name,School_Type,School_Status,X,Y\nGovernment,1,"Preston, North PS",Primary,O,145.0,-37.74\nCatholic,2,Closed College,Secondary,C,145.0,-37.74\nIndependent,3,Far School,Pri/Sec,O,146.0,-37.74';
    const s = parseSchools(csv);
    expect(s).toEqual([['1', 'Preston, North PS', 'gov', 'primary', -37.74, 145], ['3', 'Far School', 'ind', 'p12', -37.74, 146]]);
    expect(schoolsNear([-37.745, 145.0], s).map((x) => x.name)).toEqual(['Preston, North PS']);
  });
});

import { parseEnrolments } from '../scripts/lib/schools-near.mjs';
describe('parseEnrolments', () => {
  const csv = 'Education_Sector,School_No,School_Name,"""Primary Total""","""Grand Total""",Year\nCatholic,20,Parade College,0,1789.6,2026\nGovernment,8241,Preston High School,0,1350,2026\nGovernment,9999,Closed,0,0,2026\n';
  it('reads Grand Total by school number, rounded, skipping zero', () => {
    expect(parseEnrolments(csv)).toEqual({ 'cath:20': 1790, 'gov:8241': 1350 });
  });
  it('keeps two schools that share a number apart by sector', () => {
    const two = 'Education_Sector,School_No,Grand Total\nGovernment,1886,144\nIndependent,1886,410\n';
    expect(parseEnrolments(two)).toEqual({ 'gov:1886': 144, 'ind:1886': 410 });
  });
  it('fails loudly when the columns change', () => {
    expect(() => parseEnrolments('A,B\n1,2')).toThrow(/missing/);
  });
});

describe('schoolName', () => {
  it('keeps the school, not its operator', () => {
    expect(schoolName('Narre Community Learning Centre | Foundation College')).toBe('Foundation College');
    expect(schoolName('Prace | Prace College | Preston Reservoir Adult Community Education')).toBe('Prace College');
    expect(schoolName(' Parade College ')).toBe('Parade College');
  });
});
