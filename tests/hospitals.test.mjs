import { describe, it, expect } from 'vitest';
import { latestAll, hospitalList } from '../scripts/lib/hospitals.mjs';

describe('hospitals', () => {
  it('picks the newest all-patients dataset', async () => {
    const meta = {
      3: { reporting_end_date: '2026-06-30', reporting_start_date: '2025-07-01', reported_measure_summary: { reported_measure_name: 'Urgent' } },
      2: { reporting_end_date: '2026-06-30', reporting_start_date: '2025-07-01', reported_measure_summary: { reported_measure_name: 'All patients' } },
      1: { reporting_end_date: '2025-06-30', reporting_start_date: '2024-07-01', reported_measure_summary: { reported_measure_name: 'All patients' } },
    };
    const pick = await latestAll([{ data_set_id: 1 }, { data_set_id: 2 }, { data_set_id: 3 }], async (id) => meta[id]);
    expect(pick.id).toBe(2);
  });
  it('keeps open public hospitals only, reading mixed-case state codes', () => {
    const unit = (code, type, extra = {}) => ({ reporting_unit_code: code, reporting_unit_name: code, reporting_unit_type: { reporting_unit_type_code: type }, latitude: -37.8, longitude: 145.1, closed: false, private: false, mapped_reporting_units: [{ mapped_reporting_unit: { reporting_unit_code: 'Vic' } }], ...extra });
    const list = hospitalList([unit('H1', 'H'), unit('LHN1', 'LHN'), unit('H2', 'H', { private: true })], { H1: { med: 300 }, LHN1: { med: 200 }, H2: { med: 100 } });
    expect(list.map((h) => [h.c, h.st])).toEqual([['H1', 'VIC']]);
  });
});
