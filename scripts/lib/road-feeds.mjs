// Turns rows from the WA and SA road layers (ArcGIS, see roads.mjs) into road items. `at` is [lat, lon].

// "12/12/2026 13:56:16", Perth time (WA has no daylight saving) → ISO.
export function waTime(s) {
  const m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return m ? new Date(Date.UTC(+m[3], m[2] - 1, +m[1], m[4] - 8, +m[5], +(m[6] || 0))).toISOString() : null;
}
// Main Roads WA: the incidents layer (crashes, breakdowns, potholes, floods) and the closures layer.
// Both can list one event; the second copy (same place and wording) is dropped.
export function waItem(p, at) {
  const what = `${p.IncidentTy || ''}`, impact = p.ClosureTyp || p.TrafficCon || '';
  const closed = /road closed|closed$/i.test(impact);
  const type = /flood/i.test(what) ? 'flood' : closed ? 'closure' : /crash|break ?down|animal|livestock|debris|fire/i.test(what) ? 'incident' : 'hazard';
  const place = String(p.Suburb || '').replace(/^Shire of |^City of |^Town of /, '');
  return {
    type, kind: what.replace(/ \/ .*/, '') || 'Road event', title: [p.Road || p.LocalRoadName, place].filter(Boolean).join(', ') || p.Location,
    status: [impact, String(p.TrafficImp || '').replace(/\s+/g, ' ').trim()].filter(Boolean).join(' · '),
    place, state: 'WA', at, date: waTime(p.UpdateDate) || waTime(p.EntryDate), since: waTime(p.EntryDate), until: null,
    desc: p.Location || '', lga: p.Region || '', source: 'Main Roads WA', link: 'https://www.mainroads.wa.gov.au/travelmap/',
  };
}
// SA outback roads: status 5 closed; "4WD" is 4WD under 3 tonnes with no towing, "4WD / HV" is 4WD and
// heavy vehicles (DIT's map legend). "Open with warnings" (2) covers
// most of the network most of the time, so it is left out. The layer has no times: it is the state now.
export function outbackItem(p, at) {
  const st = +p.STATUS;
  if (st < 3) return null;
  return {
    type: st >= 5 ? 'closure' : 'hazard', kind: 'Outback road', title: p.ROAD_SECTION || p.AREA_NAME,
    status: st >= 5 ? 'Road closed' : /HV/.test(p.DESCRIPTION) ? '4WD and heavy vehicles only' : '4WD under 3 t only, no towing', place: p.AREA_NAME || '', state: 'SA', at,
    desc: String(p.COMMENTS || '').trim(), source: 'SA Outback Road Warnings', link: 'https://www.dit.sa.gov.au/outbackroads',
  };
}

// DTP gives local Melbourne times with no zone ("2026-12-15T13:38:31"): add the offset that applied then.
export function melbIso(t) {
  if (!t || /[zZ]|[+-]\d\d:?\d\d$/.test(t)) return t || null;
  const guess = Date.parse(`${t}Z`); if (!Number.isFinite(guess)) return null;
  const name = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Melbourne', timeZoneName: 'shortOffset' }).formatToParts(guess).find((x) => x.type === 'timeZoneName')?.value || 'GMT+10';
  const h = +(name.match(/GMT([+-]\d+)/)?.[1] || 10);
  return new Date(guess - h * 3600e3).toISOString();
}
// "BOUNDARY ROAD, GREENHILL" -> "Boundary Road, Greenhill"; mixed-case names are left alone.
export const tidyCaps = (s) => (s && s === s.toUpperCase() ? s.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\bMc([a-z])/g, (_, c) => `Mc${c.toUpperCase()}`) : s || '');

// Victoria (DTP unplanned road disruptions v3, GeoJSON). eventType is e.g. "Collision", "Hazard", "Flooding";
// impact.impactType e.g. "Road Closed", "Lane Closed". Cleared events are left out.
export function vicRoadItem(p, at) {
  if (/clear|resolved|inactive|closed out/i.test(p.status || '')) return null;
  const what = [p.eventType, p.eventSubType].filter(Boolean).join(' · '), impact = p.impact?.impactType || '';
  const closed = /road closed/i.test(impact);
  const type = /flood/i.test(what) ? 'flood' : closed ? 'closure' : /collision|crash|break ?down|animal|debris|fire|tow/i.test(what) ? 'incident' : 'hazard';
  const r = p.reference || {}, place = tidyCaps(r.startIntersectionLocality || r.localGovernmentArea || '');
  return {
    type, kind: p.eventType || 'Road event', title: [tidyCaps(p.closedRoadName || r.localRoadName || p.declaredRoadName), place].filter(Boolean).join(', ') || 'Road event',
    status: [impact, p.impact?.direction, p.numberLanesImpacted ? `${p.numberLanesImpacted} lane(s)` : ''].filter(Boolean).join(' · '),
    place, state: 'VIC', at, date: melbIso(p.lastUpdated || p.created), since: melbIso(p.created), until: melbIso(p.endTime),
    desc: p.description || '', lga: r.localGovernmentArea || '', source: 'VicTraffic', link: 'https://traffic.vicroads.vic.gov.au/',
  };
}
