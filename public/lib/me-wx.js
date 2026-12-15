// The home's 7-day forecast and PM2.5 from Open-Meteo (CC BY 4.0), kept an hour on this device so /me/ and the
// home page share one request. Resolves the API's daily / hourly block, or null.
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

async function cached(key, url, part) {
  const c = read(key);
  if (c && Date.now() - c.t < 3600e3) return c[part];
  const j = await fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!j?.[part]) return c?.[part] || null;
  save(key, { t: Date.now(), [part]: j[part] });
  return j[part];
}
const ll = (at) => `latitude=${at[0].toFixed(2)}&longitude=${at[1].toFixed(2)}`;

export const forecast = (at) => cached(`me-wx2:${at.map((v) => v.toFixed(2)).join(',')}`,
  `https://api.open-meteo.com/v1/forecast?${ll(at)}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,wind_gusts_10m_max,precipitation_sum&timezone=Australia%2FMelbourne&forecast_days=7`, 'daily');
export const pm25 = (at) => cached(`me-air:${at.map((v) => v.toFixed(2)).join(',')}`,
  `https://air-quality-api.open-meteo.com/v1/air-quality?${ll(at)}&hourly=pm2_5&timezone=Australia%2FMelbourne&forecast_days=5`, 'hourly');
