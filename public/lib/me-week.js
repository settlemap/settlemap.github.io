// "My place this week": pure helpers for /me/. The page keeps when the reader last looked (localStorage), so
// anything newer than that is marked, and turns Open-Meteo's 7-day forecast into rows and a one-line takeaway.

/** items [{ date }] -> the same items with isNew when dated after seenAt (ms; 0 or missing = first visit, nothing new). */
export function markNew(items, seenAt) {
  return items.map((x) => ({ ...x, isNew: !!seenAt && (Date.parse(x.date) || 0) > seenAt }));
}

/**
 * Open-Meteo daily block -> [{ date, max, min, rain, uv, gust, mm }] (rounded; rain is the chance in %, gust in
 * km/h, mm the day's rainfall), and the days worth a heads-up: hot (max >= 35), wet (rain chance >= 60), high UV
 * (>= 8), windy (gusts >= 70 km/h, around where loose things start to blow about) and heavy rain (>= 25 mm).
 * These are read off the forecast, not the Bureau's warnings; the page says so.
 */
export function weekWeather(daily) {
  const d = daily || {}, n = d.time?.length || 0, days = [];
  for (let i = 0; i < n; i++) {
    days.push({ date: d.time[i], max: Math.round(d.temperature_2m_max[i]), min: Math.round(d.temperature_2m_min[i]),
      rain: Math.round(d.precipitation_probability_max?.[i] ?? 0), uv: Math.round(d.uv_index_max?.[i] ?? 0),
      gust: Math.round(d.wind_gusts_10m_max?.[i] ?? 0), mm: Math.round(d.precipitation_sum?.[i] ?? 0) });
  }
  return { days, hot: days.filter((x) => x.max >= 35), wet: days.filter((x) => x.rain >= 60), uv: days.filter((x) => x.uv >= 8),
    windy: days.filter((x) => x.gust >= 70), heavy: days.filter((x) => x.mm >= 25) };
}

/**
 * Open-Meteo air-quality hourly PM2.5 -> per-day average, and the days over 25 µg/m³, the national 24-hour
 * standard for PM2.5 (National Environment Protection (Ambient Air Quality) Measure).
 */
export function airDays(hourly) {
  const by = new Map();
  (hourly?.time || []).forEach((t, i) => { const v = hourly.pm2_5?.[i]; if (v == null) return; const d = t.slice(0, 10); (by.get(d) || by.set(d, []).get(d)).push(v); });
  const days = [...by].map(([date, v]) => ({ date, pm: Math.round(v.reduce((a, b) => a + b, 0) / v.length) }));
  return { days, bad: days.filter((x) => x.pm > 25) };
}

/** The coming Saturday and Sunday (today if it is one) as YYYY-MM-DD, from a Date in Melbourne time. */
export function weekend(now) {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())), dow = d.getUTCDay();
  const sat = new Date(d); sat.setUTCDate(d.getUTCDate() + (dow === 0 ? -1 : 6 - dow));
  const sun = new Date(sat); sun.setUTCDate(sat.getUTCDate() + 1);
  return [sat, sun].map((x) => x.toISOString().slice(0, 10));
}
