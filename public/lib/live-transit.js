// Live train and tram state from the safemap-live Worker (ops/live): how late each line is running now and the
// alerts on now. LIVE is set once the Worker is deployed; empty turns the live lines off and the page shows
// only the timetable and the 15-minute data. Locally, `npx wrangler dev --port 8799` in ops/live serves it.
export const LIVE = '';
const base = () => (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://localhost:8799' : LIVE);

/** { at, lines: { 'train:Mernda': { n, late, cancel, mid } }, alerts: [{ lines, title, until, link }] }, or null. */
export async function liveTransit() {
  const b = base();
  if (!b) return null;
  try {
    const r = await fetch(`${b}/transit`, { signal: AbortSignal.timeout(6000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** One line's state now: 'cancel' | 'late' | 'ok' | null (nothing running or no data), with the middle delay. */
export function lineNow(live, key) {
  const x = live?.lines?.[key];
  if (!x || (!x.n && !x.cancel)) return null;
  if (x.n && x.late / x.n >= 0.3) return { state: 'late', mid: x.mid, cancel: x.cancel };
  if (x.cancel && x.cancel >= Math.max(2, x.n)) return { state: 'cancel', cancel: x.cancel };
  return { state: 'ok', mid: x.mid, cancel: x.cancel };
}
