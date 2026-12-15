// Live train and tram state for the Cloudflare Worker in ops/live (shared with tests): how late each line is
// running right now, and the service alerts on now, keyed the same way as the timetable ('train:Mernda', 'tram:86').
import { routeKey } from './punctuality.mjs';

const LATE = { train: 300, tram: 360 };

/**
 * Trip-update entities -> { key: { n, late, cancel, mid } }: trips running now, how many are late (PTV's 5 or
 * 6 minutes), cancelled trips listed, and the middle delay in whole minutes. Trips not yet past their first stop
 * are left out, as in punctuality.mjs.
 */
export function lineDelays(entities, kind, names) {
  const acc = {};
  for (const e of entities || []) {
    const tu = e.tripUpdate, key = tu && routeKey(tu.trip?.routeId, names);
    if (!key) continue;
    const a = (acc[key] ??= { d: [], cancel: 0 });
    const rel = tu.trip?.scheduleRelationship;
    if (rel === 3 || rel === 'CANCELED') { a.cancel++; continue; }
    const s = tu.stopTimeUpdate?.[0], delay = s?.arrival?.delay ?? s?.departure?.delay;
    if (delay != null && s.stopSequence > 1) a.d.push(+delay);
  }
  const out = {};
  for (const [k, { d, cancel }] of Object.entries(acc)) {
    if (!d.length && !cancel) continue;
    d.sort((x, y) => x - y);
    out[k] = { n: d.length, late: d.filter((v) => v >= LATE[kind]).length, cancel, mid: d.length ? Math.max(0, Math.round(d[d.length >> 1] / 60)) : null };
  }
  return out;
}

/** Alert entities -> [{ lines, title, until, link }] for alerts on now (nowSec), lines as timetable keys. */
export function liveAlerts(entities, nowSec, names) {
  const out = [];
  for (const e of entities || []) {
    const a = e.alert;
    if (!a) continue;
    const per = a.activePeriod || [];
    const win = per.find((p) => (!+p.start || +p.start <= nowSec) && (!+p.end || +p.end >= nowSec));
    if (per.length && !win) continue;
    // A change that began months ago with no end is a new normal, not a disruption today.
    if (win && +win.start && !+win.end && nowSec - win.start > 120 * 86400) continue;
    const title = a.headerText?.translation?.[0]?.text?.trim();
    const lines = [...new Set((a.informedEntity || []).map((x) => routeKey(x.routeId, names)).filter(Boolean))];
    if (!title || !lines.length) continue;
    out.push({ lines, title, until: win && +win.end ? new Date(+win.end * 1000).toISOString() : null, link: a.url?.translation?.[0]?.text || 'https://www.ptv.vic.gov.au/disruptions/' });
  }
  return out;
}
