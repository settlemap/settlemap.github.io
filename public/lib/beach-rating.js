// Bay beach samples against Victoria's Environment Reference Standard for swimming (enterococci per 100 mL):
// a single sample at most 500, two samples in a row at most 200. These are lab results from days ago, not a
// forecast for today: EPA's Beach Report gives the daily forecast.
export const SINGLE = 500, CONSEC = 200;
/** rating of the latest samples, newest first: 'ok' | 'high' (over 200, under 500) | 'over' (over a limit). */
export function beachRating(samples) {
  const [a, b] = samples || [];
  if (!a) return null;
  if (a.v > SINGLE || (b && a.v > CONSEC && b.v > CONSEC)) return 'over';
  return a.v > CONSEC ? 'high' : 'ok';
}
/** Whole days between a sample (ISO, Melbourne time) and now. */
export const daysAgo = (iso, now = Date.now()) => Math.floor((now - Date.parse(iso)) / 864e5);
