// "Good this weekend": ranks travel destinations by the coming Saturday and Sunday's forecast.
// Pure functions; public/app.js fetches the forecast (Open-Meteo, one request for every destination).

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The weekend to plan for, as local dates: this one when today is Saturday or Sunday (only the days left),
 *  otherwise the next one. */
export function weekendDates(today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate()), dow = d.getDay(); // 0 Sun .. 6 Sat
  if (dow === 0) return [iso(d)];
  const sat = new Date(d); sat.setDate(d.getDate() + ((6 - dow + 7) % 7));
  const sun = new Date(sat); sun.setDate(sat.getDate() + 1);
  return [iso(sat), iso(sun)];
}

/** One day's score, 0 (bad) to 100 (ideal): mild and dry is best. Rain chance counts most; then how far the high
 *  is from a comfortable 23°. */
export function dayScore({ hi, rain }) {
  if (hi == null) return 0;
  const r = rain ?? 50;
  const temp = Math.max(0, 1 - Math.abs(hi - 23) / 14); // 9° or 37° and beyond count as 0
  return Math.round(100 * (0.6 * (1 - r / 100) + 0.4 * temp));
}

/** Picks the best few places for the weekend. forecasts: one Open-Meteo `daily` block per place, same order.
 *  Returns [{ place, days: [{ date, hi, rain, code }], score }], best first; places without both days are left out. */
export function weekendPicks(places, forecasts, dates, n = 3) {
  const out = [];
  places.forEach((place, i) => {
    const f = forecasts?.[i]; if (!f?.time) return;
    const days = dates.map((date) => { const k = f.time.indexOf(date); return k < 0 ? null : { date, hi: f.temperature_2m_max?.[k], rain: f.precipitation_probability_max?.[k], code: f.weather_code?.[k] }; });
    if (days.some((x) => !x || x.hi == null)) return;
    out.push({ place, days, score: Math.round(days.reduce((a, x) => a + dayScore(x), 0) / days.length) });
  });
  return out.sort((a, b) => b.score - a.score).slice(0, n);
}
