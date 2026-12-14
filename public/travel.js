// Travel pages: month picker, live warnings around the place (from the site's own data files) and the
// visitors' notes box. The page reads fine without this script: every month is in the HTML.
import { km, zhStatus } from './lib/labels.js';
import { sendContact } from './lib/contact.js';
import { countPage } from './lib/analytics.js';
import { T } from './i18n.js';
import { startMosaic, redrawMosaic } from './lib/mosaic.js';
import { startPreview } from './lib/preview.js';

document.documentElement.classList.add('js');
countPage(location.pathname, document.title);

// ---------- month picker ----------
const show = (m) => {
  for (const el of document.querySelectorAll('.tv-m, .tv-month')) el.classList.toggle('on', el.dataset.m === String(m));
  monthBackground();
};
// A destination's background follows the chosen month: its verdict colour, and smaller facets in a wetter month.
function monthBackground() {
  const on = document.querySelector('.tv-m.on');
  if (on) startMosaic(on.dataset.v, Math.min(1, (+on.dataset.rain || 0) / 160));
}
const fromHash = () => { const m = /^#m(\d{1,2})$/.exec(location.hash)?.[1]; if (m && +m >= 1 && +m <= 12) show(+m); };
document.querySelector('.tv-ribbon')?.addEventListener('click', (e) => {
  const a = e.target.closest('.tv-m'); if (!a) return;
  e.preventDefault(); show(a.dataset.m);
  history.replaceState(null, '', `#m${a.dataset.m}`); // a link to the month, without jumping down the page
});
startPreview(redrawMosaic); // localhost only
if (document.querySelector('.tv-m')) monthBackground(); else startMosaic();
fromHash(); addEventListener('hashchange', fromHash);

// ---------- warnings near the place now ----------
const box = document.getElementById('live');
if (box) {
  const at = box.dataset.at.split(',').map(Number), zh = box.dataset.lang === 'zh';
  const L = T[zh ? 'zh-Hans' : 'en'], names = L.level; // the map's own level names
  const LV = { emergency: '#d92d20', watch: '#f08c00', advice: '#ca8a04', info: '#64748b' };
  // Road items have no warning level: they show their type (closure, flooding) and how the road is open.
  const ROAD_LV = { closure: 'watch', flood: 'watch', incident: 'advice', hazard: 'info' };
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([get('/news.json'), get('/roads.json'), zh ? get('/translations.json') : null]).then(([n, r, tr]) => {
    const near = (x) => Array.isArray(x.at) && !x.approx && km(at, x.at) <= 60;
    const rank = { emergency: 0, watch: 1, advice: 2, info: 3 };
    const items = [...(n?.live || []).filter(near), ...(r?.items || []).filter((x) => near(x) && ['incident', 'closure', 'flood', 'hazard'].includes(x.type))]
      .sort((a, b) => (rank[a.level] ?? 3) - (rank[b.level] ?? 3) || String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 6);
    const list = box.querySelector('.tv-live');
    // The site's data refreshes when it is updated, not on a timer: say how old it is.
    const upd = n?.updated && Date.parse(n.updated);
    if (upd) {
      const h = Math.max(0, Math.round((Date.now() - upd) / 3600e3));
      const when = zh ? (h < 1 ? '不到 1 小时前' : h < 48 ? `${h} 小时前` : `${Math.round(h / 24)} 天前`) : (h < 1 ? 'under an hour ago' : h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`);
      box.querySelector('.tv-upd').textContent = zh ? `数据更新于${when}。` : `Updated ${when}.`;
    }
    if (!items.length) { list.hidden = true; box.querySelector('.tv-live-none').hidden = false; return; }
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    list.innerHTML = items.map((x) => {
      const road = !x.level && ROAD_LV[x.type];
      const lv = LV[x.level] ? x.level : road || 'info';
      const title = (zh && tr?.[`zh|${x.title}`]) || x.title;
      const how = road && x.status ? String(x.status).split(' · ')[0] : '';
      const sub = how ? ` · ${zh ? zhStatus(how) || how : how}` : '';
      return `<a class="tv-li" href="${esc(x.link || '#')}" target="_blank" rel="noopener"><span class="lv" style="--lc:${LV[lv]}">${esc(road ? L.roadTypes[x.type] : names[lv])}</span><span>${esc(title + sub)}</span><em>${Math.round(km(at, x.at))} km</em></a>`;
    }).join('');
  });
}

// ---------- weather now and this week ----------
// Open-Meteo, read by the visitor's browser (free, no key, limits are per visitor) and kept for an hour,
// so a reload doesn't call it again. Three small requests: forecast, air (PM2.5), sea (coastal places only).
const wxBox = document.getElementById('wx');
if (wxBox) {
  const [lat, lon] = wxBox.dataset.at.split(','), zh = wxBox.dataset.lang === 'zh', coast = !!wxBox.dataset.coast;
  const W = zh
    ? { now: '现在', feels: '体感', uv: '今天紫外线', rain: '今天降雨概率', air: '空气 PM2.5', sea: '水温', waves: '浪高', sun: '日出–日落', fail: '天气数据暂时读不到，稍后再试。',
      code: [[0, '晴'], [2, '少云'], [3, '阴'], [48, '雾'], [57, '毛毛雨'], [67, '雨'], [77, '雪'], [82, '阵雨'], [86, '阵雪'], [99, '雷雨']],
      uvCat: ['低', '中等', '高', '很高', '极高'], airCat: ['', '良好', '一般', '差', '很差', '极差'], day: (d) => `${d.getMonth() + 1}/${d.getDate()}`, wd: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], today: '今天' }
    : { now: 'Now', feels: 'feels like', uv: 'UV today', rain: 'Rain chance', air: 'Air (PM2.5)', sea: 'Sea', waves: 'Waves', sun: 'Sunrise–set', fail: 'The weather isn’t available right now. Try again later.',
      code: [[0, 'Sunny'], [2, 'Fair'], [3, 'Cloudy'], [48, 'Fog'], [57, 'Drizzle'], [67, 'Rain'], [77, 'Snow'], [82, 'Showers'], [86, 'Snow showers'], [99, 'Storms']],
      uvCat: ['Low', 'Moderate', 'High', 'Very high', 'Extreme'], airCat: ['', 'Good', 'Fair', 'Poor', 'Very poor', 'Extremely poor'], day: (d) => d.getDate(), wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], today: 'Today' };
  const sky = (c) => (W.code.find(([max]) => c <= max) || W.code.at(-1))[1]; // WMO weather codes, grouped
  const uvC = (u) => (u < 3 ? 0 : u < 6 ? 1 : u < 8 ? 2 : u < 11 ? 3 : 4); // WHO / BoM UV categories
  const UVCOL = ['#2f9e44', '#d99a00', '#f76707', '#e03131', '#862e9c'];
  const airC = (v) => (v < 25 ? 1 : v < 50 ? 2 : v < 100 ? 3 : v < 300 ? 4 : 5); // NSW 1-hour PM2.5 categories, as on the map
  const AIRCOL = ['', '#2f9e44', '#d99a00', '#f76707', '#e03131', '#862e9c'];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const key = `tv-wx:${lat},${lon}`;
  let cached = null; try { cached = JSON.parse(localStorage.getItem(key)); } catch { /* private mode */ }
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const ll = `latitude=${lat}&longitude=${lon}`;
  const load = cached && Date.now() - cached.t < 3600e3 ? Promise.resolve(cached.d) : Promise.all([
    get(`https://api.open-meteo.com/v1/forecast?${ll}&current=temperature_2m,apparent_temperature,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset&timezone=auto&forecast_days=7`),
    get(`https://air-quality-api.open-meteo.com/v1/air-quality?${ll}&current=pm2_5`),
    coast ? get(`https://marine-api.open-meteo.com/v1/marine?${ll}&current=sea_surface_temperature,wave_height`) : null,
  ]).then(([f, a, m]) => {
    const d = { f, a, m };
    if (f?.daily) try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d })); } catch { /* full or private */ }
    return d;
  });
  load.then(({ f, a, m }) => {
    const out = wxBox.querySelector('.tv-wxin');
    if (!f?.current || !f?.daily) { out.innerHTML = `<p class="mut">${W.fail}</p>`; return; }
    const c = f.current, dl = f.daily, r = Math.round, hm = (s) => s?.slice(11, 16) || '–';
    const pm = a?.current?.pm2_5, sst = m?.current?.sea_surface_temperature, wave = m?.current?.wave_height;
    const uv = dl.uv_index_max[0];
    const facts = [
      uv != null && [W.uv, `${r(uv)} <i style="--c:${UVCOL[uvC(uv)]}">${W.uvCat[uvC(uv)]}</i>`],
      dl.precipitation_probability_max[0] != null && [W.rain, `${dl.precipitation_probability_max[0]}%`],
      pm != null && [W.air, `${r(pm)} <i style="--c:${AIRCOL[airC(pm)]}">${W.airCat[airC(pm)]}</i>`],
      sst != null && [W.sea, `${r(sst)}°`],
      wave != null && [W.waves, `${wave.toFixed(1)} m`],
      [W.sun, `${hm(dl.sunrise[0])}–${hm(dl.sunset[0])}`],
    ].filter(Boolean);
    out.innerHTML = `<div class="tv-wxnow"><b>${r(c.temperature_2m)}°</b><span>${esc(sky(c.weather_code))}<small>${W.now} · ${W.feels} ${r(c.apparent_temperature)}°</small></span></div>
      <dl class="tv-wxfacts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      <ol class="tv-days">${dl.time.map((t, i) => {
        const dt = new Date(`${t}T12:00:00`), p = dl.precipitation_probability_max[i];
        return `<li title="${esc(sky(dl.weather_code[i]))}"><b>${i ? W.wd[dt.getDay()] : W.today}</b><span class="ic">${esc(sky(dl.weather_code[i]))}</span><span>${r(dl.temperature_2m_max[i])}°</span><em>${r(dl.temperature_2m_min[i])}°</em><span class="p">${p != null ? `${p}%` : ''}</span></li>`;
      }).join('')}</ol>`;
  });
}

// ---------- visitors' notes ----------
document.getElementById('tvForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget, out = f.querySelector('.tv-sent'), btn = f.querySelector('button');
  if (!f.message.value.trim()) { f.message.focus(); return; }
  // Light spam checks: a hidden field people never see, and a note sent within seconds of the page opening.
  // Bots that fill every field or post instantly get the normal "thanks", and nothing is sent.
  if (f.website.value || performance.now() < 4000 || /https?:\/\/|www\./i.test(f.message.value)) {
    f.reset(); out.textContent = out.dataset.ok; out.className = 'tv-sent'; out.hidden = false; return;
  }
  btn.disabled = true;
  try {
    // Goes to the site's private contact form, marked with the place, as "Other"; shown here only after a check.
    await sendContact(f, `[Travel note · ${f.dataset.slug}] `, 3);
    f.reset(); out.textContent = out.dataset.ok; out.className = 'tv-sent';
  } catch {
    out.textContent = out.dataset.fail; out.className = 'tv-sent err';
  }
  out.hidden = false; btn.disabled = false;
});

// Offline fallback (public/sw.js). Not on the dev server unless localStorage.sw is set, so local edits never come from a cache.
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || localStorage.getItem('sw'))) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
