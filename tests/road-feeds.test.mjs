import { describe, it, expect } from 'vitest';
import { waTime, waItem, outbackItem, vicRoadItem, melbIso, tidyCaps } from '../scripts/lib/road-feeds.mjs';
import { zhKind, zhStatus } from '../public/lib/labels.js';

describe('WA and SA road feeds', () => {
  it('reads Main Roads WA times as Perth time', () => {
    expect(waTime('12/12/2026 13:56:16')).toBe('2026-12-12T05:56:16.000Z');
    expect(waTime('1/3/2027 00:05:00')).toBe('2027-02-28T16:05:00.000Z');
    expect(waTime('')).toBeNull();
  });
  it('sorts WA events into road types', () => {
    const base = { Road: 'Great Northern Hwy', Suburb: 'Shire of Meekatharra', EntryDate: '12/12/2026 13:56:16' };
    expect(waItem({ ...base, IncidentTy: 'Flooding', ClosureTyp: 'Road open with caution' }, [0, 0]).type).toBe('flood');
    expect(waItem({ ...base, IncidentTy: 'Bushfire', ClosureTyp: 'Road closed' }, [0, 0]).type).toBe('closure');
    expect(waItem({ ...base, IncidentTy: 'Road Crash', TrafficCon: 'All Lanes Open' }, [0, 0]).type).toBe('incident');
    const pot = waItem({ ...base, IncidentTy: 'Pothole / Road Surface Damage', TrafficCon: 'All Lanes Open' }, [0, 0]);
    expect(pot).toMatchObject({ type: 'hazard', kind: 'Pothole', title: 'Great Northern Hwy, Meekatharra', state: 'WA' });
  });
  it('keeps only closed and 4WD-only outback sections', () => {
    expect(outbackItem({ STATUS: 2, DESCRIPTION: 'Open With Warnings' }, [0, 0])).toBeNull();
    expect(outbackItem({ STATUS: 5, DESCRIPTION: 'Closed', ROAD_SECTION: 'X' }, [0, 0])).toMatchObject({ type: 'closure', status: 'Road closed' });
    expect(outbackItem({ STATUS: 3, DESCRIPTION: '4WD / HV', ROAD_SECTION: 'X' }, [0, 0]).status).toBe('4WD and heavy vehicles only');
    expect(outbackItem({ STATUS: 4, DESCRIPTION: '4WD', ROAD_SECTION: 'X' }, [0, 0]).status).toBe('4WD under 3 t only, no towing');
  });
  it('has Chinese for every kind and status these feeds send', () => {
    for (const k of ['Pothole', 'Road Crash', 'Break Down', 'Outback road', 'Bushfire', 'Flooding', 'Animal', 'Public Utilities (gas, water, power)', 'Miscellaneous']) expect(zhKind(k), k).toBeTruthy();
    for (const s of ['Road open with caution', 'Road closed', 'All Lanes Open', '4WD under 3 t only, no towing', '4WD and heavy vehicles only', 'Reduced to single lane']) expect(zhStatus(s), s).toBeTruthy();
  });
});

describe('vicRoadItem', () => {
  it('turns a VIC unplanned disruption into a road item', () => {
    const x = vicRoadItem({ status: 'Active', eventType: 'Collision', closedRoadName: 'Sydney Road', impact: { impactType: 'Lane Closed', direction: 'Northbound' },
      reference: { startIntersectionLocality: 'Brunswick', localGovernmentArea: 'Merri-bek' }, created: '2026-12-15T01:00:00Z', lastUpdated: '2026-12-15T01:30:00Z' }, [-37.77, 144.96]);
    expect(x).toMatchObject({ type: 'incident', title: 'Sydney Road, Brunswick', state: 'VIC', date: '2026-12-15T01:30:00Z', source: 'VicTraffic' });
    expect(x.status).toContain('Lane Closed');
  });
  it('reads zoneless DTP times as Melbourne time, and tidies capitals', () => {
    expect(melbIso('2026-12-15T13:38:31')).toBe('2026-12-15T02:38:31.000Z');
    expect(melbIso('2026-07-01T10:00:00')).toBe('2026-07-01T00:00:00.000Z');
    expect(tidyCaps('BOUNDARY ROAD')).toBe('Boundary Road'); expect(tidyCaps('St Kilda Rd')).toBe('St Kilda Rd');
  });
  it('marks a road closure and drops cleared events', () => {
    expect(vicRoadItem({ status: 'Active', eventType: 'Hazard', impact: { impactType: 'Road Closed' } }, [0, 0]).type).toBe('closure');
    expect(vicRoadItem({ status: 'Cleared', eventType: 'Hazard' }, [0, 0])).toBe(null);
  });
});
