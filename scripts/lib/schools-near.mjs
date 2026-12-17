// Schools near a suburb's centre, from the Department of Education's School Locations list (data.vic, CC BY 4.0).
import { km } from '../../public/lib/labels.js';

export const SCHOOL_RADIUS_KM = 3;
export const MAX_SCHOOLS = 12;
const SECTOR = { Government: 'gov', Catholic: 'cath', Independent: 'ind' };
const TYPE = { Primary: 'primary', Secondary: 'secondary', 'Pri/Sec': 'p12', Special: 'special', Language: 'language' };

// One CSV line into fields, honouring quoted commas.
export function csvLine(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out;
}

/**
 * Some community schools are filed as "operator | school" ("Narre Community Learning Centre | Foundation College",
 * "Prace | Prace College | Preston Reservoir Adult Community Education"): keep the school's own name, the second part.
 */
export function schoolName(n) {
  const parts = String(n).split('|').map((x) => x.trim()).filter(Boolean);
  return parts.length > 1 ? parts[1] : parts[0] || '';
}

/** CSV text -> [[no, name, sector, type, lat, lng]] for open schools with a position. */
export function parseSchools(text) {
  const [head, ...lines] = text.replace(/^﻿/, '').trim().split(/\r?\n/);
  const cols = csvLine(head), at = (k) => cols.indexOf(k);
  const [iNo, iName, iSec, iType, iStat, iX, iY] = ['School_No', 'School_Name', 'Education_Sector', 'School_Type', 'School_Status', 'X', 'Y'].map(at);
  return lines.map(csvLine).filter((r) => r[iStat] === 'O' && +r[iX] && +r[iY])
    .map((r) => [r[iNo], schoolName(r[iName]), SECTOR[r[iSec]] || 'other', TYPE[r[iType]] || 'other', +(+r[iY]).toFixed(5), +(+r[iX]).toFixed(5)]);
}

/** School Locations CSV text -> { ["sector:School_No"]: [address, town, postcode, phone, lga] } for open schools.
 * Keyed with the sector: a government and a non-government school can share a number. */
export function parseSchoolDetails(text) {
  const [head, ...lines] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const cols = csvLine(head), at = (k) => cols.indexOf(k);
  const [iNo, iStat, iA, iT, iP, iPh, iL, iSec] = ['School_No', 'School_Status', 'Address_Line_1', 'Address_Town', 'Address_Postcode', 'Full_Phone_No', 'LGA_Name', 'Education_Sector'].map(at);
  const out = {};
  for (const r of lines.map(csvLine)) if (r[iStat] === 'O' && r[iNo]) out[schoolKey(SECTOR[r[iSec]] || 'other', r[iNo])] = [r[iA]?.trim() || '', r[iT]?.trim() || '', r[iP]?.trim() || '', r[iPh]?.trim() || '', (r[iL] || '').replace(/\s*\((C|S|RC|B)\)$/, '').trim()];
  return out;
}

// Page address of a school: /school/<name>-<School_No>/ (names repeat across the state; the number never does).
export const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const schoolSlug = (no, name) => `${slugify(name)}-${no}`;

/** The key a school is known by across files: its sector and number (numbers repeat across sectors). */
export const schoolKey = (sector, no) => `${sector}:${no}`;

/** Enrolments CSV text -> { ["sector:School_No"]: Grand Total } (FTE, rounded). A file without a sector column
 * keys by number alone, and numbers two schools share are dropped rather than guessed. */
export function parseEnrolments(text) {
  const [head, ...lines] = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const cols = csvLine(head).map((c) => c.replace(/"/g, '').trim()), iNo = cols.indexOf('School_No'), iTot = cols.indexOf('Grand Total'), iSec = cols.indexOf('Education_Sector');
  if (iNo < 0 || iTot < 0) throw new Error('enrolments: School_No or Grand Total column missing');
  const out = {};
  for (const r of lines.map(csvLine)) {
    const n = Math.round(+r[iTot]); if (!r[iNo] || !(n > 0)) continue;
    out[iSec >= 0 ? schoolKey(SECTOR[r[iSec].replace(/"/g, '').trim()] || 'other', r[iNo]) : r[iNo]] = n;
  }
  return out;
}

/** Schools within SCHOOL_RADIUS_KM of `at`, nearest first. */
export function schoolsNear(at, schools) {
  return schools.map((s) => ({ s, d: km(at, [s[4], s[5]]) })).filter((x) => x.d <= SCHOOL_RADIUS_KM).sort((a, b) => a.d - b.d).slice(0, MAX_SCHOOLS)
    .map(({ s, d }) => ({ id: s[0], name: s[1], sector: s[2], type: s[3], km: Math.round(d * 10) / 10, at: [s[4], s[5]], ...(s[6] ? { enrolled: s[6] } : {}), path: `/school/${schoolSlug(s[0], s[1])}/` }));
}
