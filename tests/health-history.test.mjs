import { describe, it, expect } from 'vitest';
import { rows, track, stalled } from '../scripts/health.mjs';

const day = (n) => new Date(Date.UTC(2026, 11, 1 + n));
const file = (n, ok) => ({ updated: day(n).toISOString(), status: [{ outlet: 'Paper', ok }, { outlet: 'Weekly', ok: true, skipped: true }] });

describe('source health', () => {
  it('counts a failing streak and clears it when the source works again', () => {
    let h = null;
    for (const [n, ok] of [[0, true], [1, false], [2, false], [20, false]]) h = track(h, rows({ media: file(n, ok) }, h?.files), day(n), { media: file(n, ok) });
    const p = h.sources['media:Paper'];
    expect(p).toMatchObject({ ok: false, lastOk: day(0).toISOString(), since: day(1).toISOString(), fails: 3 });
    expect(stalled(h, day(20)).map((x) => x.name)).toEqual(['Paper']);
    expect(stalled(h, day(10))).toEqual([]);
    h = track(h, rows({ media: file(21, true) }, h.files), day(21), { media: file(21, true) });
    expect(h.sources['media:Paper']).toEqual({ ok: true, lastOk: day(21).toISOString(), seen: day(21).toISOString() });
  });
  it('skips feeds read less often than every run, and files not rebuilt since the last count', () => {
    const f = file(0, false);
    expect(rows({ media: f }).map((r) => r[0])).toEqual(['media:Paper']);
    expect(rows({ media: f }, { media: f.updated })).toEqual([]);
  });
  it('tells police news and live emergencies of one state apart', () => {
    const r = rows({ news: { updated: 'x', status: [{ state: 'QLD', ok: true }, { state: 'QLD', live: true, ok: false }] } });
    expect(r.map((x) => x[0])).toEqual(['news:QLD', 'news:QLD live']);
  });
  it('forgets a source not reported for a month', () => {
    const h = track(null, [['media:Old', false, day(0).toISOString()]], day(0));
    expect(track(h, [], day(40)).sources).toEqual({});
    expect(Object.keys(track(h, [], day(10)).sources)).toEqual(['media:Old']);
  });
});
