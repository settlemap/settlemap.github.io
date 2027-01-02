import { LANGS, T } from './i18n.js';
import { scene } from './scenes.js';
import { melbToday } from './lib/melb.js';
import { summary as vicSummary, pills as vicPills, facts as vicFacts, crimeView as vicCrime } from './suburb/render.js';
import { t as vicT } from './suburb/i18n.js';
import { cover as vicCover } from './suburb/cover.js';
import { searchSuburbs, splitPrediction } from './lib/suburb-search.js';
import { timeline } from './lib/timeline.js';
import { peakMonths, nameMatch, mediaHtml } from './lib/wildlife-q.js';
import { weekendDates, weekendPicks } from './lib/weekend.js';
import { countPage, optOutToggle } from './lib/analytics.js';
import { forecast, pm25 } from './lib/me-wx.js';
import { weekWeather, airDays } from './lib/me-week.js';
import { CONTACT, contactUrl, sendContact } from './lib/contact.js';
import { runFinder, finderRows, FINDER_DEFAULT, BEDS, STEPS, activeKeys, finderToParam, finderFromParam } from './lib/finder.js';
import { busyAhead, busyDate, BUSY_SOURCES } from './lib/busy.js';
import { rank as rankFuel, summary as fuelSum, thirds, typesIn, podium, change as fuelChange, unpriced, where as fuelWhere, nameOf as fuelName } from './lib/fuel.js';
import { addFuelLayers, features as fuelGeo, COLOURS as FUEL_COL, LAYERS as FUEL_LAYERS, hoverTag, showTop, tagEdge } from './lib/fuel-map.js';
import { METRIC_KEYS, UNI_KEYS, metricOf, bandsFor, rankBy, fmtMetric, LOW_IS_GOOD } from './lib/metrics.js';
import { isHub, HUBS, HUB_SOURCE, HUB_SOURCE_REGIONAL } from './lib/hubs.js';
// Map boundaries carry names, not ids: 'vic/box-hill' -> 'Box Hill'.
import { km, zhKind, zhStatus, zhImpact, zhYears, zhPeriod, yearTo, nswLevel, LANG_NAMES } from './lib/labels.js';
const per = (p) => (lang === 'zh-Hans' ? zhPeriod(p) : p);

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// Sections: each has its own accent colour. Add a new section here.
const SECTIONS = {
  // Order on the tab bar: Area safety (the home page), then what is happening now, most urgent first,
  // then the planning sections after a divider (PLAN_FROM).
  safety: { accent: '#1f6f68', soft: '#dcefe9' },
  live: { accent: '#e8590c', soft: '#fff1e6' },
  roads: { accent: '#0b7285', soft: '#e3f6f8' },
  transit: { accent: '#1971c2', soft: '#e7f1fc' }, // trains, trams, buses, ferries: shares the roads list and panel
  news: { accent: '#2f4bd6', soft: '#eef1ff' },
  schools: { accent: '#7048e8', soft: '#f1edff' },
  travel: { accent: '#0b7259', soft: '#e3f5ef' }, // where to go, month by month; each place also has its own page
  wild: { accent: '#3f7a2e', soft: '#e8f3e2' }, // where animals are seen (GBIF), and the animals around each suburb
};
const PLAN_FROM = 'schools';
const ONLY = 'VIC'; // the one state the site covers until 1.0.0 ships
const CATS = ['violence', 'property', 'road', 'missing', 'fire', 'drugs', 'rescue', 'scam', 'cyber', 'recall', 'wildlife', 'court', 'notice', 'other'];
// Finer crime type and case progress, read from the English headline and summary (other languages keep the broad type).
const SUBS = [['homicide', /murder|manslaughter|homicide|killed|fatal(ly)? (stab|shot|assault)|dies after|body found/i], ['stabbing', /stab|knife|machete/i], ['shooting', /\bshot\b|shooting|firearm|gunman|\bgun\b/i],
  ['dv', /domestic|family violence/i], ['sexual', /sexual|indecent|rape/i], ['robbery', /robbery|robbed|carjack|armed hold/i], ['burglary', /burglar|break-in|home invasion|aggravated burglary/i],
  ['arson', /arson|deliberately lit|suspicious fire|set alight|firebomb/i], ['assault', /assault|bashed|punched|attack/i]];
const STATUS = [['charged', /\bcharged\b|faces? court|refused bail|bail(ed)?\b|sentenced|jailed|pleads?/i], ['arrested', /arrest|in custody/i],
  ['appeal', /appeal|seek(ing)? (the )?(public|information|help)|cctv|identify|crime stoppers|witness/i], ['investigating', /investigat|probe|inquiry|detectives/i]];
const pick = (list, s) => list.find(([, re]) => re.test(s))?.[0] || '';
const subOf = (x) => ['violence', 'property', 'fire'].includes(x.category) && (x.lang || 'en') === 'en' ? pick(SUBS, `${x.title} ${x.summary || ''}`) : '';
const statusOf = (x) => (x.lang || 'en') === 'en' && ['violence', 'property', 'drugs', 'fire', 'scam', 'road'].includes(x.category) ? pick(STATUS, `${x.title} ${x.summary || ''}`) : '';
// Around a live incident: satellite heat nearby and the closest air station, both already loaded for the map.
function liveAround(x) {
  if (!x.at) return '';
  const heat = (hot?.points || []).filter((p) => p[3] <= 24 && km(x.at, [p[0], p[1]]) <= 10).length;
  const near = (air?.points || []).map((p) => ({ p, d: km(x.at, p.at) })).filter((o) => o.d <= 40).sort((a, b) => a.d - b.d)[0];
  if (!heat && !near) return '';
  return `<div class="d-around">
    ${hot ? `<div><small>${t().aroundHeat}</small><b>${num(heat)}</b><span>${t().aroundHeatSub}</span></div>` : ''}
    ${near ? `<div><small>${t().aroundAir}</small><b style="color:${AIR_C[near.p.cat]}">${t().airCat[near.p.cat]}</b><span>${esc(near.p.name)} · ${t().km.replace('{d}', Math.round(near.d))} · PM2.5 ${Math.round(near.p.pm25)}</span></div>` : ''}
  </div>`;
}
// "This area": the suburb's official crime band, and other reported cases nearby in the last 30 days.
function placeBox(x) {
  if (!x.at || !x.state) return '';
  const sub = !x.approx && x.place && stats?.suburbs.find((s) => s.state === x.state && s.name.toLowerCase() === x.place.toLowerCase());
  const since = Date.now() - 30 * 864e5;
  const near = (inc?.items || []).map((y, i) => ({ y, i })).filter(({ y }) => y.link !== x.link && y.at && +new Date(y.date) >= since
    && km(x.at, y.at) <= (x.approx ? 15 : 3) && (y.category !== 'fire' || subOf(y) === 'arson'))
    // the same story from two outlets counts once
    .filter(({ y }, n, a) => a.findIndex((o) => o.y.title.trim().toLowerCase() === y.title.trim().toLowerCase()) === n && y.title.trim().toLowerCase() !== (x.title || '').trim().toLowerCase());
  if (!sub?.band && !near.length) return '';
  return `<div class="box place-box"><h4>${x.approx ? t().pbCity.replace('{p}', esc(x.place)) : t().pbArea.replace('{p}', esc(x.place || stName(x.state)))}</h4>
    ${sub?.band ? `<p class="pb-band"><span class="dot" style="--c:var(${BAND_VARS[sub.band - 1]})"></span>${t().sCrime.replace('{s}', esc(sub.name)).replace('{b}', t().band[sub.band])}
      <button class="link" data-area="${esc(sub.name)}|${sub.state}">${t().sSeeArea}</button></p>` : ''}
    ${near.length ? `<p class="pb-sub">${t().pbNear.replace('{n}', near.length).replace('{r}', x.approx ? 15 : 3)}</p>
      ${near.slice(0, 3).map(({ y, i }) => `<button class="pb-row" data-inc-open="${i}"><span class="dot" style="--c:var(--c-${y.category})"></span><span>${esc(title(y))}</span><em>${rel(y.date)}</em></button>`).join('')}` : ''}
  </div>`;
}
// Grey placeholder rows while a large file loads, instead of an empty panel.
const skeleton = (n) => `<div class="skel" aria-busy="true" aria-label="${t().loading}">${'<div class="skel-row"><i></i><div><b></b><b></b></div></div>'.repeat(n)}</div>`;
// The agency's own photo of the spot, when the event comes with one.
function camBox(x) {
  return x.img ? `<figure class="cam"><img src="${esc(x.img)}" alt="" loading="lazy"><figcaption>${t().camOfficial} · ${esc(x.source || '')}</figcaption></figure>` : '';
}
const DIR_ZH = { Northbound: '北行', Southbound: '南行', Eastbound: '东行', Westbound: '西行', 'Both directions': '双向', 'All directions': '所有方向', Inbound: '进城方向', Outbound: '出城方向' };
const dirName = (d) => (!d || lang !== 'zh-Hans' ? d : d.replace(/^[A-Za-z ]+?(?= →|$)/, (m) => DIR_ZH[m.trim()] || m).replace('→', '往'));
const alsoTag = (x) => (x.also?.length ? `<span class="also">${t().alsoN.replace('{n}', x.also.length + 1)}</span>` : '');
const alsoBox = (x) => (x.also?.length ? `<div class="box also-box"><h4>${t().alsoTitle}</h4>${x.also.map((a) => `<a href="${esc(a.link)}" target="_blank" rel="noopener"><b>${esc(a.outlet)}${a.video ? ` · ${t().srcs.video}` : ''}</b><span>${esc(a.title)}</span></a>`).join('')}</div>` : '');
const typeLabel = (x) => { const k = subOf(x); return k ? t().sub[k] : t().cat[x.category]; };
const statusTag = (x) => { const k = statusOf(x); return k ? `<span class="st-tag st-${k}">${t().status[k]}</span>` : ''; };
const BAND_VARS = ['--b1', '--b2', '--b3', '--b4', '--b5'];
const LEVELS = ['emergency', 'watch', 'advice', 'info'];
const tz = 'Australia/Sydney';

// Chinese pages live under /zh/ (/zh/news/, ...) so search engines index both languages. The address
// decides the language when it says; otherwise the saved choice, then the browser's language.
// #toggle-goatcounter: stop (or restart) counting this browser, and say which, so the owner can tell.
{
  const now = optOutToggle();
  if (now) {
    const n = document.createElement('p');
    n.setAttribute('role', 'status');
    n.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;margin:0;padding:10px 16px;border-radius:10px;background:#1f2937;color:#fff;font:14px/1.4 system-ui,sans-serif;max-width:90vw;text-align:center';
    n.textContent = now === 'off' ? '这个浏览器的访问不再计入统计 · Visits from this browser are no longer counted' : '这个浏览器的访问重新计入统计 · Visits from this browser are counted again';
    document.addEventListener('DOMContentLoaded', () => document.body.append(n), { once: true });
    if (document.body) document.body.append(n);
    setTimeout(() => n.remove(), 6000);
  }
}
const ZH_PATH = /^\/zh(\/|$)/;
const pathNoLang = () => location.pathname.replace(ZH_PATH, '/');
const saved = localStorage.getItem('lang');
let lang = ZH_PATH.test(location.pathname) ? 'zh-Hans' : LANGS[saved] ? saved : navigator.language.startsWith('zh') ? 'zh-Hans' : 'en';
// The address of a section or page in the current language.
const urlFor = (k) => `${lang === 'zh-Hans' ? '/zh' : ''}/${k === 'wild' ? 'wildlife' : k}/`;
const OLD_TABS = { area: 'safety', stats: 'safety', media: 'news', wildlife: 'wild' };
const roadTab = () => tab === 'roads' || tab === 'transit'; // the two tabs drawn from the road and transit feeds
// Each section has its own address (/schools) so search engines can index it; old #hash links still work.
const tabFromUrl = () => { const h = pathNoLang().slice(1).replace(/\/$/, '') || location.hash.slice(1); return OLD_TABS[h] || h; };
const h0 = tabFromUrl();
let tab = h0 === 'travel' || h0 === 'wild' ? h0 : 'safety'; // 1.0 has Area safety and Travel; the other sections have no Victorian data yet, so old links land on safety
let src = '';
let watch = JSON.parse(localStorage.getItem('watch') || '[]'); // [{ n, st, at? }] places the user follows
// Earlier versions let "Near me" be saved as a place named "My location": a frozen GPS point. Drop those.
watch = Array.isArray(watch) ? watch.filter((w) => w?.n && !(w.st == null && /^(my location|我的位置)$/i.test(w.n))) : [];
// scope = a place plus a radius; every section then shows only what falls inside it. Finer than a state.
let scope = null; // { name, state, at: [lat, lon], r: km }
const RADII = [5, 10, 25, 50];
// The list follows the map: zoomed in to city level (and no suburb picked), it shows what is on screen.
let view = null, follow = true;
const inView = (at) => !!at && view.contains([at[1], at[0]]);
// Section search: every word must appear, in English or in the translated title and labels (中文搜索).
const kws = {}; // one search per section: a news search must not empty the emergencies list
let kw = '';
// Common Chinese search words and the English words headlines use, so a search in Chinese still finds
// stories whose Chinese translation hasn't loaded (or isn't available). Each word matches either form.
const ZH_WORDS = {
  车祸: 'crash|collision|smash|rollover', 撞车: 'crash|collision', 枪击: 'shooting|shot|gun', 刺伤: 'stab', 持刀: 'knife|stab',
  谋杀: 'murder', 命案: 'murder|homicide|death', 抢劫: 'robbery|robbed', 盗窃: 'theft|stolen|burglary', 入室: 'burglary|break-in|home invasion',
  失踪: 'missing', 毒品: 'drug', 诈骗: 'scam|fraud', 火灾: 'fire|blaze', 山火: 'bushfire|grassfire|fire', 洪水: 'flood',
  地震: 'earthquake', 热浪: 'heatwave', 风暴: 'storm', 家暴: 'domestic violence|family violence', 性侵: 'sexual|rape|indecent',
  袭击: 'assault|attack', 逮捕: 'arrest', 起诉: 'charged', 救援: 'rescue', 溺水: 'drown', 封路: 'closure|closed', 修路: 'roadworks',
};
const hit = (text, q) => { const h = text.toLowerCase().replace(/[.’']/g, ''); return q.replace(/[.’']/g, '').split(/\s+/).every((w) => h.includes(w) || (ZH_WORDS[w] && new RegExp(ZH_WORDS[w]).test(h))); };
const inScope = (at) => (scope ? !!at && km(scope.at, at) <= scope.r : !view || !follow || inView(at));
let range = 0, cat = '', here = null, selected = null; // selected = { kind: 'news'|'live', i }
let news = { items: [], live: [], sources: [], status: [] };
let stats = null, statsLoading = null, areaName = null, areaState = null;
// colourBy: '' colours suburbs by crime; a metric key (house, rent, cbd...) by that figure instead.
// 'fuel' is the petrol view: every station with its price, and no suburb colours.
let colourBy = [...METRIC_KEYS, 'fuel'].includes(new URLSearchParams(location.search).get('c')) ? new URLSearchParams(location.search).get('c') : '';
const MC_KEYS = ['', 'house', 'unit', 'rent', 'cbd', 'uni', 'train', 'income', 'green', 'road', 'ed', 'edWait', 'age', 'rented'];
let lastUni = UNI_KEYS.includes(colourBy) ? colourBy : 'unimelb';
let rankState = 'VIC', rankType = ''; // Victoria first: it is the state with full suburb pages ('' = all of Australia)
// Recent incidents (reported cases from police and media, kept 90 days) shown in Area safety.
let inc = null, incDays = 30, incSub = '', incMore = 0;
let map = null, markers = [];
let media = { items: [], feeds: [] }, mediaLang = '';
const listOf = (kind) => (kind === 'inc' ? inc?.items || [] : kind === 'news' ? news.items : kind === 'media' ? media.items : kind === 'road' ? roads.items : kind === 'school' ? schools?.schools || [] : news.live);
const t = () => T[lang];

// Building an Intl formatter is slow (lists call these hundreds of times a render), so keep one per setting.
const fmtCache = new Map();
const formatter = (kind, loc, o) => {
  const k = `${kind}|${loc}|${tz}|${JSON.stringify(o)}`;
  let f = fmtCache.get(k);
  if (!f) { f = kind === 'rel' ? new Intl.RelativeTimeFormat(loc, o) : new Intl.DateTimeFormat(loc, { timeZone: tz, ...o }); fmtCache.set(k, f); }
  return f;
};
const fmt = (iso, o) => formatter('dt', lang, o).format(new Date(iso));
const dayKey = (d) => formatter('dt', 'en-CA', {}).format(d);
// Agency status lines in Chinese: known phrases, each part of "Closed · Avoid the area" on its own,
// then road impacts, then the translated text as a last resort.
const statusName = (st) => {
  if (lang !== 'zh-Hans' || !st) return st;
  const zh = zhStatus(st, (p) => (t().impacts[p] ? t().impacts[p] : zhImpact(p)));
  return zh ?? title({ title: st, lang: 'en' });
};
const kindName = (k) => (!k || t().kinds[k] ? t().kinds[k] || k : lang === 'zh-Hans' ? zhKind(k) ?? k : k);
// Road impact text: fixed phrases from a dictionary, the patterned ones by rule.
const impactName = (k) => t().impacts[k] || (lang === 'zh-Hans' ? zhImpact(k) ?? k : k);
const stName = (st) => t().states[st] || st;
// "12 min ago" for the last day, then a date: what matters for live items is how fresh they are.
const rel = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  const rtf = formatter('rel', lang, { numeric: 'auto', style: 'short' });
  if (m < 60) return rtf.format(-Math.max(m, 1), 'minute');
  if (m < 24 * 60) return rtf.format(-Math.round(m / 60), 'hour');
  return fmt(iso, { day: 'numeric', month: 'short' });
};
// "6:19 pm" today; with the date once the data is from an earlier day, so old data never looks fresh.
const updAt = (iso) => (dayKey(new Date(iso)) === dayKey(new Date()) ? fmt(iso, { hour: 'numeric', minute: '2-digit' }) : fmt(iso, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }));
// English singular where it exists ("1 item"); other languages have one form.
const tn = (k, n) => (n === 1 && t()[k + '1']) || t()[k];
const num = (n) => Number(n).toLocaleString(lang);

// ---------- cover art ----------
// Each card shows a small map of where it happened (rendered from our own map tiles, like a Google Maps
// place photo), with an icon badge for the type. Items with no location get a coloured tile instead.
// Icons: Lucide (ISC licence), inlined.
const P = (d) => d.map((x) => (x.startsWith('<') ? x : `<path d="${x}"/>`)).join('');
const ICON = {
  pin: P(['M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0', '<circle cx="12" cy="10" r="3"/>']),
  search: P(['m21 21-4.34-4.34', '<circle cx="11" cy="11" r="8"/>']),
  violence: P(['M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z', 'M12 8v4', 'M12 16h.01']),
  property: P(['M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8', 'M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z']),
  road: P(['M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2', '<circle cx="7" cy="17" r="2"/>', 'M9 17h6', '<circle cx="17" cy="17" r="2"/>']),
  missing: P(['<circle cx="10" cy="7" r="4"/>', 'M10.3 15H7a4 4 0 0 0-4 4v2', '<circle cx="17" cy="17" r="3"/>', 'm21 21-1.9-1.9']),
  fire: P(['M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z']),
  drugs: P(['m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z', 'm8.5 8.5 7 7']),
  scam: P(['<rect x="5" y="2" width="14" height="20" rx="2"/>', 'M12 7v4', 'M12 15h.01']),
  cyber: P(['<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>', 'M7 11V7a5 5 0 0 1 10 0v4']),
  recall: P(['M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z', 'M3 6h18', 'M12 10v4', 'M12 18h.01']),
  wildlife: P(['M16 7h.01', 'M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20', 'm20 7 2 .5-2 .5', 'M10 18v3', 'M14 17.75V21', 'M7 18a6 6 0 0 0 3.84-10.61']),
  notice: P(['M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z', 'M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14', 'M8 6v8']),
  other: P(['<circle cx="12" cy="12" r="10"/>', 'M12 16v-4', 'M12 8h.01']),
  rescue: P(['<circle cx="12" cy="12" r="10"/>', '<circle cx="12" cy="12" r="4"/>', 'm4.93 4.93 4.24 4.24', 'm14.83 9.17 4.24-4.24', 'm14.83 14.83 4.24 4.24', 'm9.17 14.83-4.24 4.24']),
  court: P(['m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z', 'm2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z', 'M7 21h10', 'M12 3v18', 'M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2']),
  live: P(['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3', 'M12 9v4', 'M12 17h.01']),
  train: P(['<rect x="4" y="3" width="16" height="16" rx="2"/>', 'M4 11h16', 'M12 3v8', 'm8 19-2 3', 'm18 22-2-3', 'M8 15h.01', 'M16 15h.01']),
  bus: P(['M8 6v6', 'M15 6v6', 'M2 12h19.6', 'M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3', '<circle cx="7" cy="18" r="2"/>', 'M9 18h5', '<circle cx="16" cy="18" r="2"/>']),
  ferry: P(['M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1', 'M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76', 'M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6', 'M12 10v4', 'M12 2v3']),
  roadworks: P(['<rect x="2" y="6" width="20" height="8" rx="1"/>', 'M17 14v7', 'M7 14v7', 'M17 3v3', 'M7 3v3', 'M10 14 2.3 6.3', 'm14 6 7.7 7.7', 'm8 6 8 8']),
  flood: P(['M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1', 'M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1', 'M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1']),
  closure: P(['<circle cx="12" cy="12" r="10"/>', 'm4.9 4.9 14.2 14.2']),
  heart: P(['M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5']),
  school: P(['M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z', 'M22 10v6', 'M6 12.5V16a6 3 0 0 0 12 0v-3.5']),
  event: P(['<rect x="3" y="4" width="18" height="18" rx="2"/>', 'M16 2v4', 'M8 2v4', 'M3 10h18']),
};
ICON.tram = ICON.train; ICON.hazard = ICON.live; ICON.incident = ICON.road;
const icon = (k, size = 16) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || ICON.other}</svg>`;
function coverKey(item, kind) {
  if (kind === 'live') return /fire|burn/i.test(item.kind) ? 'fire' : /flood/i.test(item.kind) ? 'flood' : /mva|transport|road|accident/i.test(item.kind) ? 'road' : 'live';
  if (kind === 'road') return item.type === 'river' ? 'flood' : item.type;
  return item.category || 'other';
}
function coverColor(item, kind) {
  if (kind === 'live') return css(`--l-${item.level}`);
  if (kind === 'road') return { incident: '#e03131', closure: '#c92a2a', flood: '#1c7ed6', hazard: '#f08c00', roadworks: '#e8590c', event: '#7048e8', train: '#2f4bd6', tram: '#16865a', bus: '#c2255c', ferry: '#0b7285' }[item.type] || '#0b7285';
  return css(`--c-${item.category || 'other'}`);
}
const STATE_CENTRE = { NSW: [-32.5, 147], VIC: [-37, 144.5], QLD: [-22, 145], SA: [-31, 136], WA: [-26, 121], TAS: [-42, 146.6], ACT: [-35.4, 149.05], NT: [-19.5, 133.5] };
let sceneId = 0;
const hashStr = (x) => { let h = 7; for (const c of String(x)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
// Headlines stay in the publisher's language; in Chinese mode a link opens the story through Google Translate.
// ---------- title translation ----------
// Uses the browser's own on-device Translator API (Chrome 138+): free, no key, titles never leave the device.
// Other browsers keep the original title plus the "machine translation" link.
// v2: v1 could hold on-device guesses saved before the server's translations arrived.
const TR_KEY = 'tr-zh-v2';
try { localStorage.removeItem('tr-zh-v1'); } catch { /* storage off */ }
const trCache = new Map(Object.entries(JSON.parse(localStorage.getItem(TR_KEY) || '{}')));
// The on-device model is weaker (it gave 'rafters' as roof beams), so it waits for the server's file
// and only translates what that file lacks.
const trQueue = new Set(); const translators = {}; let trBusy = false, trSave = 0, trServer = false;
// Titles are translated into the reader's language: Chinese mode translates everything not in Chinese,
// English mode translates the SBS language programmes (Thai, Korean, ...) into English.
const trTo = () => (lang === 'zh-Hans' ? 'zh' : 'en');
const trKey = (t0) => (trTo() === 'zh' ? t0 : `en|${t0}`);
// `verbatim` items (Tasmania and NT police) may not be changed under their terms, so they are never translated.
const wants = (x) => { const from = (x?.lang || 'en').split('-')[0]; return !!x?.title && !x.verbatim && from !== trTo() && !(trTo() === 'zh' && from === 'zh'); };
function title(x) {
  if (lang === 'zh-Hans' && x?.source === 'Geoscience Australia' && x.mag != null) {
    const m = x.title.match(/(\d+) km ([NSEW]{1,3}) of (.+?), ([A-Z]{2,3})$/);
    const DIR = { N: '北', S: '南', E: '东', W: '西', NE: '东北', NW: '西北', SE: '东南', SW: '西南', NNE: '北偏东', ENE: '东偏北', ESE: '东偏南', SSE: '南偏东', SSW: '南偏西', WSW: '西偏南', WNW: '西偏北', NNW: '北偏西' };
    return `${x.mag} 级地震${m ? ` · ${m[3]} ${DIR[m[2]] ? DIR[m[2]] + '方' : m[2]} ${m[1]} 公里，${stName(m[4])}` : x.place ? ` · ${x.place}` : ''}`;
  }
  if (lang === 'zh-Hans' && x?.source === 'Bureau of Meteorology' && x.kind && !/flood/i.test(x.kind)) return `${stName(x.state)}${kindName(x.kind)}`;
  if (!wants(x)) return x?.title || '';
  const hit = trCache.get(trKey(x.title)); if (hit) return hit;
  trQueue.add(x); if (!trBusy && trServer) setTimeout(runTr, 0);
  return x.title;
}
async function translatorFor(from, to = trTo()) {
  if (!('Translator' in self)) return null;
  const k = `${from}>${to}`;
  if (k in translators) return translators[k];
  translators[k] = null;
  try {
    const opt = { sourceLanguage: from, targetLanguage: to };
    const a = await Translator.availability(opt);
    // 'downloadable' needs a click first; the language switch counts as one (see primeTr).
    if (a === 'available' || (a !== 'unavailable' && navigator.userActivation?.isActive)) translators[k] = await Translator.create(opt);
  } catch { /* unsupported pair or no gesture: keep originals */ }
  return translators[k];
}
async function runTr() {
  trBusy = true; let done = 0; const to = trTo();
  while (trQueue.size && trTo() === to) {
    const x = trQueue.values().next().value; trQueue.delete(x);
    if (trCache.has(trKey(x.title)) || !wants(x)) continue;
    const tr = await translatorFor((x.lang || 'en').split('-')[0], to);
    if (!tr) continue;
    try { trCache.set(trKey(x.title), await tr.translate(x.title)); done++; } catch { /* skip this one */ }
    if (done % 12 === 0) render();
  }
  trBusy = false;
  if (done) {
    render(); if (selected) renderDetail();
    clearTimeout(trSave); trSave = setTimeout(() => { const e = [...trCache].slice(-2500); localStorage.setItem(TR_KEY, JSON.stringify(Object.fromEntries(e))); }, 1000);
  }
  if (trQueue.size && trTo() !== to) runTr();
}
// Called inside the language click so a first-time model download is allowed to start.
function primeTr() {
  if (!('Translator' in self)) return;
  if (lang === 'zh-Hans') translatorFor('en');
  else for (const l of new Set(media.items.map((x) => (x.lang || 'en').split('-')[0]))) if (l !== 'en') translatorFor(l, 'en');
}
function trLink(x, cls = '') {
  const gt = LANGS[lang].gt, from = x.lang || 'en';
  if (!x.link || x.video || gt === 'en' || from.startsWith('zh')) return '';
  return `<a${cls ? ` class="${cls}"` : ''} href="https://translate.google.com/translate?sl=auto&tl=${gt}&u=${encodeURIComponent(x.link)}" target="_blank" rel="noopener">${t().translate} ↗</a>`;
}
function cover(item, kind, big = false) {
  if (item.video) return `<div class="cover ${big ? 'big' : 'sm'} is-video" style="--c:${coverColor(item, kind)}"><img alt="" loading="lazy" src="https://i.ytimg.com/vi/${encodeURIComponent(item.video)}/${big ? 'hqdefault' : 'mqdefault'}.jpg"><span class="play" aria-hidden="true"></span></div>`;
  const c = coverColor(item, kind), k = coverKey(item, kind);
  const size = big ? 'big' : 'sm';
  // No exact place but a known state: show the state, zoomed out, marked as approximate.
  const approx = (!item.at && (STATE_CENTRE[item.state] || (!item.state && kind !== 'live' && kind !== 'road' && [-27, 134]))) || (item.approx && item.at);
  const at = item.at || approx;
  const z = item.at ? (item.approx ? (big ? 10 : 9) : big ? 14 : 13) : !item.state ? (big ? 3 : 2) : big ? 5 : 4;
  const key = at ? `${size}:${z}:${at[0].toFixed(3)},${at[1].toFixed(3)}` : '';
  const img = key && thumbCache.get(key);
  return `<div class="cover ${size}${key ? '' : ' plain'}${approx ? ' is-approx' : ''}" style="--c:${c}" ${key ? `data-thumb="${key}" data-at="${at[0]},${at[1]}" data-z="${z}"` : ''}>${approx ? `<span class="approx">${!item.at && !item.state ? t().national : t().approx}</span>` : ''}
    ${key ? `<img alt="" ${img ? `src="${img}"` : ''}>` : scene(k, hashStr(item.title), `g${++sceneId}`)}
    <span class="badge">${icon(k, big ? 18 : 15)}</span>
  </div>`;
}

// One hidden map renders the thumbnails, one at a time. Finished thumbnails are kept in localStorage
// (newest 120, about 1-2 MB) so the next visit shows them at once instead of drawing them again.
const THUMB_PREFIX = 'th1:', THUMB_MAX = 120;
const thumbCache = {
  mem: new Map(),
  get(k) {
    if (this.mem.has(k)) return this.mem.get(k);
    let v = null; try { v = localStorage.getItem(THUMB_PREFIX + k); } catch {}
    if (v) this.mem.set(k, v);
    return v;
  },
  has(k) { return !!this.get(k); },
  set(k, v) {
    this.mem.set(k, v);
    try {
      const idx = JSON.parse(localStorage.getItem('th1') || '[]').filter((x) => x !== k);
      idx.push(k);
      while (idx.length > THUMB_MAX) localStorage.removeItem(THUMB_PREFIX + idx.shift());
      for (;;) {
        try { localStorage.setItem(THUMB_PREFIX + k, v); break; } catch { // storage full: drop the oldest half and retry once
          if (idx.length < 4) return; idx.splice(0, idx.length >> 1).forEach((x) => localStorage.removeItem(THUMB_PREFIX + x));
        }
      }
      localStorage.setItem('th1', JSON.stringify(idx));
    } catch {}
  },
};
const thumbQueue = [];
let thumbMaps = {}, thumbBusy = false;
function thumbMap(big) {
  const k = big ? 'big' : 'sm';
  if (thumbMaps[k]) return thumbMaps[k];
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;left:-9999px;top:0;width:${big ? 720 : 176}px;height:${big ? 280 : 176}px`;
  document.body.append(el);
  const m = new maplibregl.Map({ container: el, style: 'https://tiles.openfreemap.org/styles/positron', interactive: false, attributionControl: false, preserveDrawingBuffer: true, fadeDuration: 0, center: [134, -28], zoom: 3 });
  thumbMaps[k] = new Promise((res) => m.on('load', () => { tintMap(m); res(m); }));
  return thumbMaps[k];
}
// Render thumbnails only for covers scrolled into view.
const thumbIO = 'IntersectionObserver' in window && new IntersectionObserver((es) => {
  for (const e of es) {
    if (!e.isIntersecting) continue;
    const el = e.target; thumbIO.unobserve(el);
    const key = el.dataset.thumb, img = thumbCache.get(key);
    if (img) { el.querySelector('img').src = img; continue; }
    queueThumb(key, el.dataset.at.split(',').map(Number), el.classList.contains('big'), true, +el.dataset.z);
  }
}, { rootMargin: '200px' });
function watchThumbs() {
  document.querySelectorAll('.cover[data-thumb]').forEach((el) => {
    const img = thumbCache.get(el.dataset.thumb);
    if (img) el.querySelector('img').src = img; else if (thumbIO) thumbIO.observe(el);
  });
}
function queueThumb(key, at, big, front, z) {
  if (!window.maplibregl || thumbQueue.some((q) => q.key === key)) return;
  thumbQueue[front ? 'unshift' : 'push']({ key, at, big, z });
  pumpThumbs();
}
async function pumpThumbs() {
  if (thumbBusy) return;
  thumbBusy = true;
  while (thumbQueue.length) {
    // One thumbnail per idle moment: drawing and encoding several in a row blocked taps and scrolling.
    await new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 1500 }) : setTimeout(r, 50)));
    const { key, at, big, z } = thumbQueue.shift() || {};
    if (!key || thumbCache.has(key)) continue;
    const m = await thumbMap(big);
    // Wait for the frame after every tile for this view has drawn; capturing earlier gives a blank image.
    await new Promise((r) => { m.once('idle', r); m.jumpTo({ center: [at[1], at[0]], zoom: z || (big ? 14 : 13) }); m.triggerRepaint(); });
    // Encoded off the main thread (toBlob), then kept as a data URL so it can be cached in localStorage.
    const blob = await new Promise((r) => m.getCanvas().toBlob(r, 'image/webp', 0.82));
    if (!blob) continue;
    const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
    thumbCache.set(key, url);
    document.querySelectorAll(`[data-thumb="${key}"] img`).forEach((im) => { im.src = url; });
  }
  thumbBusy = false;
}

// Position of the open item in the list it came from, for "3 of 40" and prev/next.
function visibleList() {
  if (!selected) return [];
  if (roadTab()) return roadItems().map(({ kind, i }) => ({ kind, i }));
  if (selected.kind === 'inc') return incFiltered().map(({ i }) => ({ kind: 'inc', i }));
  return selected.kind === 'live' ? liveSorted().map((x) => ({ kind: 'live', i: news.live.indexOf(x) })) : newsFiltered(false).map(({ kind, i }) => ({ kind, i }));
}
function detailPos() {
  const l = visibleList(), i = l.findIndex((o) => o.kind === selected?.kind && o.i === selected?.i);
  return { i: i + 1, n: l.length, list: l, at: i };
}
// Phones give an open detail sheet its own history step. When the sheet closes some other way, we step
// back over it ourselves; history.back() is asynchronous, so a URL pushed meanwhile waits for it to land.
let backing = null;
function dropDetailStep() {
  if (backing || !history.state?.detail) return;
  backing = new Promise((done) => addEventListener('popstate', () => { backing = null; done(); syncUrl(); }, { once: true }));
  history.back();
}
function pushUrl(u, state = null) {
  if (backing) backing.then(() => history.pushState(state, '', u));
  else history.pushState(state, '', u);
}
// Closing About or Sources opened from the app steps back to where the reader was, so Back doesn't reopen it.
// A page opened straight from a link has nothing to step back to inside the site: swap the address instead.
function closePage() {
  if (history.state?.page) { history.back(); return; }
  history.replaceState(null, '', urlFor(tab) + location.search); showPage(null);
}
function renderDetail() {
  const item = selected && listOf(selected.kind)[selected.i];
  // Phones: however the detail closed (tab, filter, search, close button), drop its history step too,
  // or the next Back press would do nothing.
  if (!item && narrow()) dropDetailStep();
  $('detail').hidden = !item;
  document.querySelector('.panel').classList.toggle('has-detail', !!item);
  if (item) { $('detail').innerHTML = selected.kind === 'school' ? schoolDetail(item, selected.i) : detailHtml(item, selected.kind === 'inc' ? (item.src === 'media' ? 'media' : 'news') : selected.kind); watchThumbs(); }
  applySchoolLayer();
}
function detailHtml(item, kind) {
  const facts = [
    [t().dWhat, kind === 'live' ? kindName(item.kind) : kind === 'road' ? t().roadTypes[item.type] || item.kind : typeLabel(item)],
    ...(statusOf(item) ? [[t().dStatus, t().status[statusOf(item)]]] : []),
    // Exact-place live items drop the mini-map cover (the real map shows them), so the warning level moves here.
    ...(kind === 'live' && item.level ? [[t().dLevel, t().level[item.level]]] : []),
    [t().dWhere, !item.at && !item.state && !item.place ? t().national : [item.place, stName(item.state)].filter(Boolean).join(', ') + (item.approx ? ` (${t().approxCity})` : !item.at && item.state ? ` (${t().approxArea})` : '')],
    [t().dWhen, item.date ? fmt(item.date, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''],
    [t().dSource, item.source || item.outlet],
    ...(kind === 'road' ? [[t().dDir, dirName(item.dir)], [t().dSince, item.since && item.since !== item.date ? fmt(item.since, { day: 'numeric', month: 'short', year: new Date(item.since).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined, hour: 'numeric', minute: '2-digit' }) : ''],
      [t().dDelay, statusName(item.delay)], [t().dLga, item.lga]] : []),
  ].filter((f) => f[1]);
  let around = '';
  if (item.at && !item.approx) {
    // Nearest police station only matters for crime; a fire or a storm needs 000, not a station address.
    spGroup = 'crime';
  const crime = kind !== 'live' && ['violence', 'property', 'missing', 'drugs', 'scam'].includes(item.category);
    const st = crime && places?.police.map((p) => ({ p, d: km(item.at, p.at) })).sort((a, b) => a.d - b.d)[0];
    const cr = crashes ? crashes.points.filter((p) => Math.abs(p[0] - item.at[0]) < 0.02 && Math.abs(p[1] - item.at[1]) < 0.025 && km(item.at, p) <= 2).length : null;
    if (!st && !(cr != null && crashes?.sources[item.state] && (item.category === 'road' || /crash|accident|mva|transport/i.test(item.kind || '')))) around = '';
    else around = `<div class="d-around">
      ${st ? `<div><small>${t().nearPolice}</small><b>${esc(st.p.name)}</b><span>${t().km.replace('{d}', st.d < 1 ? '<1' : Math.round(st.d))}</span></div>` : ''}
      ${cr != null && crashes.sources[item.state] && (item.category === 'road' || /crash|accident|mva|transport/i.test(item.kind || '')) ? `<div><small>${t().dCrashes}</small><b>${num(cr)}</b><span>${t().crashYears.replace('{y}', crashes.sources[item.state])}</span></div>` : ''}
    </div>`;
  }
  return `<div class="detail">
    <header class="d-head"><button class="icon-btn" data-close aria-label="${t().close}">✕</button>
      <span class="d-kind"><span class="dot" style="--c:${kind === 'live' ? css(`--l-${item.level}`) : css(`--c-${item.category}`)}"></span>${esc(facts[0]?.[1] || '')}</span>
      <span class="d-count">${t().dOf.replace('{i}', detailPos().i).replace('{n}', detailPos().n)}</span>
      <button class="icon-btn" data-step="-1" aria-label="${t().prev}">‹</button><button class="icon-btn" data-step="1" aria-label="${t().next}">›</button></header>
    <div class="d-scroll">
    <h2 class="d-title">${esc(title(item))}</h2>${title(item) !== item.title ? `<p class="d-orig" lang="${item.lang || 'en'}">${esc(item.title)}</p>` : ''}
    ${item.video ? `<div class="d-video" data-video="${esc(item.video)}"><img alt="" src="https://i.ytimg.com/vi/${encodeURIComponent(item.video)}/hqdefault.jpg">
      <div class="dv-actions"><a class="btn" href="https://www.youtube.com/watch?v=${encodeURIComponent(item.video)}" target="_blank" rel="noopener">${t().watchYt} ↗</a><button class="btn ghost" data-play>${t().playHere}</button></div>
</div><p class="dv-note">${t().videoNote}</p>` : ''}
    <div class="d-cover"${item.video || (item.at && !item.approx && (kind === 'live' || kind === 'road')) || (!item.at && !item.state) ? ' hidden' : ''}>${cover(item, kind, true)}<span class="d-badge">${kind === 'media' ? t().srcMedia : kind === 'live' ? t().level[item.level] : kind === 'road' ? t().roadTypes[item.type] || '' : t().srcPolice}</span></div>
    <dl class="d-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${item.summary || item.status ? `<p class="d-text">${esc(item.summary || item.status.split(' · ').map(statusName).join(' · '))}</p>` : ''}
    ${kind === 'road' && item.desc ? `<p class="d-desc">${esc(title({ title: item.desc.trim(), lang: 'en' }))}</p>` : ''}
    ${kind === 'road' || kind === 'live' ? camBox(item) : ''}
    ${alsoBox(item)}
    ${kind === 'live' ? liveAround(item) : ''}
    ${kind === 'news' || kind === 'media' ? placeBox(item) : ''}
    ${around}
    <div class="d-actions"${item.video ? ' hidden' : ''}><a class="btn" href="${esc(item.link)}" target="_blank" rel="noopener">${kind === 'media' ? t().story : kind === 'live' || kind === 'road' ? t().open : t().read} ↗</a>${trLink(item, 'btn ghost')}
      ${item.at && !item.approx ? `<button class="btn ghost" data-zoom>${t().dZoom}</button>` : ''}</div>
  </div></div>`;
}

// What is filtered, by name: each one removable on its own, plus one reset (Baymard: applied-filter summary).
function applied(list, k) {
  const on = list.filter(Boolean);
  if (!on.length) return '';
  return `<span class="applied">${on.map(([f, label]) => `<button class="achip" data-unset="${f}" aria-label="${t().remove} ${esc(label)}">${esc(label)}<span aria-hidden="true">×</span></button>`).join('')}${on.length > 1 ? `<button class="link" data-clear="${k}">${t().clearAll}</button>` : ''}</span>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-unset]'); if (!b) return;
  const f = b.dataset.unset;
  if (f === 'range') range = 0; else if (f === 'src') src = ''; else if (f === 'ml') mediaLang = ''; else if (f === 'cat') cat = '';
  else if (f === 'here') { here = null; } else if (f === 'lv') liveLevel = ''; else if (f === 'lt') liveType = '';
  else if (f === 'q') { kw = kws[tab] = ''; $('q').value = ''; }
  selected = null; renderDetail(); render();
});
// ---------- news ----------
// Police releases and media headlines in one list; each item carries its kind.
function newsFiltered(skipCat) {
  const q = kw;
  const st = $('state').value;
  const since = range ? Date.now() - range * 864e5 : 0;
  const ok = (i) => (!st || i.state === st) && inScope(i.at) && (skipCat || !cat || i.category === cat) &&
    (!since || new Date(i.date) >= since) && (!q || hit(`${i.title} ${title(i)} ${i.summary || ''} ${i.place || ''} ${stName(i.state)} ${i.outlet || ''} ${typeLabel(i) || ''}`, q));
  const police = src === 'media' || src === 'video' ? [] : news.items.filter(ok).map((x) => ({ kind: 'news', i: news.items.indexOf(x), x }));
  spGroup = 'media';
  const med = src === 'police' ? [] : media.items.filter((x) => (src !== 'video' || x.video) && (!mediaLang || x.lang === mediaLang) && ok(x)).map((x) => ({ kind: 'media', i: media.items.indexOf(x), x }));
  return [...police, ...med].sort((a, b) => (b.x.date || '').localeCompare(a.x.date || ''));
}

function newsCard({ kind, i: id, x: i }) {
  if (kind === 'media') return mediaCard(i, id);
  const gt = LANGS[lang].gt;
  const dist = here && i.at && !i.approx ? `<span class="dist">${t().km.replace('{d}', Math.round(km(here, i.at)))}</span>` : '';
  const sel = selected?.kind === 'news' && selected.i === id;
  return `<article tabindex="0" class="card has-cover${sel ? ' sel' : ''}" data-kind="news" data-i="${id}">${cover(i, 'news')}<div class="card-main">
    <div class="card-top"><span class="dot" style="--c:var(--c-${i.category})"></span><b>${typeLabel(i)}</b>${statusTag(i)}
      ${i.place ? `<span class="sep"></span><span>${esc(i.place)}</span>` : ''}<span class="sep"></span><span>${stName(i.state)}</span>
      ${dist}<span class="src police">${t().srcPolice}</span><time title="${fmt(i.date, { hour: 'numeric', minute: '2-digit' })}">${rel(i.date)}</time></div>
    <h3>${esc(title(i))}</h3>
    <p>${esc(i.summary)}</p>
    <div class="card-foot"><span>${esc(i.source)}</span>
      <a href="${esc(i.link)}" target="_blank" rel="noopener">${t().read} ↗</a>
      ${gt !== 'en' ? `<a href="https://translate.google.com/translate?sl=en&tl=${gt}&u=${encodeURIComponent(i.link)}" target="_blank" rel="noopener">${t().translate} ↗</a>` : ''}</div>
  </div></article>`;
}

let newsLimit = 80, newsSig = '', nObs = null;
document.addEventListener('click', (e) => { if (!e.target.closest('[data-nmore]')) return; newsLimit += 80; renderNews(); requestAnimationFrame(watchThumbs); });
function renderNews() {
  const langs = [...new Set(media.items.map((x) => x.lang))];
  $('npills').innerHTML = pill('range', range, [1, 7, 30, 0].map((r) => [r, t().range[r]]), 0, t().pTime)
    // Only the kinds of source that have items (no news outlet passed the terms check, see media-feeds.mjs).
    + pill('src', src, ['', 'police', ...(media.items.some((x) => !x.video) ? ['media'] : []), ...(media.items.some((x) => x.video) ? ['video'] : [])].map((k) => [k, t().srcs[k]]), '', t().pSource)
    + (src !== 'police' && langs.length > 1 ? pill('lang', mediaLang, ['', ...langs].map((l) => [l, l ? t().langNames[l] || l : t().allLangs]), '', t().pLang) : '');
  const base = newsFiltered(true);
  const counts = Object.fromEntries(CATS.map((c) => [c, base.filter((i) => i.x.category === c).length]));
  $('cats').innerHTML = `<button class="chip ${!cat ? 'on' : ''}" aria-pressed="${!cat}" data-c="">${t().all} <em>${base.length}</em></button>` +
    CATS.filter((c) => counts[c] || c === cat).map((c) =>
      `<button class="chip ${c === cat ? 'on' : ''}" aria-pressed="${c === cat}" data-c="${c}"><span class="dot" style="--c:var(--c-${c})"></span>${t().cat[c]} <em>${counts[c]}</em></button>`).join('');
  let items = newsFiltered(false);
  // A story placed only at a city's centre (approx) has no real distance: it sorts as if 15 km further away.
  const away = (x) => (x.at ? km(here, x.at) + (x.approx ? 15 : 0) : 1e9);
  if (here) items = [...items].sort((a, b) => away(a.x) - away(b.x));
  const today = dayKey(new Date()), yest = dayKey(new Date(Date.now() - 864e5));
  // Draw 80 cards at a time (600+ cards at once froze the page after every map move); more load on scroll.
  const sig = `${kw}|${cat}|${range}|${src}|${mediaLang}|${$('state').value}|${!!here}|${scope?.name || ''}`;
  if (sig !== newsSig) { newsSig = sig; newsLimit = 80; }
  let html = '', last = '';
  for (const it of items.slice(0, newsLimit)) {
    const i = it.x, k = dayKey(new Date(i.date));
    if (!here && k !== last) {
      html += `<h4 class="day">${k === today ? t().today : k === yest ? t().yesterday : fmt(i.date, { weekday: 'short', day: 'numeric', month: 'short' })}</h4>`;
      last = k;
    }
    html += newsCard(it);
  }
  if (items.length > newsLimit) html += `<button class="more show-all" data-nmore>${t().showMore.replace('{n}', Math.min(80, items.length - newsLimit))}</button>`;
  $('list').innerHTML = html || emptyMsg(t().noResults, () => newsFiltered(false).length);
  const mb = $('list').querySelector('[data-nmore]');
  if (mb) { nObs ??= new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { nObs.unobserve(e.target); e.target.click(); } }), { rootMargin: '400px' }); nObs.observe(mb); }
  const on = [range && ['range', t().range[range]], src && ['src', t().srcs[src]], mediaLang && ['ml', t().langNames[mediaLang] || mediaLang],
    cat && ['cat', t().cat[cat]], here && ['here', t().near], kw && ['q', `“${kw}”`]];
  $('meta').innerHTML = `${tn('count', items.length).replace('{n}', items.length)}${applied(on, 'news')}${news.updated ? `<span class="upd">${t().updated.replace('{t}', updAt(news.updated))}</span>` : ''}`;
}

// ---------- live ----------
function liveSorted() {
  const q = kw;
  const st = $('state').value;
  return news.live.filter((x) => (!st || x.state === st) && inScope(x.at) && (liveLevel ? x.level === liveLevel : liveMinor || q || x.level !== 'info') && (!liveType || coverKey(x, 'live') === liveType) && (!q || hit(`${x.title} ${title(x)} ${x.kind} ${kindName(x.kind)} ${x.place || ''} ${stName(x.state)}`, q)))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || (b.date || '').localeCompare(a.date || ''));
}
function liveCard(x) {
  const id = news.live.indexOf(x);
  const sel = selected?.kind === 'live' && selected.i === id;
  return `<article tabindex="0" class="card has-cover${sel ? ' sel' : ''}" data-kind="live" data-i="${id}">${cover(x, 'live')}<div class="card-main">
    <div class="card-top"><span class="lvl ${x.level}" style="--lc:var(--l-${x.level})">${t().level[x.level]}</span>
      <b>${esc(kindName(x.kind))}</b><span class="sep"></span><span>${stName(x.state)}</span>
      ${x.date ? `<time>${rel(x.date)}</time>` : ''}</div>
    <h3>${esc(title(x))}</h3>
    ${x.status ? `<p>${esc(statusName(x.status))}</p>` : ''}
    <div class="card-foot"><span>${esc(x.source)}</span><a href="${esc(x.link)}" target="_blank" rel="noopener">${t().open} ↗</a></div>
  </div></article>`;
}
let liveLevel = '', liveType = '';
// Routine incidents (the "Incident" level: most are small fires being handled) stay folded under "All"
// so warnings people must act on are not lost among them; one button at the end shows them.
let liveMinor = false;
// Satellite hotspots (DEA). Shown on the live tab as a glow layer, with a summary card above the list.
let hot = null, hotOn = true, hotHours = 6; // 6 h by default: a day of hotspots covers the whole north
// Map layers per section, switched from one floating panel (like the layer button on Google Maps / Windy).
let air = null, cams = null;
// Beach water starts on in the swimming season (Nov–Mar), when most beach visits and drownings happen (Royal Life Saving).
const summer = () => [10, 11, 0, 1, 2].includes(new Date().getMonth());
const lay = { air: true, crash: false, cam: true, beach: summer() }; // crash heat off by default: it hid the live alerts
const AIR_C = ['', '#2f9e44', '#e0a100', '#f76707', '#e03131', '#862e9c'];
const LAYERS = { live: ['hot', 'air', 'beach'], roads: ['crash', 'cam'] };
const layOn = (k) => (k === 'hot' ? hotOn : lay[k]);
// Which states each dataset covers; used to warn before and after a state is picked.
// live: state emergency services we read; roads: live road and transit feeds.
const COVER = { beach: ['NSW'], live: ['NSW', 'QLD'], roads: ['SA', 'WA'], transit: ['QLD', 'SA'], schools: ['NSW', 'VIC', 'QLD'], safety: ['NSW', 'VIC', 'QLD', 'SA', 'ACT', 'NT'], air: ['NSW', 'QLD', 'ACT'], cam: ['NSW'], crash: ['NSW', 'VIC', 'QLD', 'SA'] };
const pickedState = () => $('state').value || scope?.state || '';
// A state also counts as covered when the current data has items there.
const dataStates = (k) => (k === 'live' ? news.live : k === 'roads' ? roads.items.filter((x) => !TRANSIT.has(x.type)) : k === 'transit' ? roads.items.filter((x) => TRANSIT.has(x.type)) : []).map((x) => x.state);
const cov = (k) => (COVER[k] ? [...new Set([...COVER[k], ...dataStates(k)])].filter(Boolean) : null);
const lacks = (k, st = pickedState()) => { const c = cov(k); return !!(st && c && !c.includes(st)); };
function gapNote(k) {
  const st = pickedState(); if (!lacks(k, st)) return '';
  const has = cov(k).map(stName).join(t().listSep);
  return `<div class="gap-card"><b>${t().gapTitle.replace('{s}', stName(st))}</b><p>${t().gapHas.replace('{l}', has)}</p>
    <div class="gap-go">${cov(k).map((x) => `<button class="chip" data-gap-st="${x}">${stName(x)}</button>`).join('')}</div></div>`;
}
function renderLayers() {
  const ks = LAYERS[tab] || [];
  $('layers').hidden = !ks.length;
  const n = { beach: beaches ? beachPoints().length : null, hot: hot ? hotPoints().length : null, air: air ? airPoints().length : null, crash: crashes ? crashes.points.length : null, cam: cams ? camPoints().length : null };
  $('layers').innerHTML = `<button class="lay-head" data-lay-open aria-expanded="${$('layers').classList.contains('open')}">${t().layersTitle} <em>${ks.filter(layOn).length}/${ks.length}</em></button>` + ks.map((k) => `<button class="lay ${layOn(k) ? 'on' : ''}" data-lay="${k}" aria-pressed="${layOn(k)}">
    <span class="lsw lsw-${k}"></span><span class="lt">${t().lay[k]}</span>${lacks(k) ? `<em class="nd" title="${t().gapHas.replace('{l}', COVER[k].map(stName).join(t().listSep))}">${t().noDataShort}</em>` : n[k] != null ? `<em>${num(n[k])}</em>` : ''}<span class="tog"></span></button>`).join('');
}
let beaches = null;
const BEACH_C = { Likely: '#e03131', Possible: '#e0a100', Unlikely: '#2f9e44' };
const beachPoints = () => (beaches?.items || []).filter((p) => p.at && (!$('state').value || $('state').value === 'NSW') && inScope(p.at));
// Beachwatch NSW: today's pollution forecast (mostly after rain) and the long-term water grade per beach.
function beachCard() {
  if (!beaches) return '';
  const pts = beachPoints(); if (!pts.length) return '';
  const bad = pts.filter((p) => p.forecast === 'Likely' || p.forecast === 'Possible').sort((a, b) => (a.forecast === 'Likely' ? -1 : 0) - (b.forecast === 'Likely' ? -1 : 0));
  const poor = pts.filter((p) => p.grade === 'Poor' || p.grade === 'Bad');
  // Only claim "unlikely" when Beachwatch actually said so; out of season most sites carry no forecast.
  const said = pts.some((p) => p.forecast === 'Unlikely');
  const head = bad.length ? t().beachBad.replace('{n}', bad.length) : said ? t().beachOk : t().fc.none;
  const rows = (bad.length ? bad : poor).slice(0, 4);
  return `<details class="aircard glance${lay.beach ? '' : ' off'}" data-g="beach"${glanceOpen.beach ? ' open' : ''}>
    <summary class="g-sum"><i class="g-dot" style="background:${bad.some((p) => p.forecast === 'Likely') ? BEACH_C.Likely : bad.length ? BEACH_C.Possible : said ? BEACH_C.Unlikely : '#868e96'}"></i><span class="g-lab">${t().beachTitle}</span><b>${head}</b><small>${t().beachSub.replace('{n}', pts.length)}</small></summary>
    <div class="air-worst">${rows.map((p) => `<button class="aw" data-air="${p.at.join(',')}"><i style="background:${BEACH_C[p.forecast] || '#868e96'}"></i><span>${esc(p.name)}<small>${t().beachGrade}: ${t().grade[p.grade] || '–'}</small></span><em>${p.forecast ? t().fc[p.forecast] : t().fc.none}</em></button>`).join('')}</div>
    <p class="hot-note">${t().beachNote}</p>
  </details>`;
}
const airPoints = () => (air?.points || []).filter((p) => (!$('state').value || p.state === $('state').value) && inScope(p.at));
const camPoints = () => (cams?.points || []).filter((p) => (!$('state').value || $('state').value === 'NSW') && inScope(p.at));
function geoOf(pts, props) { return { type: 'FeatureCollection', features: pts.map((p) => ({ type: 'Feature', properties: props(p), geometry: { type: 'Point', coordinates: [p.at[1], p.at[0]] } })) }; }
function applyExtraLayers() {
  if (!map?.getSource('air')) return;
  map.getSource('air').setData(geoOf(airPoints(), (p) => ({ v: Math.round(p.pm25), c: p.cat, n: p.name, st: p.state, t: p.time })));
  map.getSource('cams').setData(geoOf(camPoints(), (p) => ({ ty: p.type, n: p.road, pl: p.place, sz: p.school ? 1 : 0 })));
  map.getSource('beach')?.setData(geoOf(beachPoints(), (p) => ({ n: p.name, f: p.forecast || '', g: p.grade || '' })));
  if (map.getLayer('beach-pt')) map.setLayoutProperty('beach-pt', 'visibility', tab === 'live' && lay.beach ? 'visible' : 'none');
  for (const id of ['air-pt', 'air-lb']) map.setLayoutProperty(id, 'visibility', tab === 'live' && lay.air ? 'visible' : 'none');
  for (const id of ['cam-pt', 'cam-lb']) map.setLayoutProperty(id, 'visibility', tab === 'roads' && lay.cam ? 'visible' : 'none');
  for (const id of ['crash-heat', 'crash-pt']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', tab === 'roads' && lay.crash ? 'visible' : 'none');
}
function airCard() {
  if (!air) return '';
  const pts = airPoints(); if (!pts.length) return '';
  const by = [1, 2, 3, 4, 5].map((c) => [c, pts.filter((p) => p.cat === c).length]);
  const worst = [...pts].sort((a, b) => b.pm25 - a.pm25).slice(0, 3);
  const states = [...new Set(air.points.map((p) => p.state))].map(stName).join(t().listSep);
  const worstCat = Math.max(...pts.map((p) => p.cat));
  return `<details class="aircard glance${lay.air ? '' : ' off'}" data-g="air"${glanceOpen.air ? ' open' : ''}>
    <summary class="g-sum"><i class="g-dot" style="background:${AIR_C[worstCat]}"></i><span class="g-lab">${t().airTitle}</span><b>${t().airCat[worstCat]}</b><small>${t().airSub.replace('{n}', pts.length)}</small></summary>
    <div class="air-head"><div><small>${t().airTitle}</small><b>${t().airCat[Math.max(...pts.map((p) => p.cat))]}</b><span>${t().airSub.replace('{n}', pts.length)}</span></div>
      <div class="air-scale">${by.map(([c, n]) => `<span style="--c:${AIR_C[c]};flex:${Math.max(n, 0.15)}" title="${t().airCat[c]} ${n}"></span>`).join('')}</div></div>
    <div class="air-worst">${worst.map((p) => `<button class="aw" data-air="${p.at.join(',')}"><i style="background:${AIR_C[p.cat]}">${Math.round(p.pm25)}</i><span>${esc(p.name)}<small>${stName(p.state)} · ${rel(p.time)}</small></span><em>${t().airCat[p.cat]}</em></button>`).join('')}</div>
    <p class="hot-note">${t().airNote.replace('{s}', states)}</p>
  </details>`;
}
// Hotspot and air cards start folded to one line each, so live incidents stay at the top of the list.
const glanceOpen = { hot: false, air: false, beach: false, levels: false, alerts: false, fire: false, hol: false };
// Today: the next public holiday and school holidays for the state in view, with a calendar to subscribe to.
let hols = null, holsLoading = null;
function holidayCard() {
  if (!hols) { holsLoading ??= getData('/holidays.json', []).then((d) => { if (d?.NSW) { hols = d; if (tab === 'live') renderLive(); } else holsLoading = null; }); return ''; }
  const st = $('state').value || rankState || 'NSW', h = hols[st]; if (!h) return '';
  const W = t().hd, today = dayKey(new Date());
  const days = (d) => Math.round((Date.parse(d) - Date.parse(today)) / 864e5);
  const md = (d) => fmt(`${d}T12:00:00`, { day: 'numeric', month: 'short' });
  const pub = h.public.filter(([d, , , only]) => d >= today && !only).slice(0, 3);
  const school = h.school.find(([, e]) => e >= today);
  const inSchool = school && school[0] <= today;
  const name = (p) => esc(lang === 'zh-Hans' ? p[2] || p[1] : p[1]);
  const first = pub[0];
  const sum = inSchool ? W.schoolNow.replace('{d}', md(school[1])) : first ? `${name(first)} · ${days(first[0]) === 0 ? W.todayIs : W.inDays.replace('{n}', days(first[0]))}` : '';
  const cal = `${location.host}/calendar/${lang === 'zh-Hans' ? 'zh-' : ''}${st}.ics`;
  return `<details class="aircard glance" data-g="hol"${glanceOpen.hol ? ' open' : ''}>
    <summary class="g-sum"><i class="g-dot" style="background:#7048e8"></i><span class="g-lab">${W.title.replace('{st}', stName(st))}</span><b>${sum}</b></summary>
    <div class="al-list">${pub.map((p) => `<div class="al"><span class="dot" style="--c:#7048e8"></span><span>${name(p)}<small>${md(p[0])} · ${days(p[0]) === 0 ? W.todayIs : W.inDays.replace('{n}', days(p[0]))}</small></span></div>`).join('')}
      ${school ? `<div class="al"><span class="dot" style="--c:#0f8a6c"></span><span>${W.school}<small>${md(school[0])} – ${md(school[1])}${inSchool ? ` · ${W.now}` : ''}</small></span></div>` : ''}</div>
    <p class="hot-note"><a href="webcal://${cal}">${W.subscribe}</a> · <a href="https://${cal}" download>${W.download}</a><br>${W.note}</p>
  </details>`;
}

// Today: NSW fire danger ratings and Total Fire Bans by district (NSW RFS), shown for all of Australia or NSW.
const FDR_C = ['#8a94a6', '#4f9d3a', '#e2b800', '#e8710a', '#b4161b']; // AFDRS colours: none, moderate, high, extreme, catastrophic
let fdr = null, fdrLoading = null;
// One sentence on top of Today: what most needs attention right now.
function todaySummary() {
  const W = t().tds, st = $('state').value;
  const warn = news.live.filter((x) => (x.level === 'emergency' || x.level === 'watch') && (!st || x.state === st)).length;
  const parts = [warn ? W.warn.replace('{n}', warn) : W.noWarn];
  if (fdr && (!st || st === 'NSW')) {
    const top = Math.max(0, ...fdr.districts.map((d) => d.today || 0)), bans = fdr.districts.filter((d) => d.banToday).length;
    if (top >= 2) parts.push(W.fire.replace('{l}', lang === 'zh-Hans' ? t().fd.level[top] : t().fd.level[top].toLowerCase()));
    if (bans) parts.push(W.bans.replace('{n}', bans));
  }
  const bad = (!st || st === 'NSW') && beaches ? beaches.items.filter((b) => b.forecast === 'Likely' || b.forecast === 'Possible').length : 0;
  if (bad) parts.push(W.beach.replace('{n}', bad));
  return `<p class="td-sum"><b>${W.lead}</b>${parts.join(t().listSep)}${lang === 'zh-Hans' ? '。' : '.'}</p>`;
}
function fireCard() {
  const st = $('state').value; if (st && st !== 'NSW') return '';
  if (!fdr) { fdrLoading ??= getData('/firedanger.json', ['districts']).then((d) => { if (d) { fdr = d; if (tab === 'live') renderLive(); } else fdrLoading = null; }); return ''; }
  const W = t().fd, ds = [...fdr.districts].sort((a, b) => b.banToday - a.banToday || b.today - a.today || b.tomorrow - a.tomorrow);
  const top = Math.max(...ds.map((d) => d.today)), bans = ds.filter((d) => d.banToday).length, bansTm = ds.filter((d) => d.banTomorrow).length;
  const chip = (l) => `<span class="fd-chip${l === 2 ? ' dark' : ''}" style="--c:${FDR_C[l]}">${W.level[l]}</span>`;
  return `<details class="aircard glance" data-g="fire"${glanceOpen.fire ? ' open' : ''}>
    <summary class="g-sum"><i class="g-dot" style="background:${FDR_C[top]}"></i><span class="g-lab">${W.title}</span><b>${bans ? W.bans.replace('{n}', bans) : `${W.highest} ${W.level[top]}`}</b>${!bans && bansTm ? `<small>${W.bansTm.replace('{n}', bansTm)}</small>` : ''}</summary>
    <div class="fd-list"><div class="fd-row fd-head"><span></span><small>${W.today}</small><small>${W.tomorrow}</small></div>
      ${ds.map((d) => `<div class="fd-row"><span>${esc(d.name)}${d.banToday ? `<em class="fd-ban">${W.ban}</em>` : d.banTomorrow ? `<em class="fd-ban soon">${W.banTm}</em>` : ''}</span>${chip(d.today)}${chip(d.tomorrow)}</div>`).join('')}</div>
    <p class="hot-note">${[3, 4].map((l) => `<b>${W.level[l]}</b>: ${W.what[l]}`).join(' ')} ${W.banWhat} <a href="${esc(fdr.link)}" target="_blank" rel="noopener">NSW RFS ↗</a> · ${rel(fdr.updated)}</p>
  </details>`;
}

// Today: how many warnings are current at each level, and what each level asks people to do (Australian Warning System).
function levelCard() {
  const st = $('state').value, W = t().td;
  const base = news.live.filter((x) => (!st || x.state === st) && x.level !== 'info');
  const by = ['emergency', 'watch', 'advice'].map((l) => [l, base.filter((x) => x.level === l).length]);
  const top = by.find(([, n]) => n)?.[0];
  return `<details class="aircard glance" data-g="levels"${glanceOpen.levels ? ' open' : ''}>
    <summary class="g-sum"><i class="g-dot" style="background:var(--l-${top || 'advice'})"></i><span class="g-lab">${W.warnings}</span><b>${top ? by.filter(([, n]) => n).map(([l, n]) => `${n} ${t().level[l]}`).join(' · ') : W.none}</b></summary>
    <div class="lv-list">${by.map(([l, n]) => `<button class="lv" data-tlv="${l}"${n ? '' : ' disabled'}><i style="background:var(--l-${l})">${n}</i><span><b>${t().level[l]}</b><small>${W.what[l]}</small></span></button>`).join('')}</div>
    <p class="hot-note">${W.awsNote} <a href="https://www.australianwarningsystem.com.au" target="_blank" rel="noopener">Australian Warning System ↗</a></p>
  </details>`;
}
// Today: food recalls and cyber alerts from the last 30 days (national, so not filtered by state).
function alertsCard() {
  const W = t().td, since = Date.now() - 30 * 864e5;
  const items = media.items.filter((x) => (x.category === 'recall' || x.category === 'cyber') && Date.parse(x.date) >= since);
  if (!items.length) return '';
  const n = (c) => items.filter((x) => x.category === c).length;
  return `<details class="aircard glance" data-g="alerts"${glanceOpen.alerts ? ' open' : ''}>
    <summary class="g-sum"><i class="g-dot" style="background:var(--c-${items[0].category})"></i><span class="g-lab">${W.alerts}</span><b>${[n('recall') && `${n('recall')} ${t().cat.recall}`, n('cyber') && `${n('cyber')} ${t().cat.cyber}`].filter(Boolean).join(' · ')}</b></summary>
    <div class="al-list">${items.map((x) => `<a class="al" href="${esc(x.link)}" target="_blank" rel="noopener"><span class="dot" style="--c:var(--c-${x.category})"></span><span>${esc(x.title)}<small>${t().cat[x.category]} · ${rel(x.date)}</small></span></a>`).join('')}</div>
    <p class="hot-note">${W.alertsNote}</p>
  </details>`;
}

document.addEventListener('toggle', (e) => { const g = e.target.dataset?.g; if (g) glanceOpen[g] = e.target.open; }, true);
const HOT_STATES = ['WA', 'NT', 'QLD', 'NSW', 'VIC', 'SA', 'TAS', 'ACT'];
const hotPoints = () => (hot?.points || []).filter((p) => p[3] <= hotHours && (!$('state').value || p[4] === $('state').value) && inScope([p[0], p[1]]));
function hotGeo() {
  return { type: 'FeatureCollection', features: hotPoints().map(([la, lo, pw, age, st]) => ({ type: 'Feature', properties: { pw, age, st }, geometry: { type: 'Point', coordinates: [lo, la] } })) };
}
function applyHot() {
  if (!map?.getSource('hot')) return;
  map.getSource('hot').setData(hotGeo());
  for (const id of ['hot-glow', 'hot-pt']) map.setLayoutProperty(id, 'visibility', tab === 'live' && hotOn ? 'visible' : 'none');
}
function hotCard() {
  if (!hot) return '';
  const pts = hotPoints(), all = (hot.points || []).filter((p) => p[3] <= hotHours);
  const by = HOT_STATES.map((k) => [k, all.filter((p) => p[4] === k).length]).filter(([, n]) => n);
  const max = Math.max(1, ...by.map(([, n]) => n)), st = $('state').value;
  const fresh = pts.filter((p) => p[3] <= 3).length;
  // The feed job failing for a while leaves an old file: say how old, or "0 in 6 hours" reads as "no fires".
  const old = hot.updated && Date.now() - Date.parse(hot.updated) > 12 * 36e5 ? ` · <em>${t().hotOld.replace('{t}', updAt(hot.updated))}</em>` : '';
  return `<details class="hotcard glance${hotOn ? '' : ' off'}" data-g="hot"${glanceOpen.hot ? ' open' : ''}>
    <summary class="g-sum"><i class="g-dot hot"></i><span class="g-lab">${t().hot}</span><b>${num(pts.length)}</b><small>${t().hotSub.replace('{h}', hotHours)}${fresh ? ` · <em>${t().hotAgo.replace('{h}', '≤3')} ${num(fresh)}</em>` : ''}${old}</small></summary>
    <div class="hot-art">${scene('fire', 7, 'hotart')}</div>
    <div class="hot-head"><div><small>${t().hot}</small><b>${num(pts.length)}</b><span>${t().hotSub.replace('{h}', hotHours)}</span></div>
      <button class="hot-tog ${hotOn ? 'on' : ''}" data-hot="tog" aria-pressed="${hotOn}">${hotOn ? '●' : '○'} ${t().hotLayer}</button></div>
    ${fresh ? `<p class="hot-fresh"><span class="pulse"></span>${t().hotAgo.replace('{h}', '≤3')} · ${num(fresh)}</p>` : ''}
    <div class="hot-bars">${by.map(([k, n]) => `<button class="hsb${st === k ? ' on' : ''}${st && st !== k ? ' dim' : ''}" data-hst="${k}"><span>${stName(k)}</span><i style="--w:${Math.max(3, n / max * 100)}%"></i><em>${num(n)}</em></button>`).join('')}</div>
    <div class="hot-foot"><span>${[6, 12, 24].map((h) => `<button class="seg ${h === hotHours ? 'on' : ''}" data-hh="${h}">${t().hotWithin.replace('{h}', h)}</button>`).join('')}</span></div>
    <p class="hot-note">${t().hotNote} <span>${t().hotSrc}</span></p>
  </details>`;
}
function renderLive() {
  const st = $('state').value;
  const base = news.live.filter((x) => (!st || x.state === st) && inScope(x.at)); // counts match the list: state, suburb radius, map view
  const types = ['fire', 'flood', 'road', 'live'].filter((k) => base.some((x) => coverKey(x, 'live') === k));
  $('livef').innerHTML = `<div class="chips">${['', ...LEVELS].filter((l) => !l || base.some((x) => x.level === l)).map((l) => `<button class="chip ${l === liveLevel ? 'on' : ''}" aria-pressed="${l === liveLevel}" data-lv="${l}">${l ? `<span class="dot" style="--c:var(--l-${l})"></span>${t().level[l]} <em>${base.filter((x) => x.level === l).length}</em>` : `${liveMinor || !base.some((x) => x.level === 'info') ? t().all : t().allWarnings} <em>${base.filter((x) => liveMinor || x.level !== 'info').length}</em>`}</button>`).join('')}</div>
    <div class="pills">${pill('ltype', liveType, ['', ...types].map((k) => [k, k ? t().liveTypes[k] : t().allTypes]), '', t().pType)}</div>`;
  const items = liveSorted();
  $('livef').innerHTML += `<p class="meta">${tn('count', items.length).replace('{n}', items.length)}${applied([liveLevel && ['lv', t().level[liveLevel]], liveType && ['lt', t().liveTypes[liveType]], kw && ['q', `“${kw}”`]], 'live')}</p>`;
  // Most urgent first: warnings, fire danger, fires seen from space, smoke, beaches, then recalls and holidays.
  $('live').innerHTML = gapNote('live') + todaySummary() + `<div class="glances">${levelCard()}${fireCard()}${hotCard()}${airCard()}${beachCard()}${alertsCard()}${holidayCard()}</div>` + (items.map((x, n) => (n === 0 || items[n - 1].level !== x.level) && !liveLevel
      ? `<h4 class="day">${t().level[x.level]} · ${items.filter((y) => y.level === x.level).length}</h4>${liveCard(x)}` : liveCard(x)).join('') || emptyMsg(t().liveNone, () => liveSorted().length))
    + (() => { // the folded routine incidents, or a way to fold them again
      if (liveLevel || kw) return '';
      const n = news.live.filter((x) => x.level === 'info' && (!st || x.state === st) && inScope(x.at) && (!liveType || coverKey(x, 'live') === liveType)).length;
      return n ? `<button class="more" data-lminor>${liveMinor ? t().minorHide : tn('minorShow', n).replace('{n}', n)}</button>` : '';
    })();
  applyHot();
}

// ---------- media ----------
function mediaCard(x, i) {
  const dist = here && x.at && !x.approx ? `<span class="dist">${t().km.replace('{d}', Math.round(km(here, x.at)))}</span>` : '';
  const sel = selected?.kind === 'media' && selected.i === i;
  return `<article tabindex="0" class="card has-cover${sel ? ' sel' : ''}" data-kind="media" data-i="${i}">${cover(x, 'media')}<div class="card-main">
    <div class="card-top"><span class="dot" style="--c:var(--c-${x.category})"></span><b>${typeLabel(x)}</b>${statusTag(x)}
      ${x.place ? `<span class="sep"></span><span>${esc(x.place)}</span>` : ''}${x.state ? `<span class="sep"></span><span>${stName(x.state)}</span>` : ''}
      ${dist}<span class="src ${x.video ? 'video' : 'media'}">${x.video ? `${x.police ? t().srcPolice + ' · ' : ''}${t().srcs.video}` : t().srcMedia}</span><time>${rel(x.date)}</time></div>
    <h3${x.lang !== 'en' ? ` lang="${x.lang}"` : ''}>${esc(title(x))}</h3>
    <div class="card-foot"><span>${esc(x.outlet)}${x.lang !== 'en' ? ` · ${t().langNames[x.lang] || x.lang}` : ''}</span>${alsoTag(x)}
      <a href="${esc(x.link)}" target="_blank" rel="noopener">${t().story} ↗</a>${trLink(x)}</div>
  </div></article>`;
}

// ---------- roads & transport ----------
// Road incidents from the live emergency feeds now; traffic and transit feeds join via /roads.json.
const ROAD_KIND = /mva|transport|road|traffic|crash|accident|closure|tree down|hazard on road/i;
let roads = { items: [] }, roadFilter = '';
// Shown under "All": what affects a trip today. Planned roadworks and long-running hazards only when picked.
const ROAD_DEFAULT = new Set(['incident', 'closure', 'flood', 'river', 'train', 'tram', 'bus', 'ferry']);
const ROAD_ORDER = ['incident', 'closure', 'flood', 'river', 'hazard', 'roadworks', 'event', 'train', 'tram', 'ferry', 'bus'];
const roadLive = () => news.live.filter((x) => ROAD_KIND.test(`${x.kind} ${x.title}`));
function roadItems() {
  const q = kw;
  const fromLive = roadLive().map((x) => ({ kind: 'live', i: news.live.indexOf(x), x, type: 'incident' }));
  const fromFeeds = roads.items.map((x, i) => ({ kind: 'road', i, x, type: x.type }));
  const st = $('state').value;
  return [...fromFeeds, ...fromLive].filter((o) => (!st || o.x.state === st) && inScope(o.x.at) && (tab === 'transit' ? TRANSIT.has(o.type) && (!roadFilter || o.type === roadFilter) : !TRANSIT.has(o.type) && (roadFilter ? o.type === roadFilter : ROAD_DEFAULT.has(o.type))) && (!q || `${o.x.title} ${o.x.place || ''}`.toLowerCase().includes(q)))
    .sort((a, b) => ROAD_ORDER.indexOf(a.type) - ROAD_ORDER.indexOf(b.type) || (b.x.date || '').localeCompare(a.x.date || ''));
}
// Roads list: grouped by what matters for a trip, compact rows, each group shows a few and expands.
const ROAD_GROUPS = [['now', ['incident']], ['closed', ['closure', 'flood']], ['river', ['river']], ['transit', ['train', 'tram', 'ferry', 'bus']], ['slow', ['hazard', 'roadworks', 'event']]];
let roadOpen = {};
const TRANSIT = new Set(['train', 'tram', 'ferry', 'bus']);
function roadRow({ kind, i, x, type }) {
  const sel = selected?.kind === kind && selected.i === i;
  const c = coverColor(x, kind === 'live' ? 'live' : 'road');
  const impact = (x.status || '').split(' · ')[0];
  // "All lanes blocked" is severe; "All Lanes Open" and a blocked emergency lane are not.
  const severe = /closed|all lanes|blocked/i.test(impact) && !/\bopen\b|emergency lane/i.test(impact);
  return `<article tabindex="0" class="card rrow2${sel ? ' sel' : ''}" data-kind="${kind}" data-i="${i}" style="--c:${c}">
    <span class="rico">${icon(coverKey(x, kind === 'live' ? 'live' : 'road'), 16)}</span>
    <div class="card-main">
      <div class="rt"><b>${esc(title(x))}</b>${x.date ? `<time>${rel(x.date)}</time>` : ''}</div>
      ${type === 'river' && x.status ? `<p class="rdesc">${esc(x.status.split('. ')[0])}.</p>` : ''}
      <div class="rs">${x.kind ? `<span>${esc(kindName(x.kind))}</span>` : ''}${impact && !TRANSIT.has(type) && type !== 'river' ? `<span class="imp${severe ? ' sev' : ''}">${esc(statusName(impact))}</span>` : ''}<span class="muted">${stName(x.state)} · ${esc(x.source)}</span></div>
    </div>
  </article>`;
}
function renderRoads() {
  const all = roadItems();
  const present = new Set([...roads.items.map((x) => x.type), ...(roadLive().length ? ['incident'] : [])]);
  const cnt = (k) => { const r0 = roadFilter; roadFilter = k; const n = roadItems().length; roadFilter = r0; return n; }; // same filters as the list (state, map view, search)
  const types = ['', ...ROAD_ORDER.filter((k) => present.has(k) && TRANSIT.has(k) === (tab === 'transit'))]; // trains, trams, buses and ferries have their own tab
  const groups = roadFilter ? [['pick', [roadFilter]]] : tab === 'transit' ? ['train', 'tram', 'ferry', 'bus'].map((k) => [k, [k]]) : ROAD_GROUPS.filter(([g]) => g !== 'slow' && g !== 'transit');
  const body = groups.map(([g, ks]) => {
    const rows = all.filter((o) => ks.includes(o.type));
    if (!rows.length) return '';
    const open = roadOpen[g] || roadFilter, show = open ? rows : rows.slice(0, 6);
    return `<section class="rgroup"><h4 class="day">${roadFilter ? t().roadTypes[roadFilter] : t().roadGroups[g] || t().roadTypes[g]} <em>${rows.length}</em></h4>
      ${show.map(roadRow).join('')}
      ${rows.length > show.length ? `<button class="more" data-more="${g}">${t().showAll.replace('{n}', rows.length)}</button>` : ''}</section>`;
  }).join('');
  const yearly = crashes ? Object.entries(crashes.sources).map(([st, y]) => {
    const pts = crashes.points.filter((p) => p[4] === st);
    const fatal = pts.filter((p) => p[2] === 1).length;
    return `<div class="crow"><b>${stName(st)}</b><span class="bar"><i style="width:${Math.min(100, (pts.length / 35000) * 100)}%"></i></span><span>${num(pts.length)}</span><em>${num(fatal)} ${t().crashFatalShort}</em></div>`;
  }).join('') : `<button class="btn" data-croad>${t().crashLoad}</button>`; // 2.6 MB: only on request
  $('roads').innerHTML = gapNote(tab) + `
    <div class="fbar"><div class="chips">${types.map((k) => `<button class="chip ${k === roadFilter ? 'on' : ''}" aria-pressed="${k === roadFilter}" data-rt="${k}">${k ? `${icon(k === 'incident' ? 'road' : k, 13)} ${t().roadTypes[k] || k}` : tab === 'transit' ? t().all : t().roadAll} ${k ? `<em>${cnt(k)}</em>` : ''}</button>`).join('')}</div>
    <p class="meta">${tn('count', all.length).replace('{n}', all.length)}${roadFilter ? ` · <button class="link" data-clear="roads">${t().clear}</button>` : tab === 'transit' ? '' : ` · ${t().roadHidden}`}</p></div>
    ${body || hiddenHits(types, cnt) || emptyMsg(tab === 'transit' ? t().transitNone : t().roadNone, () => roadItems().length)}
    ${tab === 'transit' ? '' : `<section class="rgroup"><h4 class="day">${t().crashTitle}</h4>
      <div class="box"><p class="s2">${t().roadCrashIntro}</p>${yearly}<p class="note">${t().roadSources}</p></div></section>`}`;
}
// Nothing under "All", but the search or place matches roadworks or hazards: offer those instead of "nothing".
function hiddenHits(types, cnt) {
  if (roadFilter || tab === 'transit') return '';
  const hits = types.filter((k) => k && !ROAD_DEFAULT.has(k)).map((k) => [k, cnt(k)]).filter(([, n]) => n);
  return hits.length ? `<div class="empty scoped"><p>${t().roadOnlyHidden}</p>${hits.map(([k, n]) => `<button class="btn ghost" data-rt="${k}">${t().roadTypes[k] || k} (${n})</button>`).join(' ')}</div>` : '';
}
$('roads').addEventListener('click', (e) => { if (e.target.closest('[data-croad]')) { lay.crash = true; loadCrashes(); render(); return; } const m = e.target.closest('[data-more]'); if (m) { roadOpen[m.dataset.more] = true; renderRoads(); } });

// ---------- schools ----------
// Open government school data (NSW, VIC, QLD). Results are not shown: NAPLAN and Year 12 data are not open data.
const LEVEL_C = { primary: '#7048e8', secondary: '#1c7ed6', combined: '#0ca678', special: '#f08c00', other: '#868e96' };
let schoolLevel = '', schoolSector = '', schoolFlag = '', schoolMore = 0;
function schoolsFiltered() {
  if (!schools) return [];
  const st = $('state').value, q = kw;
  let list = schools.schools.map((x, i) => ({ x, i })).filter(({ x }) => (!st || x.st === st) && inScope(x.at) && (!schoolLevel || x.level === schoolLevel) && (!schoolSector || x.sector === schoolSector)
    && (!schoolFlag || (schoolFlag === 'sel' ? x.sel || x.oc : x.gender === schoolFlag)) && (!q || hit(`${x.name} ${x.sub || ''} ${x.pc || ''}`, q)));
  if (scope) list = list.map((o) => ({ ...o, d: km(scope.at, o.x.at) })).sort((a, b) => a.d - b.d);
  else list.sort((a, b) => a.x.name.localeCompare(b.x.name));
  return list;
}
function schoolRow({ x, i, d }) {
  const sel = selected?.kind === 'school' && selected.i === i;
  const tags = [t().sector[x.sector], x.sel ? t().selective : x.oc ? t().oppClass : '', x.gender ? t().gender[x.gender] : ''].filter(Boolean);
  return `<article tabindex="0" class="card srow${sel ? ' sel' : ''}" data-kind="school" data-i="${i}" style="--c:${LEVEL_C[x.level]}">
    <span class="sico">${icon('school', 16)}</span>
    <div class="card-main"><div class="rt"><b>${esc(x.name)}</b>${d != null ? `<time>${t().km.replace('{d}', d < 10 ? d.toFixed(1) : Math.round(d))}</time>` : ''}</div>
      <div class="rs"><span class="lvl">${t().level2[x.level]}</span>${tags.map((g) => `<span>${esc(g)}</span>`).join('')}<span class="muted">${esc(x.sub || '')} ${x.st}</span></div></div>
    ${x.enrol ? `<div class="sn"><b>${num(Math.round(x.enrol))}</b><small>${t().students}</small></div>` : ''}
  </article>`;
}
function renderSchools() {
  if (tab !== 'schools') return;
  if (!schools) { loadSchools(); $('schools').innerHTML = skeleton(6); return; }
  const st = $('state').value;
  // Level chip counts follow the other school filters, so a chip's number is what tapping it shows.
  const base = schools.schools.filter((x) => (!st || x.st === st) && inScope(x.at) && (!schoolSector || x.sector === schoolSector)
    && (!schoolFlag || (schoolFlag === 'sel' ? x.sel || x.oc : x.gender === schoolFlag)) && (!kw || hit(`${x.name} ${x.sub || ''} ${x.pc || ''}`, kw)));
  const cnt = (f) => base.filter(f).length;
  const levels = ['', 'primary', 'secondary', 'combined', 'special', ...(cnt((x) => x.level === 'other') ? ['other'] : [])];
  $('schoolf').innerHTML = `<div class="chips">${levels.map((k) => `<button class="chip ${k === schoolLevel ? 'on' : ''}" data-sl="${k}">${k ? `<span class="dot" style="--c:${LEVEL_C[k]}"></span>${t().level2[k]}` : t().all} <em>${num(k ? cnt((x) => x.level === k) : base.length)}</em></button>`).join('')}</div>
    <div class="pills">${pill('ssector', schoolSector, [['', t().allSectors], ['gov', t().sector.gov], ['catholic', t().sector.catholic], ['independent', t().sector.independent]], '', t().pSector)}
      ${pill('sflag', schoolFlag, [['', t().anyType], ['sel', t().selOc], ['boys', t().gender.boys], ['girls', t().gender.girls]], '', t().pSchoolType)}</div>`;
  const list = schoolsFiltered(), show = list.slice(0, 40 + schoolMore);
  const gap = gapNote('schools');
  if (gap) { $('schoolf').innerHTML = ''; $('schools').innerHTML = gap; applySchoolLayer(); return; }
  document.querySelector('#tab-schools .intro').hidden = !!scope;
  $('schools').innerHTML = `<p class="meta">${tn('count', list.length).replace('{n}', num(list.length))}</p>`
    + (show.map(schoolRow).join('') || emptyMsg(t().noResults, () => schoolsFiltered().length))
    + (list.length > show.length ? `<button class="more" data-smore>${t().showMore.replace('{n}', num(Math.min(40, list.length - show.length)))}</button>` : '')
    + `<p class="note">${t().schoolNote}</p>`;
  applySchoolLayer();
}
function applySchoolLayer() {
  if (!map?.getSource('schools') || !schools) return;
  const onTab = tab === 'schools';
  const pts = onTab ? schoolsFiltered() : schools.schools.map((x, i) => ({ x, i }));
  // Re-sending 6,000+ points makes the map re-index them; only do it when the set actually changed.
  const key = `${pts.length}:${pts[0]?.i}:${pts.at(-1)?.i}:${pts[pts.length >> 1]?.i}`;
  if (key !== applySchoolLayer.key) { applySchoolLayer.key = key; map.getSource('schools').setData({ type: 'FeatureCollection', features: pts.map(({ x, i }) => ({ type: 'Feature', properties: { n: x.name, l: x.level, i }, geometry: { type: 'Point', coordinates: [x.at[1], x.at[0]] } })) }); }
  for (const id of ['school-pt', 'school-lb']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', onTab || (tab === 'safety' && hz.school) ? 'visible' : 'none');
  map.setFilter('school-sel', ['==', ['get', 'i'], selected?.kind === 'school' ? selected.i : -1]);
  map.setLayoutProperty('school-sel', 'visibility', onTab ? 'visible' : 'none');
}
function schoolDetail(x, i) {
  const band = stats?.suburbs.find((s) => s.state === x.st && s.name.toLowerCase() === (x.sub || '').toLowerCase());
  const wk = Date.now() - 7 * 864e5;
  const newsNear = [...news.items, ...media.items].filter((n) => n.at && !n.approx && new Date(n.date) >= wk && km(n.at, x.at) <= 5).length;
  const icseaPct = x.icsea ? Math.max(0, Math.min(100, ((x.icsea - 700) / 600) * 100)) : null;
  const facts = [
    [t().sLevel, `${t().level2[x.level]}${(() => { const y = lang === 'zh-Hans' ? zhYears(x.years) : x.years; return y ? ` · ${esc(y)}` : ''; })()}`],
    [t().sSector, t().sector[x.sector]],
    [t().sEnrol, x.enrol ? num(Math.round(x.enrol)) : ''],
    [t().dWhere, [x.sub, x.pc, stName(x.st)].filter(Boolean).map(esc).join(', ')],
    [t().sLbote, x.lbote != null ? `${x.lbote}%` : ''],
    [t().sIndig, x.indig != null ? `${x.indig}%` : ''],
    [t().sEntry, x.sel ? esc(x.sel) : x.oc ? t().oppClass : ''],
    [t().sGender, x.gender ? t().gender[x.gender] : ''],
  ].filter((f) => f[1]);
  return `<div class="detail">
    <header class="d-head"><button class="icon-btn" data-close aria-label="${t().close}">✕</button>
      <span class="d-kind"><span class="dot" style="--c:${LEVEL_C[x.level]}"></span>${t().level2[x.level]}</span></header>
    <div class="d-scroll">
    <h2 class="d-title">${esc(x.name)}</h2>
    ${x.icsea ? `<div class="icsea"><div class="ic-top"><span>${t().icsea}</span><b>${x.icsea}</b></div><i style="--p:${icseaPct}%"></i>
      <div class="ic-lab"><span>${t().icseaLow}</span><span>1000 · ${t().icseaAvg}</span><span>${t().icseaHigh}</span></div><p>${t().icseaWhat}</p></div>` : ''}
    <dl class="d-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <div class="box around"><h4>${t().sAround}</h4>
      ${band?.band ? `<p><span class="dot" style="--c:var(${BAND_VARS[band.band - 1]})"></span> ${t().sCrime.replace('{s}', esc(band.name)).replace('{b}', t().band[band.band])} <button class="link" data-area="${esc(band.name)}|${band.state}">${t().sSeeArea}</button></p>` : ''}
      <p>${tn('sNews', newsNear).replace('{n}', newsNear)}</p></div>
    ${schoolZoneBox(x)}
    <p class="note">${t().schoolDataNote.replace('{y}', x.asOf || '')}</p>
    <div class="d-actions">${x.web ? `<a class="btn" href="${esc(x.web)}" target="_blank" rel="noopener">${t().sWeb} ↗</a>` : ''}${x.phone ? `<a class="btn ghost" href="tel:${esc(x.phone.replace(/[^\d+]/g, ''))}">${esc(x.phone)}</a>` : ''}</div>
  </div></div>`;
}
$('schoolf').addEventListener('click', (e) => { const b = e.target.closest('[data-sl]'); if (b) { schoolLevel = b.dataset.sl; schoolMore = 0; selected = null; renderDetail(); renderSchools(); } });
$('schools').addEventListener('click', (e) => { if (e.target.closest('[data-smore]')) { schoolMore += 40; renderSchools(); } });

// ---------- travel ----------
// Where to go, month by month: every travel place with a verdict for each month (travel.json, from
// scripts/travel.mjs). The list sorts the picked month's best places first; each card opens the place's page.
let travel = null, travelLoading = null, tvMonth = new Date().getMonth(), tvSel = '';
const TV_C = { best: '#2b9a66', good: '#d99a00', wet: '#4d7fd6', hot: '#e8590c', cool: '#6c7fa8' };
const TV_RANK = { best: 0, good: 1, cool: 2, hot: 2, wet: 3 };
const tvMonths = () => Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(lang, { month: 'short' }).format(new Date(2026, m, 15)));
function loadTravel() {
  travelLoading ??= getData('/travel.json', ['places']).then((d) => { if (!d) { travelLoading = null; return; } travel = d; render(); });
  return travelLoading;
}
const tvName = (p) => (lang === 'zh-Hans' ? p.name.zh : p.name.en);
function travelFiltered() {
  const st = $('state').value;
  return (travel?.places || []).filter((p) => p.state === 'VIC' && (!st || p.state === st) && inScope(p.at) && (!kw || hit(`${p.name.en} ${p.name.zh} ${p.slug}`, kw)))
    .sort((a, b) => TV_RANK[a.v[tvMonth]] - TV_RANK[b.v[tvMonth]] || tvName(a).localeCompare(tvName(b), lang));
}
function travelRow(p) {
  const v = p.v[tvMonth], W = t().tv;
  // A spot with a page is its own tap target: it opens the spot's summary (line to its pin), not the destination.
  const chip = (x) => { const n = esc(lang === 'zh-Hans' ? x.name.zh : x.name.en); return x.page && x.id ? `<span class="tv-chip" role="button" tabindex="0" data-spot="${esc(x.id)}">${n}</span>` : n; };
  return `<a class="card tvrow${p.slug === tvSel ? ' sel' : ''}" data-tv="${p.slug}" href="${lang === 'zh-Hans' ? '/zh' : ''}/travel/${p.slug}/#m${tvMonth + 1}" style="--v:${TV_C[v]}">
    <img src="/travel/img/${esc(p.img)}-800.jpg" alt="" loading="lazy" width="96" height="72">
    <div class="card-main"><div class="rt"><b>${esc(tvName(p))}</b><span class="tv-badge">${W.verdict[v]}</span></div>
      <div class="rs"><span>${W.short.replace('{hi}', p.hi[tvMonth]).replace('{r}', p.rain[tvMonth])}</span><span class="muted">${stName(p.state)}</span></div>
      ${(p.see || []).filter((x) => !['restaurant', 'attraction', 'cafe'].includes(x.kind) && x.months.includes(tvMonth + 1)).slice(0, 3).map((x) => `<span class="tv-see">${esc(lang === 'zh-Hans' ? x.name.zh : x.name.en)}</span>`).join('')}
      ${(() => { const a = [...(p.see || []), ...(travel.spots || []).filter((x) => x.place === p.slug)].filter((x) => x.kind === 'attraction' && x.months.includes(tvMonth + 1)); return a.length ? `<span class="tv-attr">${esc(t().tv.seeHere)}${a.slice(0, 4).map(chip).join(' · ')}${a.length > 4 ? ` +${a.length - 4}` : ''}</span>` : ''; })()}
      ${(() => { const r = [...(p.see || []), ...(travel.spots || []).filter((x) => x.place === p.slug)].filter((x) => x.kind === 'restaurant'); return r.length ? `<span class="tv-attr">${esc(t().tv.eatHere)}${r.slice(0, 3).map(chip).join(' · ')}</span>` : ''; })()}
      <span class="tv-strip" aria-hidden="true">${p.v.map((x, m) => `<i class="${m === tvMonth ? 'on' : ''}" style="--v:${TV_C[x]}"></i>`).join('')}</span></div>
  </a>`;
}
// Travel has two views: where to go this month, and practical things for the trip.
let tvView = 'go', wcHere = null;
function renderTravelUse() {
  const W = t().useWc;
  const card = (body) => `<div class="box"><h4>${W.title}</h4>${body}</div>`;
  if (!wcHere) { $('wcnear').innerHTML = card(`<p class="s2">${W.why}</p><button class="btn" data-wcme>${icon('pin', 14)} ${W.find}</button>`); return; }
  if (wcHere.err) { $('wcnear').innerHTML = card(`<p class="s2">${t().noLoc}</p><button class="btn" data-wcme>${W.find}</button>`); return; }
  $('wcnear').innerHTML = toiletBox(wcHere) || card(`<p class="s2">${toilets[wcHere.state] ? W.none : '…'}</p>`);
}
function setTravelView(v) {
  tvView = v;
  $('tv-go').hidden = v !== 'go'; $('tv-use').hidden = v !== 'use';
  document.querySelectorAll('#tvseg [data-tvv]').forEach((b) => { b.classList.toggle('on', b.dataset.tvv === v); b.setAttribute('aria-selected', b.dataset.tvv === v); });
  render(); // the panel heading follows the view
}
$('tvseg').addEventListener('click', (e) => { const b = e.target.closest('[data-tvv]'); if (b) setTravelView(b.dataset.tvv); });
$('wcnear').addEventListener('click', (e) => {
  if (!e.target.closest('[data-wcme]')) return;
  navigator.geolocation?.getCurrentPosition(async (p) => {
    const c = [p.coords.latitude, p.coords.longitude];
    await loadLocalities();
    const near = (localities || []).reduce((best, r) => { const d = km(c, [r[2], r[3]]); return d < best.d ? { d, r } : best; }, { d: Infinity, r: null });
    wcHere = { name: '', state: near.r?.[1] || 'NSW', kind: 'place', c };
    renderTravelUse(); map?.flyTo({ center: [c[1], c[0]], zoom: 14 });
  }, () => { wcHere = { err: true }; renderTravelUse(); }, { timeout: 10000 });
});
// Public and school holidays in the next six weeks: popular places get crowded and stays book out.
function busyLine(W) {
  if (!hols) { holsLoading ??= getData('/holidays.json', []).then((d) => { if (d?.NSW) { hols = d; renderTravel(); } else holsLoading = null; }); return ''; }
  const Z = lang === 'zh-Hans', b = busyAhead(hols.VIC, melbToday());
  if (!b.length) return '';
  const it = b.slice(0, 5).map((x) => x.school ? `${esc(W.busySchool)} ${busyDate(x.from, Z)}–${busyDate(x.to, Z)}` : `${esc(Z ? x.zh : x.en)} ${busyDate(x.from, Z)}`);
  return `<p class="tv-busy" title="${esc(W.busyTip)}"><b>${esc(W.busyHead)}</b> ${it.join(' · ')} <a href="${BUSY_SOURCES[1].url}" target="_blank" rel="noopener">${esc(W.busySrc)}</a></p>`;
}
function renderTravel() {
  if (tab !== 'travel') return;
  if (tvView === 'use') return renderTravelUse();
  if (!travel) { loadTravel(); $('travelf').innerHTML = ''; $('travel').innerHTML = skeleton(6); return; }
  const W = t().tv, list = travelFiltered();
  // A place or spot summary is open: show it right under the switch; the month picker comes back with the list.
  if (tvSpot || tvPlace) { $('travelf').innerHTML = ''; renderTravelList(); $('body').scrollTop = 0; return; }
  $('travelf').innerHTML = `<div class="tv-tl" aria-label="${W.month}">${timeline('tv-tl', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], { labels: tvMonths(), at: tvMonth })}</div>
    <p class="tv-legend">${['best', 'good', 'hot', 'cool', 'wet'].map((v) => `<span><i style="--v:${TV_C[v]}"></i>${W.verdict[v]}</span>`).join('')}</p>${busyLine(W)}`;
  renderTravelList();
}
// Every spot, the ones listed under a destination included (with that destination's name).
// A spot without a destination joins the nearest one within 40 km, so a CBD restaurant sits under Melbourne.
const nearPlace = (x) => { const ps = (travel?.places || []).filter((p) => x.at && p.at && km(x.at, p.at) <= 40).sort((a2, b2) => km(x.at, a2.at) - km(x.at, b2.at)); return ps[0] ? { place: ps[0].slug, placeName: tvName(ps[0]) } : {}; };
// List thumbnails: Commons serves a 250 px copy, not the 1920 px original.
const thumb = (src) => String(src || '').replace(/\/\d+px-([^/]+)$/, '/250px-$1');
let tvKind = 'all', tvSeeOpen = false, tvSpot = null, tvPlace = null; // tvSpot: the id of the spot whose summary is open
const SPOT_HEX = { restaurant: '#c46a3a', cafe: '#7a5230', landmark: '#2b3a67', event: '#c2410c', attraction: '#1f6f68' }; // the list's filter: all, see (things to do), eat (places to eat) or cafe
const spotGroup = (x) => (x.kind === 'restaurant' ? 'eat' : x.kind === 'cafe' ? 'cafe' : 'see');
const allSpots = () => [...(travel?.spots || []).map((x) => ({ ...x, ...nearPlace(x) })), ...(travel?.places || []).flatMap((p) => (p.see || []).filter((x) => x.kind !== 'highlight').map((x) => ({ ...x, place: p.slug, placeName: tvName(p) })))];
// The pin an open summary last flew to: redraws (after every pan or zoom) must not pull the map back to it.
let tvFlown = null;
// "Good this weekend" at the top of the current month's list: one Open-Meteo request for every listed destination,
// kept an hour in localStorage (docs/data-sources.md). Only for the month we are in; any other month has no forecast.
let wkd = null, wkdKey = '';
function loadWeekend(list) {
  const dates = weekendDates(melbToday()), key = dates.join() + '|' + list.map((p) => p.slug).join();
  if (wkdKey === key) return; wkdKey = key; wkd = null;
  let cached = null; try { cached = JSON.parse(localStorage.getItem('tv-wkd')); } catch { /* private mode */ }
  if (cached?.key === key && Date.now() - cached.t < 3600e3) { wkd = cached.d; return; }
  const q = (i) => list.map((p) => p.at[i].toFixed(3)).join(',');
  fetch(`https://api.open-meteo.com/v1/forecast?latitude=${q(0)}&longitude=${q(1)}&daily=temperature_2m_max,precipitation_probability_max,weather_code&timezone=Australia%2FSydney&forecast_days=8`)
    .then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j || wkdKey !== key) return;
      wkd = (Array.isArray(j) ? j : [j]).map((x) => x.daily);
      try { localStorage.setItem('tv-wkd', JSON.stringify({ key, t: Date.now(), d: wkd })); } catch { /* full or private */ }
      if (tab === 'travel' && !tvSpot && !tvPlace) renderTravelList();
    }).catch(() => {});
}
function weekendHtml(list) {
  if (tvMonth !== new Date().getMonth() || list.length < 2) return '';
  loadWeekend(list);
  if (!wkd) return '';
  const W = t().tv, dates = weekendDates(melbToday()), picks = weekendPicks(list, wkd, dates, 3);
  if (!picks.length) return '';
  const day = (d) => new Date(d + 'T12:00').toLocaleDateString(lang === 'zh-Hans' ? 'zh-CN' : 'en-AU', { weekday: 'short' });
  return `<section class="tv-wkd"><h4>${esc(W.wkdTitle)}</h4><ol>${picks.map(({ place: p, days }) => `<li><button type="button" data-tvplace="${esc(p.slug)}"><i class="tv-dot" style="--v:${TV_C[p.v[tvMonth]]}"></i><b>${esc(tvName(p))}</b><span>${days.map((x) => `${esc(day(x.date))} ${Math.round(x.hi)}°${x.rain != null ? ` · ${esc(W.wkdRain.replace('{p}', x.rain))}` : ''}`).join(' <em>/</em> ')}</span></button></li>`).join('')}</ol><p class="note">${esc(W.wkdNote)} <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo ↗</a></p></section>`;
}
function renderTravelList() {
  const W = t().tv, list = travelFiltered();
  // One spot open: its summary replaces the list, joined to its pin by the line; "Details" opens its own page.
  // One destination open: a summary of its card joined to its pin, and "Details" for its page.
  const pl = !tvSpot && tvPlace && travel.places.find((p) => p.slug === tvPlace);
  if (pl) {
    const Z = lang === 'zh-Hans', v = pl.v[tvMonth];
    const ORD = { landmark: 0, attraction: 1, cafe: 2, restaurant: 3 };
    const near = allSpots().filter((x) => x.place === pl.slug && x.page).sort((a2, b2) => (ORD[a2.kind] ?? 1) - (ORD[b2.kind] ?? 1));
    $('travel').innerHTML = `<button type="button" class="ghost tv-back" data-tvback>← ${esc(W.backList)}</button>
      <article class="tv-sumcard" tabindex="-1" data-pin="${pl.at.join(',')}" data-c="${TV_C[v]}">
        <img src="/travel/img/${esc(pl.img)}-800.jpg" alt="" class="tv-sumph">
        <p class="tv-sumk"><span class="tv-badge" style="--v:${TV_C[v]}">${W.verdict[v]}</span> · ${esc(stName(pl.state))}</p>
        <h3>${esc(tvName(pl))}</h3>
        <p>${W.short.replace('{hi}', pl.hi[tvMonth]).replace('{r}', pl.rain[tvMonth])}</p>
        ${near.length ? `<ul class="tv-sumlist">${near.slice(0, 12).map((x) => `<li class="tv-row" tabindex="0" data-spot="${esc(x.id)}"><i class="k-dot k-${esc(x.kind)}"></i>${esc(Z ? x.name.zh : x.name.en)}</li>`).join('')}</ul>` : ''}
        <div class="tv-sumact"><a class="btn" href="${Z ? '/zh' : ''}/travel/${pl.slug}/#m${tvMonth + 1}">${esc(W.details)} →</a></div>
      </article>`;
    tvPick(pl.slug, false);
    requestAnimationFrame(() => { const c = document.querySelector('.tv-sumcard'); if (c?.dataset.pin) { rowPin(c, tvFlown !== c.dataset.pin); tvFlown = c.dataset.pin; } });
    return;
  }
  const sp = tvSpot && allSpots().find((x) => x.id === tvSpot);
  if (sp) {
    const Z = lang === 'zh-Hans', M = Z ? Array.from({ length: 12 }, (_, i) => `${i + 1}月`) : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const when = sp.months?.length && sp.months.length < 12 ? sp.months.map((m) => M[m - 1]).join(Z ? '、' : ', ') : W.allYear;
    const kindL = sp.kind === 'restaurant' ? W.kindEat : sp.kind === 'cafe' ? W.kindCafe : sp.kind === 'landmark' ? W.kindLandmark : W.kindSee;
    $('travel').innerHTML = `<button type="button" class="ghost tv-back" data-tvback>← ${esc(W.backList)}</button>
      <article class="tv-sumcard" tabindex="-1"${sp.at ? ` data-pin="${sp.at.join(',')}" data-c="${SPOT_HEX[sp.kind] || SPOT_HEX.attraction}"` : ''}>
        ${sp.photo ? `<img src="${esc(thumb(sp.photo.src).replace('/250px-', '/960px-'))}" alt="" class="tv-sumph"><small class="tv-sumcr">${esc([sp.photo.credit, sp.photo.licence].filter(Boolean).join(' · '))}</small>` : ''}
        <p class="tv-sumk"><i class="k-dot k-${esc(sp.kind)}"></i>${esc(kindL)}${sp.placeName ? ` · ${esc(sp.placeName)}` : ''}</p>
        <h3>${esc(Z ? sp.name.zh : sp.name.en)}</h3>${Z && sp.name.en !== sp.name.zh ? `<p class="tv-sumen">${esc(sp.name.en)}</p>` : ''}
        ${sp.text ? `<p>${esc(Z ? sp.text.zh : sp.text.en)}</p>` : ''}
        <p class="tv-sumwhen"><b>${esc(W.when)}</b> ${esc(when)}</p>
        <div class="tv-sumact">${sp.page ? `<a class="btn" href="${urlFor(`see/${sp.page}`)}">${esc(W.details)} →</a>` : ''}${sp.src ? `<a class="ghost" href="${esc(sp.src)}" target="_blank" rel="noopener">${esc(W.site)} ↗</a>` : ''}</div>
      </article>`;
    requestAnimationFrame(() => { const c = document.querySelector('.tv-sumcard'); if (c?.dataset.pin) { rowPin(c, tvFlown !== c.dataset.pin); tvFlown = c.dataset.pin; } });
    return;
  }
  tvFlown = null;
  const spots = (travel.spots || []).filter((x) => x.kind === 'event' && x.months.includes(tvMonth + 1));
  const always = (travel.spots || []).filter((x) => x.kind === 'landmark' && inScope(x.at)); // follow the map like the destinations do
  const alwaysHtml = always.length ? `<section class="tv-spots tv-always tv-sec"><h3 class="tv-sec-h">${esc(W.always)}<span>${always.length}</span></h3><ul>${always.map((x) => `<li class="tv-row" tabindex="0" data-spot="${esc(x.id)}"${x.at ? ` data-pin="${x.at.join(',')}" data-c="${SPOT_HEX.landmark}"` : ''}>${x.photo ? `<img class="tv-ph" src="${esc(thumb(x.photo.src))}" alt="" loading="lazy" title="${esc([x.photo.credit, x.photo.licence].filter(Boolean).join(' · '))}">` : '<i class="k-landmark"></i>'}<span><b class="tv-pg">${esc(lang === 'zh-Hans' ? x.name.zh : x.name.en)}</b>${x.text ? `<small class="tv-intro">${esc(lang === 'zh-Hans' ? x.text.zh : x.text.en)}</small>` : ''}</span>${x.src ? `<a href="${esc(x.src)}" target="_blank" rel="noopener">${esc(W.site)} ↗</a>` : ''}</li>`).join('')}</ul></section>` : '';
  const spotHtml = spots.length ? `<div class="tv-spots"><h4>${esc(W.spots)}</h4><ul>${spots.map((x) => `<li><i class="k-${esc(x.kind)}"></i><span>${esc(lang === 'zh-Hans' ? x.name.zh : x.name.en)}</span>${x.src ? `<a href="${esc(x.src)}" target="_blank" rel="noopener">${esc(W.dates)} ↗</a>` : ''}</li>`).join('')}</ul></div>` : '';
  // Attractions and restaurants, grouped by destination; each name opens its own page.
  const pageAll = allSpots().filter((x) => x.page && x.kind !== 'landmark' && inScope(x.at)), Z = lang === 'zh-Hans';
  const withPage = pageAll.filter((x) => tvKind === 'all' || spotGroup(x) === tvKind);
  const kinds = [['all', W.kindAll, pageAll.length], ...[['see', W.kindSee], ['eat', W.kindEat], ['cafe', W.kindCafe]].map(([k, l]) => [k, l, pageAll.filter((x) => spotGroup(x) === k).length])];
  const kindBar = `<div class="tv-kinds" role="group">${kinds.map(([k, l, n]) => `<button type="button" data-tvk="${k}" aria-pressed="${tvKind === k}">${k === 'all' ? '' : `<i class="k-dot k-${k === 'eat' ? 'restaurant' : k === 'cafe' ? 'cafe' : 'attraction'}"></i>`}${esc(l)} <small>${n}</small></button>`).join('')}</div>`;
  const groups = [...new Map(withPage.map((x) => [x.placeName || W.elsewhere, []])).keys()].sort((a2, b2) => (a2 === W.elsewhere) - (b2 === W.elsewhere)).map((g) => [g, withPage.filter((x) => (x.placeName || W.elsewhere) === g)]);
  const pageRow = (x) => `<li class="tv-row" tabindex="0" data-spot="${esc(x.id)}"${x.at ? ` data-pin="${x.at.join(',')}" data-c="${SPOT_HEX[x.kind] || SPOT_HEX.attraction}"` : ''}>${x.photo ? `<img class="tv-ph" src="${esc(thumb(x.photo.src))}" alt="" loading="lazy">` : `<i class="tv-ph tv-tile k-${esc(x.kind)}" aria-hidden="true"></i>`}<span><b class="tv-pg">${esc(Z ? x.name.zh : x.name.en)}</b><small class="tv-intro">${esc(x.kind === 'restaurant' ? W.kindEat : x.kind === 'cafe' ? W.kindCafe : W.kindSee)}</small></span></li>`;
  const seeHtml = pageAll.length ? `<section class="tv-spots tv-always tv-seeall tv-sec"><h3 class="tv-sec-h">${esc(W.seeAll)}<span>${pageAll.length}</span></h3>${kindBar}${groups.map(([g, v]) => `<h4>${esc(g)}</h4><ul>${[...v].sort((a2, b2) => (a2.kind === 'restaurant') - (b2.kind === 'restaurant')).map(pageRow).join('')}</ul>`).join('')}</section>` : '';
  // The month's ranked destinations come first; the long spot lists follow, folded.
  const monthName = lang === 'zh-Hans' ? `${tvMonth + 1}月` : new Date(2000, tvMonth, 1).toLocaleString('en-AU', { month: 'long' });
  $('travel').innerHTML = weekendHtml(list) + spotHtml + `<p class="meta">${(list.length === 1 ? W.places1 : W.places).replace('{n}', num(list.length)).replace('{m}', monthName)}</p>`
    + (list.map(travelRow).join('') || emptyMsg(t().noResults, () => travelFiltered().length))
    + alwaysHtml + seeHtml
    + `<p class="note">${W.why}</p>`
    + `<details class="note tv-credits"><summary>${W.credits}</summary><ul>${list.map((p) => `<li>${esc(tvName(p))}: <a href="${esc(p.credit.source)}" target="_blank" rel="noopener">${esc(p.credit.author)}</a>, <a href="${esc(p.credit.licenceUrl)}" target="_blank" rel="noopener">${esc(p.credit.licence)}</a></li>`).join('')}</ul></details>`;
  requestAnimationFrame(() => { const box = document.querySelector('.tv-months'), on = box?.querySelector('.on'); if (box && on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; });
}
function applyTravelLayer() {
  if (!map?.getSource('travel')) return;
  const onTab = tab === 'travel' && !!travel;
  const pts = onTab ? travelFiltered() : [];
  const spots = onTab ? allSpots().filter((x) => x.at && x.months.includes(tvMonth + 1) && (tvKind === 'all' || x.kind === 'landmark' || x.kind === 'event' || spotGroup(x) === tvKind)) : [];
  if (map.getSource('tv-spots')) map.getSource('tv-spots').setData({ type: 'FeatureCollection', features: spots.map((x) => ({ type: 'Feature',
    properties: { n: lang === 'zh-Hans' ? x.name.zh : x.name.en, k: x.kind, a: x.approx ? 1 : 0, p: x.page || '', id: x.id }, geometry: { type: 'Point', coordinates: [x.at[1], x.at[0]] } })) });
  for (const id of ['tvs-sh', 'tvs-pt', 'tvs-lb']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', onTab ? 'visible' : 'none');
  map.getSource('travel').setData({ type: 'FeatureCollection', features: pts.map((p) => ({ type: 'Feature',
    properties: { s: p.slug, n: tvName(p), c: TV_C[p.v[tvMonth]], sel: p.slug === tvSel ? 1 : 0 }, geometry: { type: 'Point', coordinates: [p.at[1], p.at[0]] } })) });
  for (const id of ['tv-pt', 'tv-lb']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', onTab ? 'visible' : 'none');
}
// A pin picks its card (and scrolls to it); hovering a card lights its pin.
function tvPick(slug, scroll) {
  tvSel = slug; applyTravelLayer();
  document.querySelectorAll('.tvrow').forEach((c) => c.classList.toggle('sel', c.dataset.tv === slug));
  if (scroll) document.querySelector(`.tvrow[data-tv="${slug}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
// A spot row opens its summary; Back returns to the list where it was.
const openSpot = (id) => { tvSpot = id; renderTravelList(); $('body')?.scrollTo?.({ top: 0 }); };
// showSpot: from search or anywhere: travel tab, spot summary, map to its pin.
function showSpot(x) {
  if (tab !== 'travel') { const f = document.createElement('button'); f.dataset.tab = 'travel'; $('tabs').onclick({ target: f }); }
  tvPlace = null; openSpot(x.id); if (map && x.at) map.flyTo({ center: [x.at[1], x.at[0]], zoom: Math.max(map.getZoom(), 12), duration: 900 });
}
$('travel').addEventListener('click', (e) => {
  const wk = e.target.closest('[data-tvplace]');
  if (wk) { tvPlace = wk.dataset.tvplace; tvSpot = null; renderTravelList(); return; }
  const card = e.target.closest('.tvrow');
  if (card && !e.target.closest('[data-spot]') && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); tvPlace = card.dataset.tv; tvSpot = null; renderTravelList(); return; }
  if (card && e.target.closest('[data-spot]')) e.preventDefault();
  if (e.target.closest('[data-tvback]')) { tvSpot = null; tvPlace = null; clearRowPin(); renderTravelList(); return; }
  const r = e.target.closest('[data-spot]'); if (r && (!e.target.closest('a') || r.closest('.tvrow'))) { tvPlace = null; openSpot(r.dataset.spot); }
});
$('travel').addEventListener('keydown', (e) => { const r = e.target.closest?.('[data-spot]'); if (r && e.key === 'Enter') openSpot(r.dataset.spot); });
$('travel').addEventListener('click', (e) => { const b = e.target.closest('[data-tvk]'); if (!b) return; tvKind = b.dataset.tvk; tvSeeOpen = true; renderTravelList(); applyTravelLayer(); });
$('travel').addEventListener('toggle', (e) => { if (e.target.classList?.contains('tv-seeall')) tvSeeOpen = e.target.open; }, true);
$('travelf').addEventListener('click', (e) => { const b = e.target.closest('[data-tvm]'); if (!b) return; tvMonth = +b.dataset.tvm; renderTravel(); applyTravelLayer(); });
// Dragging the month line re-sorts the list and recolours the pins; the line itself is not re-rendered while dragging.
$('travelf').addEventListener('tl', (e) => { tvMonth = +e.detail; renderTravelList(); applyTravelLayer(); });
// Safety / where to go: the two things the VIC map does, as one switch at the top of the panel.
// The four map views. Petrol shares the suburbs tab's address (?c=fuel): /fuel/ is the full page with every filter.
const mode = () => (tab === 'safety' && colourBy === 'fuel' ? 'fuel' : tab);
function setMode(m, push = true) {
  if (m === mode()) return;
  if (areaName) closeArea?.();
  colourBy = m === 'fuel' ? 'fuel' : colourBy === 'fuel' ? '' : colourBy;
  const to = m === 'fuel' ? 'safety' : m;
  if (m === 'fuel') { rankState = 'VIC'; $('state').value = 'VIC'; rankDir = 'high'; }
  if (to !== tab) { const f = document.createElement('button'); f.dataset.tab = to; $('tabs').onclick({ target: f }); if (m === 'fuel') writeUrl(); return; }
  if (push) pushUrl(`${urlFor('safety')}${m === 'fuel' ? '?c=fuel' : ''}`);
  render(); $('body').scrollTop = 0;
}
$('modeseg').addEventListener('click', (e) => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); });
$('travel').addEventListener('mouseover', (e) => { const c = e.target.closest('.tvrow'); if (c && c.dataset.tv !== tvSel) tvPick(c.dataset.tv, false); });

// ---------- wildlife ----------
// GBIF's hexagon tiles on the main map: records since 2021 from the licence-checked datasets only (CC0 and
// CC BY, no eBird), inside Victoria and its coastal waters. GBIF works each tile out on request and caches it.
// Its tiles below zoom 7 snap records to a coarse grid and come out in stripes, so the map asks for zoom 7 and
// up and shows each 512 px tile at 256 px (sharp, and accurate). Beside it, the suburbs in view with the most kinds
// of animals, and a tap on the map for the suburb nearest that spot; rows open the suburb page.
const WILD_TAXA = { all: [1], birds: [212], mammals: [359], reptiles: [11592253, 11418114], frogs: [131], fish: [204, 121, 120], sea: [52, 50, 43, 105, 229] };
// Counter-clockwise, as GBIF wants.
const WILD_AREA = 'POLYGON((140.96 -33.98,140.96 -39.0,144.0 -39.35,146.4 -39.6,150.3 -39.3,150.3 -37.6,149.98 -37.505,148.2 -36.8,147.8 -36.0,147.0 -36.1,146.4 -36.0,145.6 -35.95,144.8 -36.1,144.0 -35.8,143.3 -35.3,142.4 -34.7,141.6 -34.2,140.96 -33.98))';
let wildIdx = null, wildLoading = null, wildGroup = 'all', wildPick = null, wildDs = null; // wildPick: { row, d }
// One species picked from the search (a row of /wildlife/species.json): the map shows only it, the panel its card.
let wildMonth = (() => { const m = Number(new URLSearchParams(location.search).get('wm')); return Number.isInteger(m) && m >= 1 && m <= 12 ? m : 0; })(); // 0 = all year, else 1–12: the map shows only records from that month
let wildSp = null, wildSpKey = new URLSearchParams(location.search).get('sp'), wildSpecies = null, wildSpLoading = null;
function loadSpecies() {
  wildSpLoading ??= getData('/wildlife/species.json', ['species']).then((d) => {
    if (!d) { wildSpLoading = null; return; }
    wildSpecies = d.species;
    if (wildSpKey && !wildSp) { wildSp = wildSpecies.find((r) => String(r[0]) === wildSpKey) || null; wildSpKey = null; applyWildLayer(); renderWild(); writeUrl(); }
  });
  return wildSpLoading;
}
function loadWild() {
  wildLoading ??= Promise.all([getData('/wildlife/index.json', ['suburbs']), getData('/wildlife/datasets.json', ['keys'])]).then(([d, k]) => {
    if (!d || !k) { wildLoading = null; return; }
    wildIdx = d.suburbs; wildDs = k.keys; applyWildLayer(); renderWild();
  });
  if (wildSpKey) loadSpecies();
}
function wildTiles() {
  const q = new URLSearchParams({ srs: 'EPSG:3857', year: '2021,2026', bin: 'hex', hexPerTile: '18', style: 'green2.poly', geometry: WILD_AREA });
  for (const k of wildSp ? [wildSp[0]] : WILD_TAXA[wildGroup]) q.append('taxonKey', k);
  for (const l of ['CC0_1_0', 'CC_BY_4_0']) q.append('license', l);
  if (wildMonth) q.set('month', String(wildMonth));
  for (const d of wildDs) q.append('datasetKey', d);
  return `https://api.gbif.org/v2/map/occurrence/adhoc/{z}/{x}/{y}@1x.png?${q}`;
}
let wildTileKey = '';
function applyWildLayer() {
  if (!map?.getSource('wl-pick')) return; // the map's own layers are not set up yet
  const on = tab === 'wild' && !!wildDs, key = on ? wildTiles() : '';
  map.setLayoutProperty('wl-pick', 'visibility', on ? 'visible' : 'none');
  if (key === wildTileKey) return;
  wildTileKey = key;
  for (const id of ['wl', 'wl-lo']) { if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(id)) map.removeSource(id); }
  if (!on) return;
  const attribution = '<a href="https://www.gbif.org/" target="_blank" rel="noopener">GBIF.org</a>', bounds = [140.9, -39.7, 150.4, -33.9], below = map.getLayer('state-veil') ? 'state-veil' : undefined;
  // Zoomed out (the whole state on a phone), the same zoom-7 tiles drawn smaller, so the map is never empty.
  map.addSource('wl-lo', { type: 'raster', tiles: [key], tileSize: 128, minzoom: 7, maxzoom: 7, bounds, attribution });
  map.addLayer({ id: 'wl-lo', type: 'raster', source: 'wl-lo', maxzoom: 6, paint: { 'raster-opacity': 0.8, 'raster-fade-duration': 120 } }, below);
  map.addSource('wl', { type: 'raster', tiles: [key], tileSize: 256, minzoom: 7, maxzoom: 14, bounds, attribution });
  map.addLayer({ id: 'wl', type: 'raster', source: 'wl', minzoom: 6, paint: { 'raster-opacity': 0.8, 'raster-fade-duration': 120 } }, below);
}
// Into a suburb's wildlife section, keeping what was chosen on the map: a group opens that tab, a species its row.
const wildHref = (id, q = {}) => { const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString(); return `${lang === 'zh-Hans' ? '/zh' : ''}/${id}/${p ? `?${p}` : ''}#wl`; };
const wildTop = (r) => r[6].map((n) => esc(lang === 'zh-Hans' ? n[1] : n[0])).join(' · ');
const spName = (r) => (lang === 'zh-Hans' && r[3]) || r[2] || r[1];
function wildShell() {
  const box = $('wild'), W = t().wlh;
  if (box.dataset.lang !== lang) {
    box.dataset.lang = lang;
    box.innerHTML = `<div class="wl-find" role="search"><label class="sr-only" for="wl-q">${esc(W.find)}</label><input id="wl-q" type="search" autocomplete="off" enterkeyhint="search" placeholder="${esc(W.find)}" role="combobox" aria-expanded="false" aria-controls="wl-sug" aria-autocomplete="list"><ul id="wl-sug" role="listbox" hidden></ul></div><div id="wild-body"></div>`;
  }
  return $('wild-body');
}
function wildSuggest() {
  const inp = $('wl-q'), ul = $('wl-sug'), q = inp.value, W = t().wlh;
  if (!q.trim()) { ul.hidden = true; inp.setAttribute('aria-expanded', 'false'); return; }
  if (!wildSpecies) { ul.innerHTML = `<li class="wl-sug-m">${esc(W.loading)}</li>`; ul.hidden = false; loadSpecies().then(() => { if ($('wl-q').value === q) wildSuggest(); }); return; }
  const hits = wildSpecies.filter((r) => nameMatch([r[1], r[2], r[3]], q)).slice(0, 8);
  ul.innerHTML = hits.length ? hits.map((r, i) => `<li role="option" id="wl-o${i}" data-wlsp="${r[0]}" aria-selected="${i === 0}"><b>${esc(spName(r))}</b><span>${esc(W.g[r[4]] || '')} · ${esc(fill(W.vic, { n: r[5].toLocaleString() }))}</span></li>`).join('') : `<li class="wl-sug-m">${esc(fill(W.noSp, { q: q.trim() }))}</li>`;
  ul.hidden = false; inp.setAttribute('aria-expanded', 'true');
}
function wildChoose(key) {
  wildSp = wildSpecies?.find((r) => String(r[0]) === String(key)) || null;
  const inp = $('wl-q'); if (inp) { inp.value = ''; inp.setAttribute('aria-expanded', 'false'); }
  $('wl-sug') && ($('wl-sug').hidden = true);
  writeUrl();
  applyWildLayer(); renderWild(); $('body').scrollTop = 0;
}
// One animal: the answer first (when, where, how many), then the months as a chart that also filters the map,
// then the suburbs with the most records. Peak months are drawn darker.
function spCard(r) {
  const W = t().wlh, zh = lang === 'zh-Hans', loc = zh ? 'zh-CN' : 'en-AU', sep = zh ? '、' : ', ';
  const ml = (i) => new Date(2026, i, 1).toLocaleDateString(loc, { month: 'long' }), ms = (i) => new Date(2026, i, 1).toLocaleDateString(loc, { month: zh ? 'numeric' : 'narrow' }).replace('月', '');
  const sub = [zh && r[3] && r[2] ? r[2] : '', r[1]].filter(Boolean);
  const name = (id) => wildIdx?.find((x) => x[0] === id)?.[1] || id.split('/').pop();
  const pk = r[6] ? peakMonths(r[6]) : [];
  const facts = [pk.length ? [W.fBest, [...pk].sort((a, b) => a - b).map(ml).join(sep)] : null, r[7].length ? [W.fWhere, r[7].slice(0, 2).map(([id]) => name(id)).join(sep)] : null, [W.fRecs, r[5].toLocaleString()]].filter(Boolean);
  let months = '';
  if (r[6]) { const top = Math.max(...r[6]);
    months = `<h5>${esc(W.byMonth)}</h5><ol class="wl-bars">${r[6].map((v, i) => `<li><button type="button" class="${pk.includes(i) ? 'pk' : ''}" data-wlm="${wildMonth === i + 1 ? 0 : i + 1}" aria-pressed="${wildMonth === i + 1}" aria-label="${esc(ml(i))}: ${esc(fill(W.recs, { n: v.toLocaleString() }))}"><i style="height:${top && v ? Math.max(4, Math.round((v / top) * 100)) : 0}%"></i><span>${esc(ms(i))}</span></button></li>`).join('')}</ol>`
      + `<p class="wl-bars-n">${esc(wildMonth ? fill(W.monthOn, { m: ml(wildMonth - 1) }) : W.tapMonth)}${wildMonth ? ` <button type="button" class="wl-link" data-wlm="0">${esc(W.allYear)}</button>` : ''}</p>`
      + (r[5] < 6 ? `<p class="wl-bars-n">${esc(W.few)}</p>` : ''); }
  const tops = r[7].length ? `<h5>${esc(W.spTop)}</h5><ol class="wl-sptop">${r[7].map(([id, n]) => `<li><a href="${wildHref(id, { wsp: r[0] })}" data-wlrow="${esc(id)}"><b>${esc(name(id))}</b><em>${esc(fill(W.recs, { n: n.toLocaleString() }))}</em></a></li>`).join('')}</ol>` : '';
  return `<div class="box wl-sp"><button type="button" class="wl-x" data-wlspx aria-label="${esc(W.back)}">×</button><span class="wl-sp-g">${esc(W.g[r[4]] || '')}</span><h4>${esc(spName(r))}</h4><p class="wl-sp-s">${sub.map((x, i) => i === sub.length - 1 ? `<i>${esc(x)}</i>` : esc(x)).join(' · ')}</p>`
    + `<div class="wl-media" data-wlmedia="${r[0]}"></div><dl class="wl-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${months}${tops}`
    + `<p class="wl-sp-l"><button type="button" class="wl-link" data-wlspx>${esc(W.backAll)}</button><a href="https://www.gbif.org/species/${r[0]}" target="_blank" rel="noopener">${esc(W.gbif)} ↗</a></p></div>`;
}
// All animals: one compact row of months that fits the panel, no sideways scrolling.
// Photo and introduction, read once per species and kept for the visit.
const wildMedia = new Map();
async function fillWildMedia() {
  const box = document.querySelector('#wild [data-wlmedia]'); if (!box) return;
  const k = box.dataset.wlmedia;
  if (!wildMedia.has(k)) wildMedia.set(k, fetch(`/wildlife/sp/${k}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  const m = await wildMedia.get(k), now = document.querySelector('#wild [data-wlmedia]');
  if (now?.dataset.wlmedia === k && wildSp) now.innerHTML = mediaHtml(m, { zh: lang === 'zh-Hans', name: spName(wildSp) });
}
function wildMonths() {
  const W = t().wlh, zh = lang === 'zh-Hans', loc = zh ? 'zh-CN' : 'en-AU';
  const lab = (m) => (zh ? `${m}月` : new Date(2026, m - 1, 1).toLocaleDateString(loc, { month: 'narrow' }));
  const long = (m) => new Date(2026, m - 1, 1).toLocaleDateString(loc, { month: 'long' });
  return `<div class="wl-mf" role="group" aria-label="${esc(W.month)}">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => `<button type="button" data-wlm="${m}" aria-pressed="${m === wildMonth}"${m ? ` aria-label="${esc(long(m))}" title="${esc(long(m))}"` : ''}>${esc(m ? lab(m) : W.allYear)}</button>`).join('')}</div>`
    + (wildMonth ? `<p class="note wl-mnote">${esc(fill(W.monthOn, { m: long(wildMonth) }))}</p>` : '');
}
function renderWild() {
  if (tab !== 'wild' || !$('wild')) return;
  const body = wildShell();
  const W = t().wlh, zh = lang === 'zh-Hans';
  const chips = `<div class="wl-chips" role="group">${Object.entries(W.g).map(([k, v]) => `<button type="button" data-wlg="${k}" aria-pressed="${k === wildGroup}">${esc(v)}</button>`).join('')}</div>`;
  if (!wildIdx) { body.innerHTML = chips + skeleton(6); return; }
  let pick = '';
  if (wildPick) {
    const { row, d } = wildPick, g = wildGroup === 'all' ? null : wildGroup;
    const rows = d ? d.a.filter((a) => !g || a[3] === g).slice(0, 8) : [];
    pick = `<div class="box wl-pick"><button type="button" class="wl-x" data-wlx aria-label="${esc(W.clear)}">×</button><h4>${esc(fill(W.near, { name: row[1] }))}</h4>`
      + (d ? (rows.length ? `<ul class="wl-an">${rows.map((a) => `<li><b>${esc((zh && a[2]) || a[1] || a[0])}</b><span>${esc(W.g[a[3]] || '')}</span></li>`).join('')}</ul>` : `<p class="s2">${esc(W.none)}</p>`) : `<p class="s2">${esc(W.loading)}</p>`)
      + `<a class="btn wl-go" href="${wildHref(row[0])}">${esc(fill(W.open, { name: row[1] }))} →</a></div>`;
  }
  const inView = (r) => !view || view.contains([r[3], r[2]]);
  // The list follows the filters: a group ranks suburbs by that group's records, a month (with all animals) by
  // that month's records. Suburb-by-group-by-month counts don't exist, so with both the month only filters the map.
  const g = wildGroup === 'all' ? null : wildGroup, mo = !g && wildMonth ? wildMonth : 0, loc = zh ? 'zh-CN' : 'en-AU';
  const score = g ? (r) => r[7]?.[g] || 0 : mo ? (r) => r[8]?.[mo - 1] || 0 : null;
  let list = wildSp ? [] : wildIdx.filter(inView);
  if (score) list = list.filter((r) => score(r) > 0).sort((x, y) => score(y) - score(x) || y[4] - x[4]);
  list = list.slice(0, 40);
  const monthName = (m) => new Date(2026, m - 1, 1).toLocaleDateString(loc, { month: 'long' });
  const head = g ? fill(W.listG, { g: W.g[g] }) : mo ? fill(W.listM, { m: monthName(mo) }) : W.list;
  const meta = (r) => g ? fill(W.kindsRecs, { k: r[9]?.[g] || 0, n: (r[7]?.[g] || 0).toLocaleString() }) : mo ? fill(W.recs, { n: score(r).toLocaleString() }) : fill(W.kinds, { n: r[4] });
  body.innerHTML = (wildSp ? spCard(wildSp) : chips + wildMonths() + `<p class="note wl-tap">${esc(W.tap)}</p>`) + pick
    + (wildSp ? '' : `<h4 class="wl-h">${esc(head)}</h4>` + (g && wildMonth ? `<p class="note wl-mnote">${esc(W.listGM)}</p>` : '')
    + (list.length ? `<ol class="wl-rows">${list.map((r) => `<li><a href="${wildHref(r[0], { wg: g })}" data-wlrow="${esc(r[0])}"><b>${esc(r[1])}</b><em>${esc(meta(r))}</em>${g || mo ? '' : `<span>${wildTop(r)}</span>`}</a></li>`).join('')}</ol>` : `<p class="s2">${esc(W.none)}</p>`))
    + `<p class="note">${esc(W.note)}</p><p class="src">${esc(W.src)}</p>`;
  if (wildSp) fillWildMedia();
}
const fill = (str, o) => str.replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m));
async function wildAt(lat, lon) {
  if (!wildIdx?.length) return;
  const row = wildIdx.reduce((b, r) => { const d = km([lat, lon], [r[2], r[3]]); return d < b.d ? { d, r } : b; }, { d: Infinity, r: null }).r;
  if (!row) return;
  wildPick = { row, d: null }; renderWild(); $('body').scrollTop = 0;
  map.getSource('wl-pick')?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [row[3], row[2]] } }] });
  const d = await getData(`/wildlife/${row[0]}.json`, ['a']);
  if (wildPick?.row === row) { wildPick.d = d; renderWild(); }
}
$('wild').addEventListener('click', (e) => {
  const g = e.target.closest('[data-wlg]');
  if (g) { wildGroup = g.dataset.wlg; applyWildLayer(); renderWild(); return; }
  const mb = e.target.closest('[data-wlm]'); if (mb) { wildMonth = +mb.dataset.wlm; writeUrl(); applyWildLayer(); renderWild(); return; }
  const o = e.target.closest('[data-wlsp]'); if (o) { wildChoose(o.dataset.wlsp); return; }
  if (e.target.closest('[data-wlspx]')) { wildChoose(null); return; }
  if (e.target.closest('[data-wlx]')) { wildPick = null; map?.getSource('wl-pick')?.setData({ type: 'FeatureCollection', features: [] }); renderWild(); }
});
$('wild').addEventListener('input', (e) => { if (e.target.id === 'wl-q') wildSuggest(); });
$('wild').addEventListener('focusin', (e) => { if (e.target.id === 'wl-q') loadSpecies(); });
$('wild').addEventListener('keydown', (e) => {
  if (e.target.id !== 'wl-q') return;
  const opts = [...document.querySelectorAll('#wl-sug [data-wlsp]')], cur = opts.findIndex((o) => o.getAttribute('aria-selected') === 'true');
  if (e.key === 'Escape') { e.target.value = ''; wildSuggest(); return; }
  if (!opts.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = (cur + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
    opts.forEach((o, i) => o.setAttribute('aria-selected', i === n)); e.target.setAttribute('aria-activedescendant', opts[n].id); opts[n].scrollIntoView({ block: 'nearest' }); }
  if (e.key === 'Enter') { e.preventDefault(); wildChoose(opts[Math.max(0, cur)].dataset.wlsp); }
});
document.addEventListener('click', (e) => { if (!e.target.closest('.wl-find') && $('wl-sug')) { $('wl-sug').hidden = true; $('wl-q')?.setAttribute('aria-expanded', 'false'); } });
$('wild').addEventListener('mouseover', (e) => {
  const a = e.target.closest('[data-wlrow]'); if (!a || !map) return;
  const r = wildIdx?.find((x) => x[0] === a.dataset.wlrow);
  if (r) map.getSource('wl-pick')?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [r[3], r[2]] } }] });
});

// Load one of our data files. Any failure (offline, server error, half-written or wrong-shaped JSON)
// gives null, so a single bad file leaves its section empty instead of breaking the page.
// `need` lists the array fields the file must have to be used.
async function getData(url, need = []) {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const d = await r.json();
    if (!d || typeof d !== 'object' || need.some((k) => !Array.isArray(d[k]))) return null;
    return d;
  } catch { return null; }
}

// ---------- suburbs ----------
function loadStats() {
  statsLoading ??= getData('/stats.json', ['suburbs']).then((d) => { if (!d) { statsLoading = null; return; }
    for (const m of Object.values(d.states || {})) if (m.yearEnding) { m.period = yearTo(m.period); m.prevPeriod = yearTo(m.prevPeriod); } // files built before the range was written out
    // Victoria only for now: other states' areas are dropped here, so lists, rankings and search all follow.
    d.suburbs = d.suburbs.filter((x) => x.state === ONLY); d.states = { [ONLY]: d.states[ONLY] };
    stats = d; fillSuggestions(); stateFromView(); render(); });
  return statsLoading;
}
// Search suggestions. The full list (about 15,000 places) stays in memory; the datalist only ever holds the
// best 30 matches for what is typed, since phones re-filter a whole datalist on every key press.
let sugg = [];
function fillSuggestions() {
  const seen = new Set(stats ? stats.suburbs.map((s) => `${s.name}, ${s.state}`) : []);
  const more = localities ? localities.map((r) => `${r[0]}, ${r[1]}`).filter((v) => !seen.has(v)) : []; // localities may have arrived first
  sugg = [...seen, ...more];
  showSuggestions();
}
// Our own dropdown instead of the browser's datalist: Victorian suburbs only, each with its crime-level dot, postcode and
// rate, best matches first, arrow keys + Enter, tap to open. Picking one opens it and zooms the map to it.
let sugIdx = -1, sugRows = [];
function showSuggestions() {
  const box = sugBox(), q = $('q').value.trim().toLowerCase();
  if (q.length < 1 || !stats) { box.hidden = true; sugRows = []; return; }
  // Matching (prefix, postcode, typos) lives in lib/suburb-search.js; rows are [id, name, postcode, band].
  const vic = stats.suburbs.filter((x) => x.state === ONLY);
  const byName = new Map(vic.map((x) => [x.name, x]));
  sugRows = searchSuburbs(vic.map((x) => [x.name, x.name, x.postcode || '', x.band || 0]), $('q').value, 8)
    .map((r) => ({ ...byName.get(r.name), kind: r.kind })).filter((x) => x.name);
  // Attractions, restaurants and cafés by English or Chinese name: picking one opens its summary on the travel map.
  const ql = $('q').value.trim().toLowerCase(), SZ = lang === 'zh-Hans';
  if (travel && ql.length >= 2) sugRows.push(...allSpots().filter((x) => x.page && x.at && (x.name.en.toLowerCase().includes(ql) || x.name.zh.includes(ql))).slice(0, 6).map((x) => ({ spot: x })));
  // Schools and emergency departments by name (places-vic.json, loaded when the box is first used).
  if (finds && ql.length >= 2) {
    const words = ql.split(/\s+/).filter(Boolean);
    const nm = (r) => `${r[1]} ${r[0] === 'uni' ? r[5] || '' : ''}`.toLowerCase();
    const hits = finds.filter((r) => words.every((w) => nm(r).includes(w)))
      .sort((a, b) => (a[0] === 'uni' ? 0 : 1) - (b[0] === 'uni' ? 0 : 1) || (a[1].toLowerCase().startsWith(ql) ? 0 : 1) - (b[1].toLowerCase().startsWith(ql) ? 0 : 1) || (b[7] || 0) - (a[7] || 0)).slice(0, 6);
    // A school, hospital or university that matches what was typed beats a suburb only guessed from a typo.
    const firstTypo = sugRows.findIndex((x) => x.kind === 'typo');
    sugRows.splice(firstTypo < 0 ? sugRows.length : firstTypo, 0, ...hits.map((r) => ({ place: r })));
  }
  sugIdx = sugRows.length ? 0 : -1;
  if (!sugRows.length) { box.innerHTML = `<p class="qs-none">${esc(t().qNone.replace('{q}', $('q').value.trim()))}</p>`; box.hidden = false; return; }
  // Bold the predicted part (what the reader hasn't typed yet), as search boxes people know do.
  const hl = (n) => { const [typed, pred] = splitPrediction(n, $('q').value) || [n, '']; return typed && pred ? `${esc(typed)}<mark>${esc(pred)}</mark>` : esc(n); };
  const P = t().pl;
  box.innerHTML = sugRows.map((x, i) => x.place ? `<li role="option" id="qs-${i}" aria-selected="${i === sugIdx}" data-qs="${i}">
    <i class="qs-pl qs-${x.place[0]}"></i><span class="qs-n">${esc(placeName(x.place))}<small>${esc(placeSub(x.place))}</small></span>
    <span class="qs-b">${esc(P[x.place[0]] || P.school)}</span></li>` : x.spot ? `<li role="option" id="qs-${i}" aria-selected="${i === sugIdx}" data-qs="${i}">
    <i style="background:${SPOT_HEX[x.spot.kind] || SPOT_HEX.attraction}"></i><span class="qs-n">${esc(SZ ? x.spot.name.zh : x.spot.name.en)}<small>${esc(x.spot.placeName || '')}</small></span>
    <span class="qs-b">${esc(x.spot.kind === 'restaurant' ? t().tv.kindEat : x.spot.kind === 'cafe' ? t().tv.kindCafe : x.spot.kind === 'landmark' ? t().tv.kindLandmark : t().tv.kindSee)}</span></li>` : `<li role="option" id="qs-${i}" aria-selected="${i === sugIdx}" data-qs="${i}">
    <i style="background:var(${BAND_VARS[(x.band || 3) - 1]})${x.band ? '' : ';opacity:.3'}"></i>
    <span class="qs-n">${hl(x.name)}<small>${esc(x.postcode || '')}${x.pop ? ` · ${t().residents.replace('{n}', num(x.pop))}` : ''}</small></span>
    <span class="qs-b">${x.band ? esc(t().band[x.band]) : ''}</span></li>`).join('');
  box.hidden = false; $('q').setAttribute('aria-activedescendant', 'qs-0');
}
function sugBox() {
  let b = $('qsug');
  if (!b) { b = document.createElement('ul'); b.id = 'qsug'; b.className = 'qsug'; b.setAttribute('role', 'listbox'); b.hidden = true; $('q').parentNode.append(b);
    $('q').removeAttribute('list'); $('q').setAttribute('role', 'combobox'); $('q').setAttribute('aria-controls', 'qsug'); $('q').setAttribute('aria-autocomplete', 'list');
    b.addEventListener('mousedown', (e) => { const li = e.target.closest('[data-qs]'); if (!li) return; e.preventDefault(); pickSug(+li.dataset.qs); }); }
  return b;
}
let finds = null, findsLoading = null;
const loadFinds = () => (findsLoading ??= getData('/places-vic.json', ['places']).then((d) => { finds = d?.places || []; if ($('q').value) showSuggestions(); }));
const placeName = (r) => (r[0] === 'uni' && lang === 'zh-Hans' && r[5]) || r[1];
function placeSub(r) {
  const P = t().pl;
  if (r[0] === 'ed') return P.edSub;
  if (r[0] === 'uni') return P.uniSub;
  return [P.sector[r[5]] || '', P.type[r[6]] || '', r[7] ? P.students.replace('{n}', num(r[7])) : ''].filter(Boolean).join(' · ');
}
// A school or emergency department picked in the search box: fly there and say what it is, with its page.
let placePop = null;
function showPlace(r) {
  if (r[0] === 'uni') return showUni(r);
  if (!map) { location.href = `${lang === 'zh-Hans' ? '/zh' : ''}/${r[0] === 'ed' ? 'hospital' : 'school'}/${r[2]}/`; return; }
  const P = t().pl, href = `${lang === 'zh-Hans' ? '/zh' : ''}/${r[0] === 'ed' ? 'hospital' : 'school'}/${r[2]}/`;
  map.flyTo({ center: [r[4], r[3]], zoom: Math.max(map.getZoom(), 14), duration: 900 });
  placePop?.remove();
  placePop = new maplibregl.Popup({ offset: 10, className: 'pl-pop', maxWidth: '280px' }).setLngLat([r[4], r[3]])
    .setHTML(`<div class="pl-in"><small>${esc(r[0] === 'ed' ? P.ed : P.school)}</small><b>${esc(r[1])}</b><span>${esc(placeSub(r))}</span>${r[8]?.length ? `<span class="pl-zn">${esc(P.zone)}</span>` : ''}<a href="${href}">${esc(r[0] === 'ed' ? P.openEd : P.openSchool)} →</a></div>`).addTo(map);
  showPlaceZone(r[8]);
}
// A government school's zone, drawn while its card is open: the outline from /zones/<i>.json (one file each).
let zoneTok = 0;
async function showPlaceZone(ids) {
  const tok = ++zoneTok;
  if (!map) return;
  if (!map.getSource('pl-zone')) {
    map.addSource('pl-zone', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'pl-zone-fill', type: 'fill', source: 'pl-zone', paint: { 'fill-color': '#6a4cc2', 'fill-opacity': 0.12 } });
    map.addLayer({ id: 'pl-zone-line', type: 'line', source: 'pl-zone', paint: { 'line-color': '#6a4cc2', 'line-width': 2 } });
  }
  const src = map.getSource('pl-zone'), empty = { type: 'FeatureCollection', features: [] };
  src.setData(empty);
  if (!ids?.length) return;
  const rings = (await Promise.all(ids.map((i) => fetch(`/zones/${i}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)))).filter(Boolean);
  // Another place was picked, or this card was closed, while the outline loaded: drop it.
  if (tok !== zoneTok || !placePop?.isOpen()) return;
  const features = rings.map((g) => ({ type: 'Feature', properties: {}, geometry: Array.isArray(g[0]?.[0]?.[0]) ? { type: 'MultiPolygon', coordinates: g } : { type: 'Polygon', coordinates: g } }));
  src.setData({ type: 'FeatureCollection', features });
  placePop?.once('close', () => src.setData(empty));
  // Fit the whole zone, keeping the school in view.
  const pts = features.flatMap((f) => (f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates.flatMap((p) => p[0])));
  if (pts.length) { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 60, duration: 900, maxZoom: 15 }); }
}
// A university: colour the suburbs by the trip there, and mark the campus.
function showUni(r) {
  const P = t().pl;
  if (tab !== 'safety') { const f = document.createElement('button'); f.dataset.tab = 'safety'; $('tabs').onclick({ target: f }); }
  if (rankState !== 'VIC') { rankState = 'VIC'; const sel = $('state'); if (sel) sel.value = 'VIC'; }
  colourBy = r[2]; lastUni = r[2]; rankDir = 'high'; render(); writeUrl();
  if (!map) return;
  map.flyTo({ center: [r[4], r[3]], zoom: Math.min(Math.max(map.getZoom(), 9), 10.5), duration: 900 });
  placePop?.remove(); showPlaceZone(null);
  placePop = new maplibregl.Popup({ offset: 10, className: 'pl-pop', maxWidth: '280px' }).setLngLat([r[4], r[3]])
    .setHTML(`<div class="pl-in"><small>${esc(P.uni)}</small><b>${esc(placeName(r))}</b><span>${esc(P.uniNow)}</span></div>`).addTo(map);
}
function pickSug(i) { const x = sugRows[i]; if (!x) return; sugBox().hidden = true; $('q').value = ''; if (x.place) return showPlace(x.place); if (x.spot) return showSpot(x.spot); pickPlace(x.name, x.state); }
$('q').addEventListener('input', () => { loadStats().then(showSuggestions); });
$('q').addEventListener('focus', () => { loadFinds(); loadTravel()?.then?.(() => $('q').value && showSuggestions()); });
$('q').addEventListener('blur', () => setTimeout(() => { sugBox().hidden = true; }, 120));
$('q').addEventListener('keydown', (e) => {
  const b = sugBox(); if (b.hidden || !sugRows.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sugIdx = (sugIdx + (e.key === 'ArrowDown' ? 1 : -1) + sugRows.length) % sugRows.length;
    b.querySelectorAll('[data-qs]').forEach((li, i) => li.setAttribute('aria-selected', i === sugIdx)); $('q').setAttribute('aria-activedescendant', 'qs-' + sugIdx); }
  else if (e.key === 'Enter' && sugIdx >= 0) { e.preventDefault(); e.stopImmediatePropagation(); pickSug(sugIdx); }
  else if (e.key === 'Escape') b.hidden = true;
});
function change(s) {
  if (!s.prev) return null;
  const pct = Math.round(((s.total - s.prev) / s.prev) * 100);
  if (Math.abs(pct) < 10) return { cls: '', text: t().steady };
  return pct > 0 ? { cls: 'up', text: t().up.replace('{n}', pct) } : { cls: 'down', text: t().down.replace('{n}', -pct) };
}
function saferLine(s) {
  if (s.rate == null) return '';
  const pool = stats.suburbs.filter((x) => x.state === s.state && x.rate != null && x.pop >= 1000);
  if (pool.length < 20) return '';
  const pct = Math.round((pool.filter((x) => x.rate > s.rate).length / pool.length) * 100);
  return `<div class="safer"><b>${pct}%</b><span>${t().saferThan.replace('{st}', stName(s.state))}</span><i style="--p:${pct}%"></i></div>`;
}
// Leaving for a suburb page: keep the camera, so that page's background map starts exactly here and eases in.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a.vp, a.vpop'); if (!a || !map) return;
  const c = map.getCenter();
  try { sessionStorage.setItem('cam', JSON.stringify({ c: [c.lng, c.lat], z: map.getZoom(), at: Date.now() })); } catch {}
}, true);
// Victoria: every suburb has its own page. The panel shows a short preview from the same record and wording
// as that page (so the two never disagree), and hands over to it.
let vicIndex = null; const vicRecs = new Map();
const vicId = (s) => vicIndex?.find((r) => r[1] === s.name)?.[0];
const vicUrl = (id) => `${lang === 'zh-Hans' ? '/zh' : ''}/${id}/`;
async function loadVic(s, redraw = true) {
  vicIndex ??= await fetch('/suburbs/vic/index.json').then((r) => r.json()).then((j) => j.suburbs || j).catch(() => []);
  const id = vicId(s); if (!id) return;
  if (!vicRecs.has(id)) vicRecs.set(id, await fetch(`/suburbs/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  if (redraw && areaName === s.name && areaState === 'VIC') $('area').innerHTML = vicPreview(s);
}
// The preview's facts in groups, checklist style: a group heading with how many need a look, then a dot per fact
// on one line, each fact as label, value and note on their own lines.
function vicGroups(rec) {
  const T = (k, v) => vicT(lang, k, v), f = vicFacts(rec, lang);
  let i = 0;
  return ['safe', 'land', 'live'].map((g) => { const rows = f.filter((x) => x.g === g); if (!rows.length) return '';
    const n = rows.filter((x) => x.flag).length;
    return `<section class="vp-grp"><h4>${T('g' + g[0].toUpperCase() + g.slice(1))}${n ? `<span class="vp-flag">${T('gFlag', { n })}</span>` : ''}</h4>
      <ol class="vp-line">${rows.map((x) => `<li style="--dot:${x.color};--i:${i++}"><span class="vl-k">${esc(x.label)}</span><b class="vl-v">${esc(x.value)}</b>${x.sub ? `<small class="vl-s">${esc(x.sub)}</small>` : ''}${x.gauge != null ? `<div class="vp-gauge" role="img" aria-label="${esc(T('gAt', { p: Math.round(x.gauge) }))}"><div class="vg-bar"><i style="left:${x.gauge}%;--c:${x.color}"></i></div><div class="vg-ends"><span>0 · ${T('gLo')}</span><span>${T('gHi')} · 100</span></div></div>` : ''}</li>`).join('')}</ol></section>`; }).join('');
}
// What the full page adds, listed only when this suburb has it: the reason to tap through.
function vicMore(rec) {
  const T = (k) => vicT(lang, k), a = rec.answers || {};
  const items = [a.crashes && a.crashes.status !== 'nodata' && 'mCrash', a.crime?.status !== 'nodata' && a.crime && 'mTrend', rec.schools && 'mSchool',
    rec.health && 'mHealth', rec.people && 'mPeople', rec.neighbours?.length && 'mNear', 'mSay'].filter(Boolean);
  return `<div class="vp-more"><h4>${T('mH')}</h4><ul>${items.map((k) => `<li>${T(k)}</li>`).join('')}</ul></div>`;
}
// Ranked-list thumbnails: the suburb's photo, or its small generated cover. Records load as rows appear.
function rankThumbs() {
  // The picked colour's chip may sit past the edge of its row: bring it into view.
  const on = document.querySelector('.mc-chips .on'); if (on) on.parentElement.scrollLeft = on.offsetLeft - on.parentElement.offsetLeft - 40;
  document.querySelectorAll('.rk .rk-th:empty').forEach((el) => {
    const b = el.closest('.rk'), s = { name: b.dataset.n, state: b.dataset.st }; if (s.state !== 'VIC') return;
    loadVic(s, false).then(() => { const id = vicId(s), r = id && vicRecs.get(id); if (!r || el.childElementCount) return;
      const ph = r.photos?.hero; el.innerHTML = ph ? `<img src="${esc(ph.thumb)}" alt="" loading="lazy">` : vicCover(r, { small: true }); });
  });
}
function vicPreview(s) {
  const id = vicId(s), rec = id && vicRecs.get(id), on = watch.some((w) => w.n === s.name && w.st === s.state);
  const bar = `<div class="area-bar"><button class="ghost" data-back>← ${t().back}</button><span class="area-acts"><button class="ghost${inCmp(s) ? ' on' : ''}" data-cmp-add aria-pressed="${inCmp(s)}">${inCmp(s) ? '✓ ' + t().cmp.added : '+ ' + t().cmp.add}</button><button class="ghost${on ? ' on' : ''}" data-watch>${on ? '★ ' + t().watched : '☆ ' + t().watch}</button></span></div>${cmpBar()}`;
  if (!rec) return bar + `<h2 class="area-name">${esc(s.name)}</h2>${skeleton(3)}`;
  const ph = rec.photos?.hero, v = vicCrime(rec), c = v.c;
  const trend = c?.trend?.length ? (() => { const mx = Math.max(...c.trend); return `<div class="vp-trend" aria-hidden="true">${c.trend.map((x, i) => `<i style="height:${(x / mx) * 100}%"${i === c.trend.length - 1 ? ' class="last"' : ''}></i>`).join('')}</div><div class="vp-axis"><span>${c.trendYears[0]}</span><span>${c.trendYears.at(-1)}</span></div>`; })() : '';
  return bar + `<a class="vp" href="${vicUrl(id)}">
    <div class="vp-photo${ph ? '' : ' none'}">${ph ? `<img src="${esc(ph.thumb)}" alt="" loading="lazy">` : vicCover(rec)}<h2 class="vp-name">${esc(rec.name)}</h2></div>
    ${vicGroups(rec)}
    ${trend ? `<p class="vp-th">${esc(lang === 'zh-Hans' ? '近十年犯罪' : 'Crime, last 10 years')}</p>${trend}` : ''}
    ${vicMore(rec)}
    <span class="btn vp-go">${esc(t().fullPage.replace('{name}', rec.name))} →</span></a>`;
}

// Compare up to three suburbs side by side: crime against the state, trend, and who lives there.
// The list is kept in this browser only (localStorage 'cmp').
const CMP_MAX = 3;
let cmp = (() => { try { const v = JSON.parse(localStorage.getItem('cmp') || '[]'); return Array.isArray(v) ? v.filter((x) => x?.n && x?.st).slice(0, CMP_MAX) : []; } catch { return []; } })();
// /?cmp=1 (from a suburb page's "Compare side by side") opens the comparison straight away.
let cmpOpen = new URLSearchParams(location.search).has('cmp') && cmp.length > 1;
const inCmp = (s) => cmp.some((x) => x.n === s.name && x.st === s.state);
const saveCmp = () => localStorage.setItem('cmp', JSON.stringify(cmp));
function cmpBar() {
  if (!cmp.length) return '';
  return `<div class="cmp-bar"><span>${t().cmp.list.replace('{n}', cmp.length)}</span>${cmp.map((x) => `<span class="chip cmp-chip">${esc(x.n)} <em>${x.st}</em><button class="x" data-cmp-del="${esc(x.n)}|${x.st}" aria-label="${t().cmp.remove}">✕</button></span>`).join('')}
    ${cmp.length > 1 ? `<button class="btn" data-cmp-open>${t().cmp.open}</button>` : `<small class="muted">${t().cmp.more}</small>`}</div>`;
}
function cmpHtml() {
  if (!census) loadCensus();
  if (!rents) loadRents();
  const rows = cmp.map((x) => ({ x, s: stats.suburbs.find((y) => y.name === x.n && y.state === x.st), p: censusOf(x.n, x.st) })).filter((r) => r.s);
  const W = t().cp, C = t().cmp, zh = lang === 'zh-Hans';
  const langName = (k) => (LANG_NAMES[k] || [k, k])[zh ? 1 : 0];
  // Each line: label and one cell per suburb; the "better" cell is marked where one direction is clearly better.
  const line = (label, cell, best) => {
    const vals = rows.map((r) => best ? best(r) : null), ok = vals.filter((v) => v != null);
    const top = ok.length > 1 ? Math.min(...ok) : null;
    return `<tr><th scope="row">${label}</th>${rows.map((r, i) => `<td${top != null && vals[i] === top && ok.filter((v) => v === top).length === 1 ? ' class="best"' : ''}>${cell(r) ?? '–'}</td>`).join('')}</tr>`;
  };
  const band = (s) => (s.band ? `<span class="dot" style="--c:var(${BAND_VARS[s.band - 1]})"></span>${t().band[s.band]}` : '–');
  return `<div class="cmp">
    <div class="area-bar"><button class="ghost" data-cmp-close>← ${t().back}</button></div>
    <h2 class="area-name">${C.title}</h2>
    <div class="cmp-scroll"><table class="cmp-t">
      <thead><tr><th></th>${rows.map((r) => `<th scope="col"><button class="link" data-n="${esc(r.s.name)}" data-st="${r.s.state}">${esc(r.s.name)}</button><small>${stName(r.s.state)}</small></th>`).join('')}</tr></thead>
      <tbody>
        <tr class="grp"><th colspan="${rows.length + 1}">${C.crime}</th></tr>
        ${line(t().perK, (r) => r.s.rate ?? null, (r) => r.s.rate)}
        ${line(C.band, (r) => band(r.s))}
        ${line(C.change, (r) => { const c = change(r.s); return c ? `<span class="${c.cls}">${c.text}</span>` : null; })}
        <tr class="grp"><th colspan="${rows.length + 1}">${W.title}</th></tr>
        ${rents ? line(t().rt.title, (r) => { const m = rentOf(r.s.name, r.s.state)?.all?.[0]; return m ? `${dollars(m)}<small>${W.perWeek}</small>` : null; }, (r) => rentOf(r.s.name, r.s.state)?.all?.[0] || null) : ''}
        ${line(W.people, (r) => (r.p ? num(r.p.people) : null))}
        ${line(W.age, (r) => r.p?.age ?? null)}
        ${line(`${W.rent} (2021)`, (r) => (r.p?.rent ? `${dollars(r.p.rent)}<small>${W.perWeek}</small>` : null), (r) => r.p?.rent || null)}
        ${line(W.income, (r) => (r.p?.income ? `${dollars(r.p.income)}<small>${W.perWeek}</small>` : null))}
        ${line(W.rented, (r) => (r.p?.rented != null ? `${r.p.rented}%` : null))}
        ${line(W.flats, (r) => (r.p?.flats != null ? `${r.p.flats}%` : null))}
        ${line(W.langs, (r) => (r.p ? r.p.langs.map(([k, v]) => `${esc(langName(k))} ${v}%`).join('<br>') || `${W.enOnly} ${r.p.enOnly}%` : null))}
        ${line(C.seifa, (r) => (r.p?.seifa ? `${r.p.seifa}/10` : null))}
      </tbody></table></div>
    <p class="note">${C.note}</p></div>`;
}
// A place with no crime figures of its own: the rest of the suburb page, and where its crime figures can be found.
function placeHtml(p) {
  const region = stats.suburbs.filter((x) => x.state === p.state && x.kind === 'region')
    .map((x) => ({ x, c: areaCentre(x) })).filter((o) => o.c).sort((a, b) => km(p.c, a.c) - km(p.c, b.c))[0]?.x;
  const lga = stats.suburbs.filter((x) => x.state === p.state && x.kind === 'lga').map((x) => ({ x, c: areaCentre(x) })).filter((o) => o.c && km(p.c, o.c) < 40).sort((a, b) => km(p.c, a.c) - km(p.c, b.c))[0]?.x;
  const wider = lga || region, sec = agSections(p);
  return `
    <div class="area-bar"><button class="ghost" data-back>← ${t().back}</button></div>
    <h2 class="area-name">${esc(baseName(p.name))}</h2>
    <div class="area-sub">${stName(p.state)}</div>
    ${agNav(sec)}
    <section class="ag" id="ag-safety">
    <div class="box"><h4>${t().pl.crimeT}</h4><p class="s2">${t().pl.noCrime.replace('{st}', stName(p.state))}</p>
      ${wider ? `<button class="ghost pl-wide" data-area="${esc(wider.name)}|${esc(wider.state)}">${t().pl.see.replace('{n}', esc(wider.name))} →</button>` : ''}</div>
    ${sec.safety}
    </section>${agRest(sec)}`;
}
// The "my place" card: with a home saved on this device, today's weather, UV and air there, from the same
// hour-long cache /me/ uses; without one it keeps its invitation.
async function meToday() {
  let home = null; try { home = JSON.parse(localStorage.getItem('cm-home')); } catch { /* none */ }
  if (!home?.at) return;
  const [daily, hourly] = await Promise.all([forecast(home.at), pm25(home.at)]);
  const el = document.getElementById('tool-me-sub'), W = t().home;
  if (!el || !daily) return;
  const d = weekWeather(daily).days[0], a = airDays(hourly).days[0];
  el.textContent = W.toolMeNow.replace('{a}', home.name || '').replace('{max}', d.max).replace('{uv}', d.uv).replace('{air}', a ? (a.pm > 25 ? W.airBad : W.airOk) : '');
}
// Home, before a place is picked: the slogan, one search, a few suburbs to try. Nothing else.
function startHtml() {
  const W = t().home;
  const ex = ['Box Hill', 'Richmond', 'Geelong', 'Footscray'];
  // Someone with a home saved comes back for it, as in a daily app: their card goes first.
  let saved = false; try { saved = !!JSON.parse(localStorage.getItem('cm-home'))?.at; } catch { /* none */ }
  const tools = `<div class="start-tools"><a class="tool tool-me" href="${urlFor('me')}"><b>${esc(W.toolMe)} →</b><span id="tool-me-sub">${esc(W.toolMeSub)}</span></a><a class="tool tool-cm" href="${urlFor('commute')}"><b>${esc(W.toolCm)} →</b><span>${esc(W.toolCmSub)}</span></a><a class="tool tool-cp" href="${urlFor('compare')}"><b>${esc(W.toolCp)} →</b><span>${esc(W.toolCpSub)}</span></a></div>`;
  return `<div class="start">${saved ? tools : ''}
    <h3>${t().tagline}</h3>
    <div class="start-ex"><small>${W.try}</small>${ex.map((n) => `<button class="chip" data-n="${n}" data-st="VIC">${n}</button>`).join('')}</div>
  ${saved ? '' : tools}</div>`;
}
function renderArea() {
  $('stats').hidden = !!(areaName && areaState === 'VIC'); // a Victorian preview stands alone; its page has the rest
  if (!stats || !areaName) {
    if (cmpOpen && stats) { $('area').innerHTML = cmpHtml(); return; }
    $('area').innerHTML = (scope ? '' : startHtml()) + cmpBar(); // no suburb open: what a place page gives, above the state ranking
    meToday();
    return;
  }
  const s = stats.suburbs.find((x) => x.name === areaName && x.state === areaState);
  if (!s && placeOnly?.name === areaName && placeOnly.state === areaState) { $('area').innerHTML = placeHtml(placeOnly); return; }
  if (!s) { $('area').innerHTML = `<p class="pick">${t().noResults}</p>`; return; }
  if (s.state === 'VIC') { $('area').innerHTML = vicPreview(s); loadVic(s).then(() => setTimeout(drawLink, 400)); setTimeout(drawLink, 400); return; }
  const m = stats.states[s.state];
  const c = change(s);
  const groups = Object.entries(s.groups).sort((a, b) => b[1] - a[1]);
  const maxG = groups[0]?.[1] || 1, maxT = Math.max(...s.trend, 1);
  const label = (l) => m.unit === 'month' ? (lang === 'zh-Hans' ? zhPeriod(l).replace(/^\d{4} 年 /, '') : l.split(' ')[0].slice(0, 3)) : m.unit === 'quarter' ? l.replace(/^\d{2}(\d{2}) /, "'$1 ") : l;
  const note = t().areaNote.replace('{src}', m.source).replace('{p}', per(m.period)).replace('{lic}', m.licence);
  const on = watch.some((w) => w.n === s.name && w.st === s.state);
  const sec = agSections(s);
  $('area').innerHTML = `
    <div class="area-bar"><button class="ghost" data-back>← ${t().back}</button><span class="area-acts"><button class="ghost${inCmp(s) ? ' on' : ''}" data-cmp-add aria-pressed="${inCmp(s)}">${inCmp(s) ? '✓ ' + t().cmp.added : '+ ' + t().cmp.add}</button><button class="ghost${on ? ' on' : ''}" data-watch>${on ? '★ ' + t().watched : '☆ ' + t().watch}</button></span></div>
    ${cmpBar()}
    <h2 class="area-name">${esc(s.name)}</h2>
    <div class="area-sub">${s.kind === 'lga' ? t().councilArea + ' · ' : s.kind === 'region' ? t().policeRegion + ' · ' : ''}${stName(s.state)}${s.postcode ? ' ' + esc(s.postcode) : ''}${s.pop ? ` · ${t().residents.replace('{n}', num(s.pop))}` : ''}</div>
    ${saferLine(s)}
    ${s.band ? `<div class="band-pill" style="--bc:var(${BAND_VARS[s.band - 1]})"><i></i>${t().band[s.band]}</div>` : s.kind === 'region' ? '<div style="height:10px"></div>' : `<div class="band-pill" style="--bc:#cbd2dc"><i></i>${s.noIncidents ? t().noInc : t().noRate}</div>`}
    ${agNav(sec)}
    <section class="ag" id="ag-safety">
    <div class="stats">
      ${s.rate != null ? `<div class="stat"><small>${t().perK}</small><b>${s.rate}</b><span class="s2">${t().stateMedian.replace('{m}', m.median)}</span></div>` : ''}
      <div class="stat"><small>${t().total} · ${esc(per(m.period))}</small><b>${num(s.total)}</b>
        ${c ? `<span class="s2 ${c.cls}">${c.text} · ${t().change.replace('{p}', esc(per(m.prevPeriod)))}</span>` : ''}</div>
    </div>
    ${s.rate != null && (s.pop < 1000 || s.total > s.pop / 2) ? `<p class="hot-note">${t().fewResidents}</p>` : ''}
    ${s.typeRate ? `<div class="box"><h4>${t().typeSafety.replace('{st}', stName(s.state))}</h4>
      ${Object.entries(s.typeRate).map(([g, v]) => `<div class="trow"><span class="dot" style="--c:var(${BAND_VARS[s.typeBand[g] - 1]})"></span><span>${t().groups[g]}</span><b>${v}<small>${t().perKShort}</small></b><em>${t().band[s.typeBand[g]]}</em></div>`).join('')}</div>` : ''}
    <div class="box"><h4>${t().byType}</h4>
      ${groups.map(([g, v]) => `<div class="hbar"><span>${t().groups[g]}</span><div><i style="width:${(v / maxG) * 100}%"></i></div><b>${num(v)}</b></div>`).join('')}</div>
    <div class="box"><h4>${t().trend[m.unit]}</h4>
      <div class="cols">${s.trend.map((v, i) => `<div class="col" title="${esc(m.labels[i])}: ${num(v)}"><i style="height:${(v / maxT) * 100}%"></i><span>${esc(label(m.labels[i]))}</span></div>`).join('')}</div></div>
    <p class="note">${esc(note)} <a href="${esc(m.url)}" target="_blank" rel="noopener">↗</a></p>
    ${sec.safety}
    </section>${agRest(sec)}`;
}
// The place page in groups, with a bar of chips that jumps to each. Groups with nothing to show (yet) are left out.
const AG = ['safety', 'living', 'rent', 'school', 'health', 'near'];
function agSections(s) {
  return { safety: crashBox(s) + hazardBox(s) + noiseBox(s) + mineBox(s) + slipBox(s) + hazardHtml(), living: sunBox(s) + censusBox(s), rent: rentBox(s) + rightsBox(s) + asbestosBox(s),
    school: zonesBox(s), health: edBox(s), near: toiletBox(s) + nearbyHtml(s) };
}
const agNav = (sec) => `<nav class="ag-nav" aria-label="${t().ag.label}">${AG.filter((k) => k === 'safety' || sec[k].trim()).map((k) => `<button class="chip" data-ag="${k}">${t().ag[k]}</button>`).join('')}</nav>`;
const agRest = (sec) => AG.slice(1).filter((k) => sec[k].trim()).map((k) => `<section class="ag" id="ag-${k}"><h3 class="ag-h">${t().ag[k]}</h3>${sec[k]}</section>`).join('');

// Government school zones that cover the suburb's centre point (NSW, VIC, QLD, SA). Outlines load one at a time.
let zones = null, zonesLoading = null, zoneShown = null, zoneByName = null;
const zoneKey = (st, n) => st + String(n).toLowerCase().replace(/[^a-z0-9]/g, '');
// Zones a government school takes students from, matched by its name (the zone files carry no school id we share).
function zonesOfSchool(x) {
  if (x.sector !== 'gov' || !['NSW', 'VIC', 'QLD', 'SA'].includes(x.st)) return [];
  if (!zones) { loadZones(); return []; }
  if (!zoneByName) { zoneByName = new Map(); zones.zones.forEach(([st, , n], i) => { const k = zoneKey(st, n); zoneByName.set(k, [...(zoneByName.get(k) || []), i]); }); }
  return (zoneByName.get(zoneKey(x.st, x.name)) || []).map((i) => [i, ...zones.zones[i]]);
}
function schoolZoneBox(x) {
  const hits = zonesOfSchool(x); if (!hits.length) return '';
  const W = t().zn, src = zones.sources[x.st];
  return `<div class="box zn"><h4>${W.schoolTitle}</h4>${hits.map(([i, , lv]) => `<div class="zn-row"><small>${lv === 'p' ? W.primary : W.high}</small><b>${W.zoneOf}</b>
    <button class="chip ${zoneShown === i ? 'on' : ''}" data-zone="${i}">${zoneShown === i ? W.hide : W.show}</button></div>`).join('')}
    <p class="note">${W.schoolNote} <a href="${esc(src.finder)}" target="_blank" rel="noopener">${W.finder} ↗</a></p></div>`;
}
function loadZones() {
  zonesLoading ??= getData('/zones.json', []).then((d) => { if (!d?.at) { zonesLoading = null; return; } zones = d; zoneByName = null; if (areaName) renderArea(); if (selected?.kind === 'school') renderDetail(); });
  return zonesLoading;
}
function zonesBox(s) {
  if (s.kind === 'lga' || s.kind === 'region' || !['NSW', 'VIC', 'QLD', 'SA'].includes(s.state)) return '';
  if (!zones) { loadZones(); return ''; }
  const W = t().zn, hits = (zones.at[`${s.name}|${s.state}`] || []).map((i) => [i, ...zones.zones[i]]);
  if (!hits.length) return '';
  const src = zones.sources[s.state];
  const row = ([i, , lv, n]) => `<div class="zn-row"><small>${lv === 'p' ? W.primary : W.high}</small><b>${esc(n)}</b>
    <button class="chip ${zoneShown === i ? 'on' : ''}" data-zone="${i}">${zoneShown === i ? W.hide : W.show}</button></div>`;
  return `<div class="box zn"><h4>${W.title}</h4>${hits.sort((a, b) => (a[2] > b[2] ? 1 : -1)).map(row).join('')}
    <p class="note">${W.note} <a href="${esc(src.finder)}" target="_blank" rel="noopener">${W.finder} ↗</a> · <a href="${esc(src.link)}" target="_blank" rel="noopener">${esc(src.name)}</a>, CC BY</p></div>`;
}
async function showZone(i) {
  if (!map) return;
  if (zoneShown === i) { zoneShown = null; map.getSource('zone')?.setData({ type: 'FeatureCollection', features: [] }); zoneRefresh(); return; }
  const rings = await getData(`/zones/${i}.json`, []);
  if (!Array.isArray(rings)) return;
  if (!map.getSource('zone')) {
    map.addSource('zone', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'zone-fill', type: 'fill', source: 'zone', paint: { 'fill-color': '#7048e8', 'fill-opacity': 0.12 } });
    map.addLayer({ id: 'zone-line', type: 'line', source: 'zone', paint: { 'line-color': '#7048e8', 'line-width': 2.5 } });
  }
  map.getSource('zone').setData({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: rings } });
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const r of rings) for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  // On a phone the panel covers the lower part of the map: keep the zone above it.
  const sheet = narrow() ? document.querySelector('.panel')?.getBoundingClientRect() : null;
  const padding = sheet ? { top: 120, left: 30, right: 30, bottom: Math.max(30, innerHeight - sheet.top + 20) } : 60;
  map.fitBounds([[a, b], [c, d]], { padding, maxZoom: 15, duration: 800 });
  zoneShown = i; zoneRefresh();
}
function zoneRefresh() { if (areaName) renderArea(); if (selected?.kind === 'school') renderDetail(); }

// Rents now: the latest quarter of rental bonds for the suburb (NSW by postcode, VIC and SA by suburb).
let rents = null, rentsLoading = null;
function loadRents() {
  rentsLoading ??= getData('/rents.json', []).then((d) => { if (!d?.rents) { rentsLoading = null; return; } rents = d; if (areaName || cmpOpen) renderArea(); });
  return rentsLoading;
}
const rentOf = (name, st) => rents?.rents[st]?.[String(name).toLowerCase()] || null;
function rentBox(s) {
  if (s.kind === 'lga' || s.kind === 'region' || !['NSW', 'VIC', 'SA'].includes(s.state)) return '';
  if (!rents) { loadRents(); return ''; }
  const r = rentOf(s.name, s.state); if (!r?.all) return '';
  const W = t().rt, src = rents.sources[s.state], [m, ch, n] = r.all;
  const cells = [['f1', W.f1], ['f2', W.f2], ['h3', W.h3]].filter(([k]) => r[k]?.[0]).map(([k, l]) => `<div><dt>${l}</dt><dd>${dollars(r[k][0])}<small>${W.perWeek}</small></dd></div>`).join('');
  const chTxt = ch == null ? '' : `<span class="rt-ch ${ch > 0 ? 'up' : ch < 0 ? 'down' : ''}">${lang === 'zh-Hans' ? `${W.year} ` : ''}${ch > 0 ? '+' : ''}${ch}%${lang === 'zh-Hans' ? '' : ` ${W.year}`}</span>`;
  const basis = src.basis === 'postcode' ? W.byPc.replace('{pc}', r.pc) : src.basis === 'year' ? W.byYear : W.byQuarter;
  return `<div class="box rent"><h4>${W.title}</h4>
    <div class="rt-main"><b>${dollars(m)}</b><small>${W.perWeek} · ${W.all}</small>${chTxt}</div>
    ${cells ? `<dl class="cp-facts">${cells}</dl>` : ''}
    <p class="note">${basis}${n ? ` ${W.bonds.replace('{n}', num(n))}` : ''} ${esc(rents.period[s.state] || '')}. <a href="${esc(src.link)}" target="_blank" rel="noopener">${esc(src.name)} ↗</a>, CC BY 4.0</p></div>`;
}

// Nearest public emergency departments, with how long people spent there over the last financial year (AIHW).
// Brisbane Eat Safe star ratings: loaded the first time the box is opened (about 330 KB).
let eatsafe = null, eatsafeLoading = null;
const esNorm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ');
function renderEatSafe() {
  const out = $('esout');
  if (!eatsafe) {
    out.innerHTML = skeleton(2);
    eatsafeLoading ??= getData('/eatsafe.json', ['items']).then((d) => {
      eatsafeLoading = null;
      if (d) { for (const r of d.items) r.k = esNorm(`${r[0]} ${r[2]}`); eatsafe = d; renderEatSafe(); } else out.innerHTML = `<p class="meta">${t().esFail}</p>`;
    });
    return;
  }
  const words = esNorm($('esq').value).split(' ').filter(Boolean);
  if (!words.length) { out.innerHTML = `<p class="meta">${t().esHint.replace('{n}', num(eatsafe.items.length))}</p>`; return; }
  const hits = eatsafe.items.filter((r) => words.every((w) => r.k.includes(w)));
  out.innerHTML = hits.length
    ? `<ul class="es-list">${hits.slice(0, 30).map((r) => { const at = esAt(r[2]); return `<li${at ? ` data-pin="${at}" data-approx="1" data-c="#c98a00" tabindex="0"` : ''}><span class="es-st" aria-label="${r[3]} / 5">${'★'.repeat(r[3])}<i>${'★'.repeat(5 - r[3])}</i></span><b>${esc(r[0])}</b><small>${esc(r[1])}, ${esc(r[2])}${r[4] ? ` · ${esc(r[4])}` : ''}</small></li>`; }).join('')}</ul>`
      + (hits.length > 30 ? `<p class="meta">${t().esMore.replace('{n}', num(hits.length - 30))}</p>` : '')
    : `<p class="meta">${t().esNone}</p>`;
}
// Only the suburb is published, so the pin goes at the suburb's centre (QLD localities).
// Names shared across QLD carry "(Brisbane)" etc.: the one closest to the Brisbane CBD wins.
const esAt = (sub) => {
  const q = sub.toLowerCase() === 'brisbane' ? 'brisbane city' : sub.toLowerCase(), all = (localities || []).filter((x) => x[1] === 'QLD' && (x[0].toLowerCase() === q || baseName(x[0]).toLowerCase() === q));
  const l = all.sort((a, b) => Math.hypot(a[2] + 27.47, a[3] - 153.02) - Math.hypot(b[2] + 27.47, b[3] - 153.02))[0];
  return l ? `${l[2]},${l[3]}` : '';
};
$('eatsafe')?.addEventListener('toggle', () => { if ($('eatsafe').open) { if (!localities) loadLocalities().then(renderEatSafe); renderEatSafe(); } else clearRowPin(); });
$('esq')?.addEventListener('input', () => renderEatSafe());

let hospitals = null, hospitalsLoading = null;
// Today at the suburb: high temperature, peak UV and the sun protection window (UV 3 and above, as SunSmart uses).
// Open-Meteo forecast (CC BY 4.0), one request per suburb, kept for the session.
const sunCache = {};
const UV_LV = (u) => (u < 3 ? 0 : u < 6 ? 1 : u < 8 ? 2 : u < 11 ? 3 : 4), UV_C = ['#3a9d23', '#d9b300', '#e87a00', '#d7263d', '#7b3fa0'];
function sunBox(s) {
  const c = areaCentre(s); if (!c || s.kind === 'region') return '';
  const key = `${c[0].toFixed(2)},${c[1].toFixed(2)}`, d = sunCache[key];
  if (d === undefined) {
    sunCache[key] = null;
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c[0].toFixed(3)}&longitude=${c[1].toFixed(3)}&hourly=uv_index&daily=temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_probability_max&timezone=auto&forecast_days=1`)
      .then((r) => (r.ok ? r.json() : null)).then((j) => { sunCache[key] = j?.daily ? j : false; if (areaName) renderArea(); }).catch(() => { sunCache[key] = false; });
    return '';
  }
  if (!d) return '';
  const W = t().sun, dl = d.daily, uv = Math.round(dl.uv_index_max[0]), lv = UV_LV(uv);
  const hrs = d.hourly.time.filter((_, i) => d.hourly.uv_index[i] >= 3).map((x) => x.slice(11, 16));
  const win = hrs.length ? W.protect.replace('{a}', hrs[0]).replace('{b}', `${String(+hrs[hrs.length - 1].slice(0, 2) + 1).padStart(2, '0')}:00`) : W.noNeed;
  return `<div class="box sun"><h4>${W.title}</h4>
    <div class="sun-main"><div><small>${W.temp}</small><b>${Math.round(dl.temperature_2m_max[0])}°</b><span>${W.low} ${Math.round(dl.temperature_2m_min[0])}° · ${W.rain} ${dl.precipitation_probability_max[0] ?? 0}%</span></div>
      <div><small>${W.uv}</small><b style="color:${UV_C[lv]}">${Math.round(uv)}</b><span>${W.lv[lv]}</span></div></div>
    <p class="sun-win" style="--c:${UV_C[lv]}">${win}</p>
    <p class="note">${W.note} <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo ↗</a>, CC BY 4.0</p></div>`;
}

// Victoria only: what a rental provider must tell you before you sign (Residential Tenancies Act ss 30B–30E,
// as listed by Consumer Affairs Victoria). Other states have no list we could confirm on an official page.
const VIC_RIGHTS_URL = 'https://www.consumer.vic.gov.au/housing/renting/starting-and-changing-rental-agreements/applying-signing-and-moving-in/knowing-your-rights-when-signing-an-agreement';
function rightsBox(s) {
  if (s.state !== 'VIC' || s.kind === 'lga' || s.kind === 'region') return '';
  const W = t().vr;
  return `<details class="box vr"><summary><h4>${W.title}</h4><small>${W.sub}</small></summary>
    <ul>${W.items.map((x) => `<li>${x}</li>`).join('')}</ul>
    <p class="note">${W.note} <a href="${VIC_RIGHTS_URL}" target="_blank" rel="noopener">Consumer Affairs Victoria ↗</a></p></details>`;
}

// NSW Loose-fill Asbestos Insulation Register: we only explain it and link to the official address search on nsw.gov.au.
const LFAI_URL = 'https://www.nsw.gov.au/housing-and-construction/safety-home/loose-fill-asbestos-insulation/loose-fill-asbestos-insulation-register';
function asbestosBox(s) {
  if (s.state !== 'NSW') return '';
  const W = t().lfai;
  return `<details class="box vr"><summary><h4>${W.title}</h4><small>${W.sub}</small></summary>
    <ul>${W.items.map((x) => `<li>${x}</li>`).join('')}</ul>
    <p class="note"><a href="${LFAI_URL}" target="_blank" rel="noopener">${W.link} ↗</a> · NSW Fair Trading <a href="tel:133220">13 32 20</a></p></details>`;
}

// Nearest public toilets to the suburb's centre (National Public Toilet Map), one file per state, loaded on first use.
const toilets = {}, toiletsLoading = {};
function toiletBox(s) {
  const c = areaCentre(s); if (!c || !s.state) return '';
  const set = toilets[s.state];
  if (!set) { toiletsLoading[s.state] ??= getData(`/toilets-${s.state}.json`, ['items']).then((d) => { if (d) { toilets[s.state] = d; if (areaName) renderArea(); if (tab === 'travel' && tvView === 'use') renderTravelUse(); } else delete toiletsLoading[s.state]; }); return ''; }
  const W = t().wc;
  const near = set.items.map((r) => ({ r, d: km(c, [r[0], r[1]]) })).filter((o) => o.d <= 3).sort((a, b) => a.d - b.d).slice(0, 5);
  if (!near.length) return '';
  const tags = (f) => W.tags.map((l, i) => (f & (1 << i) ? `<span class="wc-tag${i >= 5 ? ' warn' : ''}">${l}</span>` : '')).join('');
  return `<div class="box wc"><h4>${W.title}</h4>
    ${near.map(({ r, d }) => `<div class="wc-row" data-pin="${r[0]},${r[1]}" data-c="#0b7a75" tabindex="0"><div><b>${esc(r[2])}</b><small>${t().km.replace('{d}', d < 10 ? d.toFixed(1) : Math.round(d))}</small></div>
      <p>${r[5] ? `<span class="wc-h">${r[5] === '24h' ? W.allDay : esc(r[5])}</span>` : ''}${tags(r[6])}${r[7] ? ` <a href="https://toiletmap.gov.au/facility/${r[7]}" target="_blank" rel="noopener">${W.more}</a>` : ''}</p></div>`).join('')}
    <p class="note">${s.name ? W.note : W.noteMe} <a href="${esc(set.link)}" target="_blank" rel="noopener">National Public Toilet Map ↗</a>, CC BY 3.0 AU</p></div>`;
}

function edBox(s) {
  const c = areaCentre(s); if (!c) return '';
  if (!hospitals) { hospitalsLoading ??= getData('/hospitals.json', ['hospitals']).then((d) => { if (d) { hospitals = d; if (areaName) renderArea(); } else hospitalsLoading = null; }); return ''; }
  const W = t().ed;
  const near = hospitals.hospitals.map((h) => ({ h, d: km(c, h.at) })).filter((o) => o.d <= 60).sort((a, b) => a.d - b.d).slice(0, 3);
  if (!near.length) return '';
  const hm = (m) => (m >= 60 ? W.hm.replace('{h}', Math.floor(m / 60)).replace('{m}', Math.round(m % 60)) : W.m.replace('{m}', Math.round(m)));
  const yr = hospitals.period ? `${hospitals.period[0].slice(0, 4)}–${hospitals.period[1].slice(2, 4)}` : '';
  return `<div class="box ed"><h4>${W.title}</h4>
    ${near.map(({ h, d }) => `<div class="ed-row" data-pin="${h.at[0]},${h.at[1]}" data-c="#d6336c" tabindex="0"><div><b>${esc(h.n)}</b><small>${t().km.replace('{d}', d < 10 ? d.toFixed(1) : Math.round(d))}</small></div>
      <dl>${h.med ? `<div><dt>${W.med}</dt><dd>${hm(h.med)}</dd></div>` : ''}${h.in4 != null ? `<div><dt>${W.in4}</dt><dd>${h.in4}%</dd></div>` : ''}</dl></div>`).join('')}
    <p class="note"><b>${W.call}</b> ${W.note.replace('{y}', yr)} <a href="${esc(hospitals.link)}" target="_blank" rel="noopener">AIHW MyHospitals ↗</a>, CC BY 4.0</p></div>`;
}

// Who lives here: Census 2021 for the suburb (ABS), loaded the first time a suburb is opened.
let census = null, censusLoading = null;
function loadCensus() {
  censusLoading ??= getData('/census.json', []).then((d) => { if (!d?.suburbs) { censusLoading = null; return; } census = d; if (areaName || cmpOpen) renderArea(); });
  return censusLoading;
}
const censusOf = (name, state) => census?.suburbs[`${String(name).toLowerCase()}|${state}`] || null;
const dollars = (v) => `$${num(v)}`;
function censusBox(s) {
  if (s.kind === 'lga' || s.kind === 'region') return '';
  if (!census) { loadCensus(); return ''; }
  const p = censusOf(s.name, s.state); if (!p) return '';
  const W = t().cp, zh = lang === 'zh-Hans';
  const langName = (k) => (LANG_NAMES[k] || [k, k])[zh ? 1 : 0];
  const facts = [
    [W.people, num(p.people)], [W.age, p.age], [W.income, p.income ? `${dollars(p.income)}<small>${W.perWeek}</small>` : ''],
    [W.rent, p.rent ? `${dollars(p.rent)}<small>${W.perWeek}</small>` : ''], [W.rented, p.rented != null ? `${p.rented}%` : ''], [W.flats, p.flats != null ? `${p.flats}%` : ''],
  ].filter(([, v]) => v !== '' && v != null);
  const langs = p.langs.map(([k, v]) => `<span class="cp-lang"><b>${esc(langName(k))}</b> ${v}%</span>`).join('');
  return `<div class="box cp"><h4>${W.title}</h4>
    <dl class="cp-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${p.langs.length ? `<p class="cp-row"><small>${W.langs}</small>${langs}<span class="cp-lang muted">${W.enOnly} ${p.enOnly}%</span></p>` : ''}
    ${p.seifa ? `<div class="cp-seifa"><small>${W.seifa.replace('{st}', stName(s.state))}</small><div class="cp-dec" aria-label="${p.seifa}/10">${Array.from({ length: 10 }, (_, i) => `<i class="${i < p.seifa ? 'on' : ''}"></i>`).join('')}<b>${p.seifa}/10</b></div><small class="muted">${W.seifaWhat}</small></div>` : ''}
    <p class="note">${W.note} <a href="https://www.abs.gov.au/census/find-census-data" target="_blank" rel="noopener">ABS ↗</a></p></div>`;
}
function hazardBox(s) {
  const c = areaCentre(s);
  if (!c) return '';
  if (!['NSW', 'VIC', 'WA'].includes(s.state)) return `<div class="box"><h4>${t().hzFire}</h4><p class="s2">${t().hzNoData}</p></div>`;
  const k = `${s.state}:${c[0]},${c[1]}`;
  if (!(k in hzCache)) { fireAt(s.state, c).then(() => { if (areaName === s.name) renderArea(); }); return `<div class="box"><h4>${t().hzFire}</h4><p class="s2">…</p></div>`; }
  const r = hzCache[k];
  return `<div class="box"><h4>${t().hzFire}</h4><div class="trow"><span class="dot" style="--c:${r ? '#e8590c' : '#2b9a66'}"></span><span>${r == null ? t().hzNoData : r ? t().hzIn : t().hzOut}</span></div><p class="s2">${t().hzCentre}</p></div>`;
}
// VIC planning schemes mark land near airports with an Airport Environs Overlay (Melbourne Airport: MAEO, others: AEO),
// read from the same Vicmap Planning layer. Shown only when the area's centre is inside one.
const noiseCache = {};
function noiseBox(s) {
  const c = areaCentre(s);
  if (!c || !['VIC', 'NSW'].includes(s.state)) return '';
  const k = `${c[0]},${c[1]}`;
  if (!(k in noiseCache)) {
    noiseCache[k] = undefined;
    const b = [c[1] - 0.0005, c[0] - 0.0005, c[1] + 0.0005, c[0] + 0.0005].join(',');
    // NSW: the ePlanning "Airport Noise" layer (ANEF contours that some councils put in their LEP; Sydney Airport is not in it).
    const nsw = `https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/ePlanning/Planning_Portal_Protection/MapServer/235/query?geometry=${c[1]},${c[0]}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=ANEF_CODE&returnGeometry=false&f=json`;
    (s.state === 'NSW'
      ? fetch(nsw).then((r) => r.json()).then((d) => { const a = (d.features || []).map((f) => f.attributes.ANEF_CODE).filter(Boolean).sort().pop(); noiseCache[k] = a ? { scheme_code: 'ANEF', zone_code: a } : null; })
      : fetch(`https://opendata.maps.vic.gov.au/geoserver/wms?service=WMS&version=1.1.1&request=GetFeatureInfo&layers=open-data-platform:plan_overlay&query_layers=open-data-platform:plan_overlay&srs=EPSG:4326&bbox=${b}&width=11&height=11&x=5&y=5&info_format=application/json&feature_count=30`)
      .then((r) => r.json()).then((d) => { noiseCache[k] = (d.features || []).map((f) => f.properties).find((p) => p.scheme_code === 'MAEO' || p.scheme_code === 'AEO') || null; }))
      .catch(() => { noiseCache[k] = null; }).finally(() => { if (areaName === s.name) renderArea(); });
    return '';
  }
  const p = noiseCache[k];
  if (!p) return '';
  const W = t().noise;
  return `<div class="box"><h4>${W.title}</h4><div class="trow"><span class="dot" style="--c:#c2255c"></span><span>${p.scheme_code === 'ANEF' ? W.anef.replace('{c}', esc(p.zone_code)) : `${p.scheme_code === 'MAEO' ? W.maeo : W.aeo} <small>(${esc(p.zone_code)})</small>`}</span></div>
    <p class="s2">${W.what} ${t().hzCentre}</p><p class="note">${s.state === 'NSW' ? 'NSW Planning Portal' : 'Vicmap Planning'}, CC BY 4.0</p></div>`;
}
// NSW Mine Subsidence Districts (Subsidence Advisory NSW, via the ePlanning service). Shown only when the centre is inside one.
const mineCache = {};
function mineBox(s) {
  const c = areaCentre(s);
  if (!c || s.state !== 'NSW') return '';
  const k = `${c[0]},${c[1]}`;
  if (!(k in mineCache)) {
    mineCache[k] = undefined;
    fetch(`https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/ePlanning/Planning_Portal_Subsidence_Advisory/MapServer/248/query?geometry=${c[1]},${c[0]}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=DISTRICTNAME&returnGeometry=false&f=json`)
      .then((r) => r.json()).then((d) => { mineCache[k] = d.features?.[0]?.attributes?.DISTRICTNAME || null; })
      .catch(() => { mineCache[k] = null; }).finally(() => { if (areaName === s.name) renderArea(); });
    return '';
  }
  const n = mineCache[k];
  if (!n) return '';
  const W = t().mine;
  return `<div class="box"><h4>${W.title}</h4><div class="trow"><span class="dot" style="--c:#795548"></span><span>${W.in.replace('{n}', esc(n.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase())))}</span></div>
    <p class="s2">${W.what} ${t().hzCentre}</p>
    <p class="note"><a href="https://www.nsw.gov.au/departments-and-agencies/subsidence-advisory/mine-subsidence-districts" target="_blank" rel="noopener">Subsidence Advisory NSW ↗</a> · (02) 4908 4300</p></div>`;
}
// Land the planning scheme marks for landslip: NSW "Landslide Risk Land" (council LEPs), VIC Erosion Management Overlay.
const slipCache = {};
function slipBox(s) {
  const c = areaCentre(s);
  if (!c || !['NSW', 'VIC'].includes(s.state)) return '';
  const k = `${c[0]},${c[1]}`;
  if (!(k in slipCache)) {
    slipCache[k] = undefined;
    const b = [c[1] - 0.0005, c[0] - 0.0005, c[1] + 0.0005, c[0] + 0.0005].join(',');
    (s.state === 'NSW'
      ? fetch(`https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/ePlanning/Planning_Portal_Hazard/MapServer/232/query?geometry=${c[1]},${c[0]}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=OBJECTID&returnGeometry=false&f=json`).then((r) => r.json()).then((d) => !!d.features?.length)
      : fetch(`https://opendata.maps.vic.gov.au/geoserver/wms?service=WMS&version=1.1.1&request=GetFeatureInfo&layers=open-data-platform:plan_overlay&query_layers=open-data-platform:plan_overlay&srs=EPSG:4326&bbox=${b}&width=11&height=11&x=5&y=5&info_format=application/json&feature_count=30`)
        .then((r) => r.json()).then((d) => (d.features || []).some((f) => f.properties.scheme_code === 'EMO')))
      .then((v) => { slipCache[k] = v; }).catch(() => { slipCache[k] = null; }).finally(() => { if (areaName === s.name) renderArea(); });
    return '';
  }
  if (!slipCache[k]) return '';
  const W = t().slip;
  return `<div class="box"><h4>${W.title}</h4><div class="trow"><span class="dot" style="--c:#8d6e63"></span><span>${s.state === 'NSW' ? W.nsw : W.vic}</span></div>
    <p class="s2">${W.what} ${t().hzCentre}</p><p class="note">${s.state === 'NSW' ? 'NSW Planning Portal' : 'Vicmap Planning'}, CC BY 4.0</p></div>`;
}
function hazardHtml() {
  return `<div class="hz"><b>${t().hazards}</b>
    <button class="chip ${hz.fire ? 'on' : ''}" data-hz="fire"><span class="dot" style="--c:#e8590c"></span>${t().hzFire}</button>
    <button class="chip ${hz.flood ? 'on' : ''}" data-hz="flood"><span class="dot" style="--c:#1c7ed6"></span>${t().hzFlood}</button>
    <button class="chip ${hz.school ? 'on' : ''}" data-hz="school"><span class="dot" style="--c:#7048e8"></span>${t().hzSchool}</button>
    <small>${t().hzNote}</small></div>`;
}
// Nearby: police stations, current incidents and recent news around the area's centre.
let places = null, placesLoading = null;
let crashes = null, crashesLoading = null, schools = null, schoolsLoading = null;
function loadCrashes() {
  crashesLoading ??= getData('/crashes.json', ['points']).then((d) => {
    crashes = d; if (!d) return;
    if (map?.getSource('crashes')) map.getSource('crashes').setData(crashGeo());
    if (areaName) renderArea(); if (selected) renderDetail(); if (roadTab()) renderRoads();
  });
  return crashesLoading;
}
function loadSchools() {
  schoolsLoading ??= getData('/schools.json', ['schools']).then((d) => {
    schools = d; if (!d) return;
    for (const x of d.schools) if (x.st === 'NSW') x.level = nswLevel(x.level, x.years); // files built before the rule
    applySchoolLayer(); renderSchools(); if (areaName) renderArea(); if (selected?.kind === 'school') renderDetail();
  });
  return schoolsLoading;
}
const crashGeo = () => ({ type: 'FeatureCollection', features: (crashes?.points || []).map((p) => ({ type: 'Feature', properties: { s: p[2], y: p[3] }, geometry: { type: 'Point', coordinates: [p[1], p[0]] } })) });
// Points inside the area polygon (ray casting over every ring).
function inArea(f, lat, lon) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let inside = false;
  for (const poly of polys) for (const ring of poly) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function crashBox(s) {
  const f = areasGeo?.features.find((x) => x.properties.n === s.name && x.properties.st === s.state);
  if (!f || !crashes?.sources?.[s.state] && crashes) return '';
  if (!f || !['NSW', 'QLD', 'VIC', 'SA'].includes(s.state)) return '';
  loadCrashes();
  if (!crashes) return `<div class="box"><h4>${t().crashTitle}</h4><p class="s2">…</p></div>`;
  const [[x0, y0], [x1, y1]] = bbox(f);
  const pts = crashes.points.filter((p) => p[4] === s.state && p[1] >= x0 && p[1] <= x1 && p[0] >= y0 && p[0] <= y1 && inArea(f, p[0], p[1]));
  const fatal = pts.filter((p) => p[2] === 1).length;
  const per = s.pop ? Math.round((pts.length / s.pop) * 10000) / 10 : null;
  return `<div class="box"><h4>${t().crashTitle}</h4>
    <div class="stats"><div class="stat"><small>${t().crashSerious}</small><b>${num(pts.length)}</b><span class="s2">${t().crashYears.replace('{y}', crashes.sources[s.state])}${per != null ? ` · ${t().crashPer.replace('{n}', per)}` : ''}</span></div>
    <div class="stat"><small>${t().crashFatal}</small><b>${num(fatal)}</b></div></div>
    <p class="s2">${t().crashNote}</p></div>`;
}
function loadPlaces() {
  // places.json (police stations from Overpass) isn't shipped: the public Overpass endpoint isn't for automated use.
  places ??= { police: [] }; placesLoading ??= Promise.resolve();
  return placesLoading;
}
function nearbyHtml(s) {
  const c = areaCentre(s);
  if (!c) return '';
  loadPlaces();
  const near = (arr, maxKm) => arr.filter((x) => x.at && !x.approx).map((x) => ({ x, d: km(c, x.at) })).filter((o) => o.d <= maxKm).sort((a, b) => a.d - b.d);
  const stations = places ? near(places.police, 30).slice(0, 3) : [];
  loadSchools();
  const sch = schools ? near(schools.schools, 3).slice(0, 4) : [];
  const live = near(news.live, 25).slice(0, 4);
  const items = [...near(news.items, 15).map((o) => ({ ...o, kind: 'news' })), ...near(media.items, 15).map((o) => ({ ...o, kind: 'media' }))]
    .sort((a, b) => (b.x.date || '').localeCompare(a.x.date || '')).slice(0, 5);
  const d = (v) => t().km.replace('{d}', v < 1 ? '<1' : Math.round(v));
  return `<div class="box near"><h4>${t().nearby}</h4>
    <h5>${t().nearPolice}</h5>
    ${stations.length ? stations.map(({ x, d: v }) => `<div class="nrow"><span class="dot" style="--c:#2f4bd6"></span><span>${esc(x.name)}${x.phone ? ` · <a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>` : ''}</span><em>${d(v)}</em></div>`).join('') : `<p class="s2">${places ? t().nearNone : '…'}</p>`}
    <p class="s2">${t().policeLine}</p>
    ${['NSW', 'VIC', 'QLD'].includes(s.state) ? `<h5>${t().nearSchools}</h5>
    ${sch.length ? sch.map(({ x, d: v }) => `<div class="nrow"><span class="dot" style="--c:#7048e8"></span><span>${esc(x.name)} <small>${t().level2[x.level] || ''} · ${t().sector[x.sector] || ''}</small></span><em>${d(v)}</em></div>`).join('') : `<p class="s2">${schools ? t().nearNone : '…'}</p>`}` : ''}
    <h5>${t().nearLive}</h5>
    ${live.length ? live.map(({ x, d: v }) => `<div class="nrow"><span class="lvl ${x.level}" style="--lc:var(--l-${x.level})">${t().level[x.level]}</span><span>${esc(title(x))}</span><em>${d(v)}</em></div>`).join('') : `<p class="s2">${t().nearNone}</p>`}
    <h5>${t().nearNews}</h5>
    ${items.length ? items.map(({ x, d: v, kind }) => `<a class="nrow" href="${esc(x.link)}" target="_blank" rel="noopener"><span class="dot" style="--c:var(--c-${x.category})"></span><span>${esc(title(x))} <small>${kind === 'media' ? esc(x.outlet) : t().srcPolice} · ${fmt(x.date, { day: 'numeric', month: 'short' })}</small></span><em>${d(v)}</em></a>`).join('') : `<p class="s2">${t().nearNone}</p>`}
  </div>`;
}

// ---------- statistics ----------
// Area safety overview: pick a state (chips), then one summary card, then a ranked list with bars.
let rankDir = 'high', rankHub = false;
// Suburb finder: filters on the ranking list. safer: share of the state's suburbs with a higher rate (0, 50 or 75).
let fqMatch = null; // names of the state's suburbs that pass the finder, for the map; null when it is off
let fq = { ...FINDER_DEFAULT }, fqOpen = false, finder = null, finderLoading = null;
function loadFinder() { finderLoading ??= getData('/suburbs/vic/_finder.json', []).then((d) => { const r = finderRows(d); if (!r.length) { finderLoading = null; return; } finder = new Map(r.map((x) => [x.id, x])); renderStats(); }); return finderLoading; }
const fqOn = () => activeKeys(fq).length > 0;
// Area safety has two views, one at a time: suburb crime rates, or the recent incidents list.
let safeView = 'rates';
const safeSeg = () => `<div class="seg safe-seg">${['rates', 'inc'].map((v) => `<button class="${safeView === v ? 'on' : ''}" data-sv="${v}">${t().safeViews[v]}</button>`).join('')}</div>`;
function incBase() {
  const since = Date.now() - incDays * 864e5;
  return (inc?.items || []).map((x, i) => ({ x, i })).filter(({ x }) => +new Date(x.date) >= since && (x.category !== 'fire' || subOf(x) === 'arson') // bushfire news is not a crime report
    && (scope ? x.at && inScope(x.at) : (!rankState || x.state === rankState) && inScope(x.at)));
}
const incFiltered = () => incBase().filter(({ x }) => !incSub || (subOf(x) || x.category) === incSub);
function incCard({ x, i }) {
  const sel = selected?.kind === 'inc' && selected.i === i;
  return `<article tabindex="0" class="card inc${sel ? ' sel' : ''}" data-kind="inc" data-i="${i}" style="--c:var(--c-${x.category})">
    <div class="card-top"><span class="dot" style="--c:var(--c-${x.category})"></span><b>${typeLabel(x)}</b>${statusTag(x)}
      ${x.place ? `<span class="sep"></span><span>${esc(x.place)}</span>` : ''}<time>${rel(x.date)}</time></div>
    <h3${x.lang !== 'en' ? ` lang="${x.lang}"` : ''}>${esc(title(x))}</h3>
    <div class="card-foot"><span>${x.src === 'police' ? t().srcPolice : esc(x.outlet)}</span>${alsoTag(x)}${x.approx || !x.at ? `<span class="muted">· ${t().incApprox}</span>` : ''}</div></article>`;
}
function incBlock() {
  if (!inc) return '';
  const base = incBase(), list = incFiltered(), show = list.slice(0, 6 + incMore);
  const keys = [...new Set(base.map(({ x }) => subOf(x) || x.category))];
  const cnt = (k) => base.filter(({ x }) => (subOf(x) || x.category) === k).length;
  keys.sort((a, b) => cnt(b) - cnt(a));
  return `<section class="incs"><div class="inc-head"><h4 class="sr-only">${t().incTitle}</h4>
      <span class="segs">${[7, 30, 90].map((d) => `<button class="seg ${d === incDays ? 'on' : ''}" data-incd="${d}">${t().incDays.replace('{d}', d)}</button>`).join('')}</span></div>
    <p class="inc-note">${t().incNote.replace('{p}', scope ? esc(scopeLabel()) : rankState ? stName(rankState) : t().allStates)}</p>
    ${keys.length > 1 ? `<div class="chips">${['', ...keys].map((k) => `<button class="chip ${k === incSub ? 'on' : ''}" data-incs="${k}">${k ? t().sub[k] || t().cat[k] : t().all} <em>${k ? cnt(k) : base.length}</em></button>`).join('')}</div>` : ''}
    ${show.map(incCard).join('') || `<p class="empty">${t().incNone}</p>`}
    ${list.length > show.length ? `<button class="more" data-incmore>${t().showMore.replace('{n}', Math.min(10, list.length - show.length))}</button>` : ''}</section>`;
}
document.addEventListener('click', (e) => {
  const d = e.target.closest('[data-incd]'), c = e.target.closest('[data-incs]'), m = e.target.closest('[data-incmore]');
  if (d) { incDays = +d.dataset.incd; incMore = 0; } else if (c) { incSub = c.dataset.incs; incMore = 0; } else if (m) { incMore += 10; } else return;
  renderStats(); applyInc();
});
function applyInc() {
  if (!map?.getSource('inc')) return;
  const pts = incFiltered().filter(({ x }) => x.at && !x.approx);
  map.getSource('inc').setData({ type: 'FeatureCollection', features: pts.map(({ x, i }) => ({ type: 'Feature', properties: { i, c: x.category }, geometry: { type: 'Point', coordinates: [x.at[1], x.at[0]] } })) });
  for (const id of ['inc-pt']) map.setLayoutProperty(id, 'visibility', mode() === 'safety' && !areaName && safeView === 'inc' ? 'visible' : 'none');
}
function renderStats() {
  if (mode() === 'fuel' && !areaName) { $('stats').innerHTML = fuelPanel(); hoverRow(null); applyInc(); return; } // needs no suburb figures
  if (!stats) { $('stats').innerHTML = skeleton(5); return; }
  const states = Object.keys(stats.states);
  const m = stats.states[rankState];
  if (!m) return renderStatsAll(states);
  const pct = m.prevTotal ? Math.round(((m.total - m.prevTotal) / m.prevTotal) * 100) : null;
  const top = Object.entries(m.groups).filter(([g]) => g !== 'other').sort((a, b) => b[1] - a[1]).slice(0, 4);
  const maxG = top[0]?.[1] || 1;
  const types = ['', 'theft', 'breakin', 'assault', 'damage', 'robbery', 'fraud'];
  const pop = [['Melbourne', 'VIC'], ['Box Hill', 'VIC'], ['Richmond', 'VIC'], ['Footscray', 'VIC'], ['Clayton', 'VIC'], ['Glen Waverley', 'VIC'], ['St Kilda', 'VIC'], ['Geelong', 'VIC'], ['Ballarat Central', 'VIC'], ['Bendigo', 'VIC']]
    .filter(([n, st]) => stats.suburbs.some((x) => x.name === n && x.state === st));
  const watched = watch.filter((w) => stats.suburbs.some((x) => x.name === w.n && x.state === w.st));
  const quick = [...watched.map((w) => ({ n: w.n, st: w.st, star: true })), ...pop.filter(([n, st]) => !watched.some((w) => w.n === n && w.st === st)).map(([n, st]) => ({ n, st }))];

  const W = t().mc, zh = lang === 'zh-Hans';
  const mcRow = rankState === 'VIC' ? `<div class="mc-row"><span class="chips-lab">${esc(W.lab)}</span><div class="chips scroll mc-chips" role="radiogroup" aria-label="${esc(W.lab)}">${MC_KEYS.map((k) => { const on = k === 'uni' ? UNI_KEYS.includes(colourBy) : colourBy === k; return `<button type="button" class="chip${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-mc="${k === 'uni' ? lastUni : k}">${esc(W.k[k || 'crime'])}</button>`; }).join('')}</div></div>`
    + (UNI_KEYS.includes(colourBy) ? `<div class="chips mc-unis" role="radiogroup" aria-label="${esc(W.k.uni)}">${UNI_KEYS.map((u) => `<button type="button" class="chip${colourBy === u ? ' on' : ''}" role="radio" aria-checked="${colourBy === u}" data-mc="${u}">${esc(W.k[u])}</button>`).join('')}</div>` : '') : '';
  // Fire and flood areas sit on top of any colouring, so their switches stay whatever the map is coloured by.
  const hzBtns = ['fire', 'flood'].map((k) => `<button class="pill-btn ${hz[k] ? 'on' : ''}${HZ_STATES[k].includes(rankState) ? '' : ' nodata'}" data-hz="${k}" title="${HZ_STATES[k].map(stName).join(t().listSep)}">${icon(k, 13)} ${t()[{ fire: 'hzFire', flood: 'hzFlood', school: 'hzSchool' }[k]]}</button>`).join('');
  if (colourBy && rankState === 'VIC') { $('stats').innerHTML = `<div class="fbar">${mcRow}<div class="pills">${hzBtns}</div>${['fire', 'flood'].some((k) => hz[k]) ? `<p class="hz-cover">${t().hzCover.replace('{fire}', HZ_STATES.fire.map(stName).join(t().listSep)).replace('{school}', HZ_STATES.school.map(stName).join(t().listSep))}</p>` : ''}</div>` + metricPanel(colourBy); rankThumbs(); applyInc(); return; }
  void zh;
  const fbar = `<div class="fbar">${mcRow}
    <div class="pills">${pill('rtype', rankType, types.map((g) => [g, g ? t().groups[g] : t().rankAll]), '', t().pCrime)}
      ${hzBtns}</div>
    ${['fire', 'flood', 'school'].some((k) => hz[k]) ? `<p class="hz-cover">${t().hzCover.replace('{fire}', HZ_STATES.fire.map(stName).join(t().listSep)).replace('{school}', HZ_STATES.school.map(stName).join(t().listSep))}</p>` : ''}
  </div>`;
  const summary = `<div class="ssum">
    <div class="ssum-top"><div><small>${stName(rankState)} · ${esc(per(m.period))}</small><b>${num(m.total)}</b><span>${t().offences}</span></div>
      ${pct != null ? `<span class="delta ${pct >= 5 ? 'up' : pct <= -5 ? 'down' : ''}">${pct > 0 ? '+' : ''}${pct}%<small>${t().vsPrev}</small></span>` : ''}</div>
    ${top.map(([g, v]) => `<div class="hbar"><span>${t().groups[g]}</span><div><i style="width:${(v / maxG) * 100}%"></i></div><b>${num(v)}</b></div>`).join('')}
  </div>`;
  const quickHtml = `<h4 class="day">${watched.length ? t().watchPop : t().popular}</h4>
    <div class="chips scroll">${quick.map((q) => `<button class="chip${q.star ? ' star' : ''}" data-n="${esc(q.n)}" data-st="${q.st}">${q.star ? '★ ' : ''}${esc(q.n)} <em>${stName(q.st)}</em></button>`).join('')}</div>`;

  let list;
  if (m.level === 'region') {
    const regs = stats.suburbs.filter((x) => x.state === rankState).map((x) => ({ x, v: rankType ? x.groups[rankType] || 0 : x.total })).sort((a, b) => b.v - a.v);
    const mx = regs[0]?.v || 1;
    list = `<h4 class="day">${t().regionsTitle.replace('{st}', stName(rankState))}</h4><div class="rank">${regs.map(({ x, v }, i) => `<button class="rk" data-n="${esc(x.name)}" data-st="${x.state}"><span class="ri">${i + 1}</span><span class="rn">${esc(x.name)}</span><span class="rb"><i style="width:${(v / mx) * 100}%;background:var(--brand)"></i></span><b>${num(v)}</b></button>`).join('')}</div><p class="note">${t().regionNote}</p>`;
  } else {
    const rateOf = (x) => (rankType ? x.typeRate?.[rankType] : x.rate);
    const bandOf = (x) => (rankType ? x.typeBand?.[rankType] : x.band);
    const all = stats.suburbs.filter((x) => (scope ? inScope(areaCentre(x)) : x.state === rankState && inScope(areaCentre(x))) && x.pop >= 1000 && rateOf(x) != null);
    // Big shopping and business centres are ranked apart: their per-resident rates also count visitors' incidents.
    const hubsIn = all.filter((x) => isHub(x.id)), showHub = rankHub && hubsIn.length;
    const pool = all.filter((x) => !!isHub(x.id) === !!showHub).sort((a, b) => rateOf(b) - rateOf(a));
    // Finder: keep only suburbs that pass every filter, safest first (lib/finder.js).
    let fr = null;
    if (fqOn()) { if (!finder) loadFinder(); else fr = runFinder(pool.map((x) => ({ ...finder.get(x.id), x })).filter((r) => r.id), fq); }
    const found = fr ? fr.found.map((r) => r.x) : fqOn() ? [] : null;
    // The map shades the whole state, not only what is on screen.
    const stAll = fr ? stats.suburbs.filter((x) => x.state === rankState && x.pop >= 1000 && rateOf(x) != null && !!isHub(x.id) === !!showHub) : [];
    const match = fr ? runFinder(stAll.map((x) => ({ ...finder.get(x.id), x })).filter((r) => r.id), fq).found.map((r) => r.x.name) : null;
    if (JSON.stringify(match) !== JSON.stringify(fqMatch)) { fqMatch = match; requestAnimationFrame(() => applyLayers()); }
    const rows = found ? found.slice(0, 30) : rankDir === 'high' ? pool.slice(0, 15) : pool.slice(-15).reverse();
    const mx = (pool.length && rateOf(pool[0])) || 1;
    list = !pool.length ? `<div class="empty scoped"><p>${t().vNone}</p>${view && follow ? `<button class="btn" data-vfollow="0">${t().vAll}</button>` : ''}</div>` : `<div class="rank-head"><h4 class="day">${scope ? t().rankScope.replace('{p}', esc(scopeLabel())).replace('{r}', scope.r) : t().ranking}</h4>
      ${found ? '' : `<div class="seg"><button class="${rankDir === 'high' ? 'on' : ''}" data-dir="high">${t().highest}</button><button class="${rankDir === 'low' ? 'on' : ''}" data-dir="low">${t().lowest}</button></div>`}</div>
      ${finderBox(fr, pool.length)}
      ${hubsIn.length ? `<p class="hub-switch">${showHub ? `<b>${t().hubHead}</b> · <button type="button" class="linkish" data-hub="0">${t().hubBack}</button>` : `<button type="button" class="linkish" data-hub="1">${t().hubSeparate.replace('{n}', hubsIn.length)} →</button>`}</p>${showHub ? `<p class="note">${t().hubWhy} <a href="${HUB_SOURCE.url}" target="_blank" rel="noopener">${t().hubSrc} ↗</a> · <a href="${HUB_SOURCE_REGIONAL.url}" target="_blank" rel="noopener">${t().hubSrc2} ↗</a></p>` : ''}` : ''}
      ${fr && !fr.found.length ? finderEmpty(fr) : ''}<div class="rank">${rows.map((x, i) => `<button class="rk" data-n="${esc(x.name)}" data-st="${x.state}"><span class="ri">${i + 1}</span><span class="rk-th" aria-hidden="true"></span>
        <span class="rn">${esc(x.name)}<small>${isHub(x.id) ? `${t().hubTag} · ` : ''}${t().residents.replace('{n}', num(x.pop))}</small></span>
        <span class="rb"><i style="width:${Math.max(3, (rateOf(x) / mx) * 100)}%;background:var(${BAND_VARS[(bandOf(x) || 3) - 1]})"></i></span>
        <b>${rateOf(x)}<small>${t().perKShort}</small></b></button>`).join('')}</div>
      <p class="note">${t().rankNote}</p><p class="context">${t().rankContext}</p>`;
  }
  $('stats').innerHTML = fbar + gapNote('safety') + summary + list; void quickHtml; void vicPills; void vicSummary; rankThumbs();
  applyInc();
}
// Petrol stations on the home map: loaded when first asked for, for the fuel last picked anywhere on the site.
let fuelSt = null, fuelLoading = null, fuelType = 'U91', fuelDrawn = '', fuelPop = null, fuelBrand = '', fuelTop = null, fuelHist = null;
try { fuelType = JSON.parse(localStorage.getItem('fu-type')) || 'U91'; } catch { /* private mode */ }
const fuelOn = () => mode() === 'fuel' && !page;
function loadFuel() { fuelLoading ??= Promise.all([getData('/fuel-vic.json', ['stations']), getData('/fuel-history-vic.json')]).then(([d, h]) => { fuelSt = d?.stations || []; fuelHist = h?.days; if (!typesIn(fuelSt).includes(fuelType)) fuelType = 'U91'; if (!areaName) renderStats(); applyLayers(); }); }
function fuelLayer() {
  const on = fuelOn(); if (on && !fuelSt) loadFuel();
  if (on && fuelSt && !map.getSource('fu')) addFuelLayers(map, (id) => pickFuel(id), (id) => hoverRow(id ? document.querySelector(`.rk-fu[data-fus="${id}"]`) : null, id));
  if (!map.getSource('fu')) return;
  for (const id of FUEL_LAYERS) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  if (!on) { fuelPop?.remove(); return; }
  // Colours always compare with every station in Victoria, also when one brand is shown.
  const key = `${fuelType}|${fuelBrand}`;
  if (fuelDrawn !== key) { fuelDrawn = key; map.getSource('fu').setData(fuelGeo(rankFuel(fuelSt, { type: fuelType, brand: fuelBrand }), thirds(rankFuel(fuelSt, { type: fuelType })), unpriced(fuelSt, { brand: fuelBrand }))); }
  if (fuelTop) showTop(map, ...fuelTop);
}
const fuelLast = (r) => (r.l?.p[fuelType] != null ? t().fu.last.replace('{p}', r.l.p[fuelType].toFixed(1)).replace('{d}', new Date(r.l.u[fuelType]).toLocaleDateString(lang === 'zh-Hans' ? 'zh-CN' : 'en-AU', { timeZone: 'Australia/Melbourne', day: 'numeric', month: 'short' })) : '');
function pickFuel(id, moving = false) {
  const r = fuelSt.find((x) => x.id === id), F = t().fu; if (!r) return;
  map.setFilter('fu-sel', ['==', ['get', 'id'], id]); fuelPop?.remove();
  fuelPop = new maplibregl.Popup({ offset: 12, ...(!moving && map.project([r.at[1], r.at[0]]).y < 330 ? { anchor: 'top' } : {}), className: 'pl-pop', maxWidth: '270px' }).setLngLat([r.at[1], r.at[0]])
    .setHTML(`<b>${esc(fuelName(r, lang === 'zh-Hans'))}</b><p class="fu-ps">${typesIn([r]).map((k) => `<span${k === fuelType ? ' class="on"' : ''}>${esc(F.types[k])} <b>${r.p[k].toFixed(1)}</b></span>`).join('') || esc(fuelLast(r) || F.noPr)}</p><small>${esc(fuelWhere(r))}</small><br><a href="https://www.google.com/maps/dir/?api=1&destination=${r.at[0]},${r.at[1]}" target="_blank" rel="noopener">${esc(F.go)} ↗</a>`).addTo(map);
  fuelPop.on('close', () => map.getLayer('fu-sel') && map.setFilter('fu-sel', ['==', ['get', 'id'], '']));
}
function fuelPanel() {
  const F = t().fu, W = t().mc, base = lang === 'zh-Hans' ? '/zh' : '';
  if (!fuelSt) { loadFuel(); return '<p class="note">…</p>'; }
  if (!fuelSt.length) return `<div class="empty"><p>${esc(F.fail)}</p></div>`;
  const all = rankFuel(fuelSt, { type: fuelType }), band = thirds(all), inV = all.filter((r) => r.at && (!fuelBrand || r.b === fuelBrand) && inScope(r.at)), s = fuelSum(inV);
  // Brands with one or two stations are only in the full page's list, to keep this one short.
  const nB = {}; for (const r of [...all, ...unpriced(fuelSt)]) if (r.b) nB[r.b] = (nB[r.b] || 0) + 1;
  const bs = Object.keys(nB).filter((b) => nB[b] > 2 || b === fuelBrand).sort((a, b) => a.localeCompare(b)); if (fuelBrand && !nB[fuelBrand]) bs.unshift(fuelBrand);
  const none = unpriced(fuelSt, { brand: fuelBrand }).filter((r) => r.at && inScope(r.at));
  const rows = (rankDir === 'high' ? inV : [...inV].reverse()).slice(0, 20), top = podium(inV);
  const ch = fuelChange(fuelHist, fuelType), chT = ['week', 'month'].filter((k) => ch[k] != null).map((k) => `${F.chg[k]} <b class="${ch[k] > 0 ? 'up' : ch[k] < 0 ? 'dn' : ''}">${esc(ch[k] ? F.chg[ch[k] > 0 ? 'up' : 'down'].replace('{n}', Math.abs(ch[k]).toFixed(1)) : F.chg.same)}</b>`);
  const chg = chT.length ? `<p class="fu-chl">${esc(F.chg.all)}${lang === 'zh-Hans' ? '：' : ': '}${chT.join(' · ')}</p>` : '';
  fuelTop = [inV, top, band]; if (map?.getSource('fu-top')) showTop(map, ...fuelTop);
  return `<div class="chips scroll fu-h" role="radiogroup" aria-label="${esc(F.typeLab)}">${typesIn(fuelSt).map((k) => `<button type="button" class="chip${k === fuelType ? ' on' : ''}" role="radio" aria-checked="${k === fuelType}" data-fut="${k}">${esc(F.types[k])}</button>`).join('')}</div>`
    + `<label class="fu-br${fuelBrand ? ' on' : ''}"><span>${esc(F.brandLab)}</span><select id="fuBrand"><option value="">${esc(F.allBrands)}</option>${bs.map((b) => `<option value="${esc(b)}"${b === fuelBrand ? ' selected' : ''}>${esc(b)} (${nB[b] || 0})</option>`).join('')}</select></label>`
    + (s ? `<div class="ssum mc-sum"><p class="mc-what">${esc(F.intro)}</p><div class="mc-figs">${[['low', s.low], ['mid', s.mid], ['high', s.high]].map(([k, v]) => `<div><small>${esc(F[k])}</small><b>${v.toFixed(1)}</b></div>`).join('')}</div>${chg}</div>` : '')
    + (none.length && !rows.length ? '' : `<div class="rank-head"><h4 class="day">${esc(F.inView)}${s ? ` · ${num(s.n)}` : ''}</h4><div class="seg"><button class="${rankDir === 'high' ? 'on' : ''}" data-dir="high">${esc(W.lowFirst.house)}</button><button class="${rankDir === 'low' ? 'on' : ''}" data-dir="low">${esc(W.highFirst)}</button></div></div>`)
    + (rows.length ? `<div class="rank">${rows.map((r, i) => `<button type="button" class="rk rk-fu" data-fus="${esc(r.id)}"><span class="ri${top.has(r.id) ? ` md${top.get(r.id)}` : ''}">${rankDir === 'high' ? i + 1 : inV.length - i}</span><span class="rn">${esc(fuelName(r, lang === 'zh-Hans'))}<small>${esc(fuelWhere(r))}</small></span><b style="--c:${FUEL_COL[band(r.price)]}">${r.price.toFixed(1)}</b></button>`).join('')}</div>` : none.length ? '' : `<div class="empty scoped"><p>${esc(F.noView)}</p>${view && follow ? `<button class="btn" data-vfollow="0">${t().vAll}</button>` : ''}</div>`)
    + (none.length ? `<details class="fu-none"${fuelBrand || !rows.length ? ' open' : ''}><summary>${esc(F.noPrH.replace('{n}', none.length))}</summary><p class="note">${esc(F.noPr)}</p><div class="rank">${none.map((r) => `<button type="button" class="rk rk-fu" data-fus="${esc(r.id)}"><span class="ri"></span><span class="rn">${esc(fuelName(r, lang === 'zh-Hans'))}<small>${esc(fuelWhere(r))}</small>${fuelLast(r) ? `<small>${esc(fuelLast(r))}</small>` : ''}</span><b style="--c:${FUEL_COL[0]}">–</b></button>`).join('')}</div></details>` : '')
    + `<p class="note"><a href="${base}/fuel/">${esc(F.allNear)} →</a></p><p class="note">${esc(F.notice)}</p>`;
}
// Colour by one figure: what it means, the middle and range across Victoria, then suburbs ranked by it
// (cheapest, quickest or nearest first; highest first for income, green space and age), following the map view.
function metricPanel(key) {
  const W = t().mc, zh = lang === 'zh-Hans';
  const vic = stats.suburbs.filter((x) => x.state === 'VIC' && x.m);
  const { band } = bandsFor(vic, key);
  const vals = vic.map((x) => metricOf(x, key)).filter((v) => v != null).sort((a, b) => a - b);
  const mid = vals[Math.floor(vals.length / 2)];
  const inView = vic.filter((x) => inScope(areaCentre(x)));
  const ranked = rankBy(inView, key), rev = rankDir === 'high' ? ranked : [...ranked].reverse();
  const asc = LOW_IS_GOOD.has(key);
  const rows = (rankDir === 'high' ? ranked : rev).slice(0, 20);
  const mx = Math.max(...rows.map((x) => metricOf(x, key)), 1);
  const sum = `<div class="ssum mc-sum"><p class="mc-what">${esc(W.what[key])}</p>
    <div class="mc-figs"><div><small>${esc(W.mid)}</small><b>${esc(fmtMetric(key, mid, zh))}</b></div><div><small>${esc(W.range)}</small><b>${esc(fmtMetric(key, vals[0], zh))} – ${esc(fmtMetric(key, vals[vals.length - 1], zh))}</b></div><div><small>${esc(W.have)}</small><b>${num(vals.length)}</b></div></div></div>`;
  const head = `<div class="rank-head"><h4 class="day">${esc(scope ? t().rankScope.replace('{p}', scopeLabel()).replace('{r}', scope.r) : W.listH.replace('{m}', W.k[key]))}</h4>
    <div class="seg"><button class="${rankDir === 'high' ? 'on' : ''}" data-dir="high">${esc(asc ? W.lowFirst[key] || W.low : W.highFirst)}</button><button class="${rankDir === 'low' ? 'on' : ''}" data-dir="low">${esc(asc ? W.highFirst : W.low)}</button></div></div>`;
  const list = !rows.length ? `<div class="empty scoped"><p>${esc(W.none)}</p>${view && follow ? `<button class="btn" data-vfollow="0">${t().vAll}</button>` : ''}</div>`
    : `<div class="rank">${rows.map((x, i) => { const v = metricOf(x, key); return `<button class="rk" data-n="${esc(x.name)}" data-st="${x.state}"><span class="ri">${i + 1}</span><span class="rk-th" aria-hidden="true"></span>
      <span class="rn">${esc(x.name)}<small>${esc(mcSub(x, key))}</small></span>
      <span class="rb"><i style="width:${Math.max(3, (v / mx) * 100)}%;background:var(--m4)"></i></span>
      <b>${esc(fmtMetric(key, v, zh))}</b></button>`; }).join('')}</div>`;
  return sum + head + list + `<p class="note">${esc(W.note[key] || '')} ${esc(W.noteAll)}</p>`;
}
// The other figures people weigh next to the one picked: price, rent, crime, trip to the city.
function mcSub(x, key) {
  const zh = lang === 'zh-Hans', W = t().mc, out = [];
  for (const k of ['house', 'rent', 'cbd']) if (k !== key && metricOf(x, k) != null && out.length < 2) out.push(`${W.short[k]} ${fmtMetric(k, metricOf(x, k), zh)}`);
  if (x.rate != null && out.length < 3) out.push(`${W.short.crime} ${x.rate}${t().perKShort}`);
  return out.join(' · ');
}
// The finder's controls: one line until opened. Active filters show as chips that remove themselves.
const fdLabel = (k) => { const W = t().fd; return k === 'safer' ? (fq.safer === 75 ? W.quarter : W.half) : k === 'rent' ? `${W.bed[fq.bed]} ≤ $${fq.rent}` : k === 'noFire' ? W.noFire : k === 'noFlood' ? W.noFlood : k === 'school' ? W.schoolIn.replace('{n}', fq.school) : W.edIn.replace('{n}', fq.ed); };
function finderBox(fr, total) {
  const W = t().fd, on = activeKeys(fq);
  const b = (k, v, l) => `<button type="button" class="chip${fq[k] === v ? ' on' : ''}" data-fq="${k}" data-v="${v}" aria-pressed="${fq[k] === v}">${esc(l)}</button>`;
  const tg = (k, l) => `<button type="button" class="chip${fq[k] ? ' on' : ''}" data-fq="${k}" aria-pressed="${!!fq[k]}">${esc(l)}</button>`;
  const head = !on.length ? '' : !fr ? ' · <b>…</b>' : ` · <b>${esc(W.count.replace('{n}', num(fr.found.length)))}</b>`;
  return `<details class="finder"${fqOpen ? ' open' : ''}><summary>${esc(W.title)}${head}</summary>
    ${on.length ? `<div class="fq-on">${on.map((k) => `<button type="button" class="fq-x" data-fqx="${k}" aria-label="${esc(W.remove)} ${esc(fdLabel(k))}">${esc(fdLabel(k))} ×</button>`).join('')}<button type="button" class="linkish" data-fq="clear">${esc(W.clear)}</button></div>` : ''}
    <div class="fq-row"><span class="fq-lab">${esc(W.safer)}</span>${b('safer', 0, W.any)}${b('safer', 50, W.half)}${b('safer', 75, W.quarter)}</div>
    <div class="fq-row"><span class="fq-lab">${esc(W.rent)}</span>${BEDS.map((k) => b('bed', k, W.bed[k])).join('')}</div>
    <div class="fq-row fq-gap">${b('rent', 0, W.any)}${STEPS.rent.map((v) => b('rent', v, `≤ $${v}`)).join('')}</div>
    <div class="fq-row"><span class="fq-lab">${esc(W.skip)}</span>${tg('noFire', W.fire)}${tg('noFlood', W.flood)}</div>
    <div class="fq-row"><span class="fq-lab">${esc(W.school)}</span>${b('school', 0, W.any)}${STEPS.school.map((v) => b('school', v, W.km.replace('{n}', v))).join('')}</div>
    <div class="fq-row"><span class="fq-lab">${esc(W.ed)}</span>${b('ed', 0, W.any)}${STEPS.ed.map((v) => b('ed', v, W.km.replace('{n}', v))).join('')}</div>
    ${fr?.missing ? `<p class="note fq-miss">${esc(W.missing.replace('{n}', num(fr.missing)))}</p>` : ''}
    <details class="fq-how"><summary>${esc(W.howH)}</summary><p>${esc(W.how)}</p></details></details>`;
}
// Nothing matches: say which one filter, if dropped, lets the most suburbs back in.
function finderEmpty(fr) {
  const W = t().fd;
  return `<div class="empty fq-empty"><p>${esc(W.none)}</p>${fr.loosen ? `<button type="button" class="btn" data-fqx="${fr.loosen.key}">${esc(W.loosen.replace('{f}', fdLabel(fr.loosen.key)).replace('{n}', num(fr.loosen.n)))}</button>` : ''}</div>`;
}
// All of Australia: one row per state. States count offences differently, so suburbs are only ranked inside a state.
function renderStatsAll(states) {
  const rows = states.map((st) => { const m = stats.states[st]; const pct = m.prevTotal ? Math.round(((m.total - m.prevTotal) / m.prevTotal) * 100) : null;
    const pop = stats.suburbs.filter((x) => x.state === st).reduce((a, x) => a + (x.pop || 0), 0);
    return { st, m, pct, rate: pop ? Math.round((m.total / pop) * 1000) : null }; });
  const mx = Math.max(...rows.map((r) => r.m.total));
  $('stats').innerHTML = `<div class="fbar"><div class="chips"><span class="chips-lab">${t().rankIn}</span><button class="chip on" data-st="">${t().allStates}</button>${states.map((st) => `<button class="chip" data-st="${st}">${stName(st)}</button>`).join('')}</div></div>
    ${safeSeg()}${gapNote('safety')}
    ${safeView === 'inc' ? incBlock() : lacks('safety') ? '' : `<h4 class="day">${t().allTitle}</h4>
    <div class="rank st-all">${rows.map((r) => `<button class="rk" data-st="${r.st}">
      <span class="rn">${stName(r.st)}<small>${esc(per(r.m.period))}${r.rate ? ` · ${t().allRate.replace('{n}', r.rate)}` : ''}</small></span>
      <span class="rb"><i style="width:${(r.m.total / mx) * 100}%;background:var(--brand)"></i></span>
      <b>${num(r.m.total)}${r.pct != null ? `<small class="${r.pct >= 5 ? 'up' : r.pct <= -5 ? 'down' : ''}">${r.pct > 0 ? '+' : ''}${r.pct}%</small>` : ''}</b></button>`).join('')}</div>
    <p class="note">${t().allNote}</p>`}`;
  applyInc();
}
$('stats').addEventListener('change', (e) => { if (e.target.id !== 'fuBrand') return; fuelBrand = e.target.value; fuelPop?.remove(); renderStats(); applyLayers(); $('fuBrand')?.focus(); });
$('stats').addEventListener('toggle', (e) => { if (e.target.classList?.contains('finder')) fqOpen = e.target.open; }, true);
$('stats').addEventListener('click', (e) => {
  const d = e.target.closest('[data-dir]'); if (d) { rankDir = d.dataset.dir; renderStats(); }
  const hb = e.target.closest('[data-hub]'); if (hb) { rankHub = hb.dataset.hub === '1'; renderStats(); }
  const x = e.target.closest('[data-fqx]'); if (x) { const k = x.dataset.fqx; fq[k] = FINDER_DEFAULT[k]; renderStats(); syncUrl(); return; }
  const f = e.target.closest('[data-fq]'); if (f) { const k = f.dataset.fq;
    if (k === 'clear') fq = { ...FINDER_DEFAULT, bed: fq.bed };
    else if (k === 'noFire' || k === 'noFlood') fq[k] = !fq[k];
    else if (k === 'bed') fq.bed = f.dataset.v;
    else fq[k] = Number(f.dataset.v);
    fqOpen = true; renderStats(); syncUrl(); }
  const v = e.target.closest('[data-sv]'); if (v) { safeView = v.dataset.sv; selected = null; renderDetail(); renderStats(); }
});

// ---------- map ----------
let areasGeo = null, areasLoading = null;
// Load suburb boundaries once; afterwards redraw whatever was waiting for them.
// The coloured suburbs on the map: the map's worker downloads and reads the file itself, so the page
// doesn't freeze parsing 3 MB. The page only parses it (ensureAreas) when one suburb is opened.
let areasMapped = false;
function areasOnMap() {
  if (areasMapped || !map?.getSource('areas')) return;
  areasMapped = true;
  map.getSource('areas').setData(areasGeo || '/areas.geojson');
}
function ensureAreas() {
  areasLoading ??= getData('/areas.geojson', ['features']).then((d) => {
    areasGeo = d || { type: 'FeatureCollection', features: [] };
    centreCache.clear();
    if (!areasMapped) { areasMapped = true; map?.getSource('areas')?.setData(areasGeo); }
    if (areaName) { renderArea(); highlightArea(); }
    const it = selected && listOf(selected.kind)[selected.i];
    if (it && (!it.at || it.approx)) approxFocus(it, false);
    // Suburb centres come from these shapes: the state picked from the map and the in-view ranking need them.
    if (tab === 'safety' && !areaName) { stateFromView(); render(); }
    return areasGeo;
  });
  return areasLoading;
}
const centreCache = new Map();
function areaCentre(s) {
  if (s.c) return s.c; // worked out when the site is built (scripts/build.mjs)
  const ck = s.name + '|' + s.state;
  if (centreCache.has(ck)) return centreCache.get(ck);
  const c = areaCentreRaw(s); if (areasGeo) centreCache.set(ck, c); return c;
}
function areaCentreRaw(s) {
  const f = areasGeo?.features.find((x) => x.properties.n === s.name && x.properties.st === s.state);
  if (!f) return null;
  const pts = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates.flat(1)[0] ? f.geometry.coordinates.map((p) => p[0]).flat() : [];
  if (!pts.length) return null;
  const lon = pts.reduce((a, p) => a + p[0], 0) / pts.length, lat = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return [lat, lon];
}
function bbox(f) {
  const pts = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates.map((p) => p[0]).flat();
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
}

// Official hazard planning maps, drawn as raster tiles. NSW: ePlanning hazard service; VIC: Vicmap open data.
const NSW_HZ = 'https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/ePlanning/Planning_Portal_Hazard/MapServer/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image&layers=show:';
const VIC_WMS = 'https://opendata.maps.vic.gov.au/geoserver/wms?service=WMS&version=1.1.1&request=GetMap&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png&transparent=true&layers=open-data-platform:';
// WA: Bushfire Prone Areas OBRM-026 (DFES via SLIP, CC BY 4.0).
const WA_BPA = 'https://public-services.slip.wa.gov.au/public/rest/services/SLIP_Public_Services/Bush_Fire_Prone_Areas/MapServer';
const HAZARDS = {
  'hz-fire-nsw': [NSW_HZ + '229'], 'hz-fire-vic': [VIC_WMS + 'bushfire_prone_area'],
  'hz-fire-wa': [`${WA_BPA}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&f=image&layers=show:23`],
  'hz-flood-nsw': [NSW_HZ + '230'], 'hz-flood-vic': [VIC_WMS + 'vic_flood_history_public'],
};
let hz = { fire: false, flood: false, crash: false, school: false };
const HZ_MINZOOM = { 'hz-fire-nsw': 11, 'hz-flood-nsw': 13 };
const HZ_STATES = { fire: ['NSW', 'VIC', 'WA'], flood: ['NSW', 'VIC'], school: ['NSW', 'VIC', 'QLD'] };
function applyHazards() {
  if (!map?.getLayer('hz-fire-nsw')) return;
  for (const id of Object.keys(HAZARDS)) map.setLayoutProperty(id, 'visibility', mode() === 'safety' && hz[id.split('-')[1]] ? 'visible' : 'none');
  // Hazard colours and crime colours would mix; show one at a time.
  const vis = (on) => (mode() === 'safety' && on ? 'visible' : 'none');
    for (const id of ['crash-heat', 'crash-pt']) map.setLayoutProperty(id, 'visibility', tab === 'roads' && lay.crash ? 'visible' : 'none');
  // School pins belong to the Schools tab (applySchoolLayer); here only the old safety overlay is handled.
  for (const id of ['school-pt', 'school-lb']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', tab === 'schools' || (mode() === 'safety' && hz.school) ? 'visible' : 'none');
  const overlay = mode() === 'safety' && (hz.fire || hz.flood);
  map.setLayoutProperty('areas-fill', 'visibility', vis(!overlay));
  $('legend').hidden = tab !== 'safety';
  if (overlay) $('legend').innerHTML = hz.fire
    ? `<h5>${t().hzFire}</h5><div class="hzl"><span style="background:#e8453c"></span>${t().hzFireCat[0]}</div><div class="hzl"><span style="background:#f2994a"></span>${t().hzFireCat[1]}</div><div class="hzl"><span style="background:#f5d547"></span>${t().hzFireCat[2]}</div>`
    : `<h5>${t().hzFlood}</h5><div class="hzl"><span style="background:#4dabf7"></span>${t().hzFloodNote}</div>`;
  else renderLegend();
}
// Is the point in bushfire prone land? NSW, VIC and WA publish a queryable map.
const hzCache = {};
async function fireAt(st, [lat, lon]) {
  const k = `${st}:${lat},${lon}`;
  if (k in hzCache) return hzCache[k];
  let r = null;
  try {
    if (st === 'NSW') {
      const d = await (await fetch(`https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/ePlanning/Planning_Portal_Hazard/MapServer/229/query?geometry=${lon},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=d_Category&returnGeometry=false&f=json`)).json();
      r = !!d.features?.length;
    } else if (st === 'WA') {
      const d = await (await fetch(`${WA_BPA}/23/query?geometry=${lon},${lat}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=type&returnGeometry=false&f=json`)).json();
      r = Array.isArray(d.features) ? d.features.length > 0 : null;
    } else if (st === 'VIC') {
      const b = [lon - 0.0005, lat - 0.0005, lon + 0.0005, lat + 0.0005].join(',');
      const d = await (await fetch(`https://opendata.maps.vic.gov.au/geoserver/wms?service=WMS&version=1.1.1&request=GetFeatureInfo&layers=open-data-platform:bushfire_prone_area&query_layers=open-data-platform:bushfire_prone_area&srs=EPSG:4326&bbox=${b}&width=11&height=11&x=5&y=5&info_format=application/json`)).json();
      r = !!d.features?.length;
    }
  } catch { r = null; }
  return (hzCache[k] = r);
}
// Positron is all grey, which made the page feel flat. Give water, parks and land real colour, kept light
// so the crime colours and pins still stand out (as on Japanese and US property maps).
function tintMap(m = map) {
  const paint = (id, prop, v) => { try { m.setPaintProperty(id, prop, v); } catch {} };
  for (const l of m.getStyle().layers) {
    const id = l.id;
    if (l.type === 'background') paint(id, 'background-color', '#f7f5ef');
    else if (/^water/.test(id) && l.type === 'fill') paint(id, 'fill-color', '#bcd9f2');
    else if (/waterway/.test(id) && l.type === 'line') paint(id, 'line-color', '#a9cdee');
    else if (/park|wood|grass|landcover/.test(id) && l.type === 'fill') paint(id, 'fill-color', '#dcebd2');
    else if (/landuse_residential|residential/.test(id) && l.type === 'fill') paint(id, 'fill-color', '#f1eee6');
    else if (/building/.test(id) && l.type === 'fill') paint(id, 'fill-color', '#e8e4da');
    else if (/highway_major|highway_motorway|trunk|primary/.test(id) && l.type === 'line' && !/casing|subtle/.test(id)) paint(id, 'line-color', '#ffffff');
  }
}
function setMapLang() {
  // English names in both languages: OSM's Chinese names are mostly Traditional and patchy, and suburb pages, search and
  // street signs all use the English name.
  const field = ['coalesce', ['get', 'name_en'], ['get', 'name']];
  // Only the base map's place and road labels; our own label layers (air readings, cameras, schools) keep their text.
  // Road shields (A28, M4 ...) show the route number on a sign: they keep their own `ref` text, or the
  // sign fills with a street name and turns into a white box over the road.
  for (const l of map.getStyle().layers) {
    if (l.type !== 'symbol' || l.source !== 'openmaptiles' || !l.layout?.['text-field']) continue;
    if (/shield/.test(l.id) || JSON.stringify(l.layout['text-field']).includes('ref')) continue;
    map.setLayoutProperty(l.id, 'text-field', field);
  }
}

function initMap() {
  if (map || !window.maplibregl) return;
  map = new maplibregl.Map({
    container: 'map', style: 'https://tiles.openfreemap.org/styles/positron',
    ...(mapView0 ? { center: [mapView0[1], mapView0[0]], zoom: mapView0[2] } : { bounds: [[140.9, -39.2], [150, -34]], fitBoundsOptions: { padding: 20 } }), attributionControl: { compact: true },
  });
  window.__map = map; // handy for debugging in the console
  map.once('load', () => dispatchEvent(new Event('mapready')));
  const pad = () => {
    const topH = document.querySelector('.top').getBoundingClientRect().bottom;
    document.documentElement.style.setProperty('--mtop', `${Math.round(topH + 8)}px`);
    const side = sideways() ? Math.round(document.querySelector('.panel').getBoundingClientRect().right + 8) : 0;
    // Wide screens: room for the panel on whichever side it sits.
    const pr = document.querySelector('.panel').getBoundingClientRect(), onRight = pr.left > innerWidth / 2;
    map.setPadding(innerWidth > 900 ? { left: onRight ? 0 : Math.round(pr.right + 8), top: topH, right: onRight ? Math.round(innerWidth - pr.left + 8) : 0, bottom: 0 } : side ? { left: side, top: topH, right: 0, bottom: 0 } : { left: 0, top: topH, right: 0, bottom: Math.round(innerHeight * 0.52) });
  };
  pad(); addEventListener('resize', pad);
  // The first view fits Victoria inside the part of the map not under the panel or the phone sheet.
  if (!mapView0) map.fitBounds([[140.9, -39.2], [150, -34]], { padding: 20, duration: 0 });
  // The compact credit opens itself on load; close it so it does not cover the map on phones.
  map.once('load', () => document.querySelector('#map .maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.on('zoomend', layoutPins);
  map.on('moveend', syncUrl);
  let vt = 0;
  map.on('moveend', (e) => {
    // The camera move made by picking a state doesn't switch the list to "what's on the map"; the reader's own moves do.
    if (!e.originalEvent && Date.now() - pickMove < 4000) return;
    clearTimeout(vt); vt = setTimeout(onView, 250);
  });
  map.once('idle', onView); // a shared link opens zoomed in: the list must follow that first view too
  map.on('render', drawLink); map.on('moveend', () => requestAnimationFrame(drawLink)); map.on('idle', drawLink); // markers reposition during render; drawing on 'move' lagged behind them
  map.on('load', async () => {
    setMapLang();
    map.once('idle', setMapLang); // late-loading label layers on slow phones
    tintMap();
    // Outline of the state being filtered; the other states get a light veil.
    map.addSource('states', { type: 'geojson', data: '/states.geojson' });
    map.addLayer({ id: 'state-veil', type: 'fill', source: 'states', filter: ['==', ['get', 'st'], ''], paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.55 } });
    map.addLayer({ id: 'state-glow', type: 'line', source: 'states', filter: ['==', ['get', 'st'], ''], paint: { 'line-color': '#2f4bd6', 'line-width': 8, 'line-opacity': 0.12, 'line-blur': 4 } });
    map.addLayer({ id: 'state-line', type: 'line', source: 'states', filter: ['==', ['get', 'st'], ''], paint: { 'line-color': '#2f4bd6', 'line-width': 2, 'line-opacity': 0.85 } });
    map.addSource('inc', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'inc-pt', type: 'circle', source: 'inc', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 4, 12, 8], 'circle-color': ['match', ['get', 'c'], 'violence', '#e03131', 'property', '#f08c00', 'drugs', '#0c8599', 'fire', '#e8590c', '#7048e8'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    map.on('click', 'inc-pt', (e) => select('inc', e.features[0].properties.i, 'map'));
    map.on('mouseenter', 'inc-pt', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'inc-pt', () => { map.getCanvas().style.cursor = ''; });
    map.addSource('cities', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'cities-fill', type: 'fill', source: 'cities', paint: { 'fill-color': '#4a5a7a', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.16, 11, 0.08] } });
    map.addLayer({ id: 'cities-line', type: 'line', source: 'cities', paint: { 'line-color': '#4a5a7a', 'line-width': 1.5, 'line-dasharray': [2, 2] } });
    map.on('click', 'cities-fill', (e) => {
      const c = approxCircles[e.features[0]?.id]; if (c) select(c.kind, c.i, 'map');
    });
    map.on('mouseenter', 'cities-fill', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'cities-fill', () => { map.getCanvas().style.cursor = ''; });
    drawMarkers(); // the first draw may have run before this source existed
    map.addSource('approx', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'approx-fill', type: 'fill', source: 'approx', paint: { 'fill-color': '#f08c00', 'fill-opacity': 0.12 } });
    map.addLayer({ id: 'approx-line', type: 'line', source: 'approx', paint: { 'line-color': '#e8590c', 'line-width': 2, 'line-dasharray': [2, 2] } });
    map.addSource('scope', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'scope-fill', type: 'fill', source: 'scope', paint: { 'fill-color': '#2f4bd6', 'fill-opacity': 0.05 } });
    map.addLayer({ id: 'scope-line', type: 'line', source: 'scope', paint: { 'line-color': '#2f4bd6', 'line-width': 1.6, 'line-dasharray': [3, 2], 'line-opacity': 0.7 } });
    drawScope();
    map.addSource('air', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'air-pt', type: 'circle', source: 'air', layout: { visibility: 'none' }, paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 5, 8, 11, 12, 14],
      'circle-color': ['match', ['get', 'c'], 1, AIR_C[1], 2, AIR_C[2], 3, AIR_C[3], 4, AIR_C[4], 5, AIR_C[5], '#868e96'],
      'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'air-lb', type: 'symbol', source: 'air', minzoom: 6.5, layout: { visibility: 'none', 'text-field': ['to-string', ['get', 'v']], 'text-size': 11, 'text-font': ['Noto Sans Bold'], 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
    map.addSource('beach', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'beach-pt', type: 'circle', source: 'beach', layout: { visibility: 'none' }, paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 3.5, 10, 7, 14, 10],
      'circle-color': ['match', ['get', 'f'], 'Likely', BEACH_C.Likely, 'Possible', BEACH_C.Possible, 'Unlikely', BEACH_C.Unlikely, '#868e96'],
      'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    const btip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
    map.on('mousemove', 'beach-pt', (e) => {
      const p = e.features[0].properties; map.getCanvas().style.cursor = 'pointer';
      btip.setLngLat(e.lngLat).setHTML(`<div class="tip"><b>${esc(p.n)}</b><br>${p.f ? t().fc[p.f] : t().fc.none} · ${t().beachGrade}: ${t().grade[p.g] || '–'}</div>`).addTo(map);
    });
    map.on('mouseleave', 'beach-pt', () => { map.getCanvas().style.cursor = ''; btip.remove(); });
    map.addSource('cams', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'cam-pt', type: 'circle', source: 'cams', layout: { visibility: 'none' }, paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3.5, 12, 8], 'circle-color': ['match', ['get', 'ty'], 'redlight', '#5f3dc4', '#1971c2'],
      'circle-stroke-color': ['case', ['==', ['get', 'sz'], 1], '#f59f00', '#fff'], 'circle-stroke-width': ['case', ['==', ['get', 'sz'], 1], 2.5, 1.5] } });
    map.addLayer({ id: 'cam-lb', type: 'symbol', source: 'cams', minzoom: 13, layout: { visibility: 'none', 'text-field': ['get', 'n'], 'text-size': 10.5, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'], 'text-max-width': 12 }, paint: { 'text-color': '#343a40', 'text-halo-color': '#fff', 'text-halo-width': 1.4 } });
    for (const id of ['air-pt', 'cam-pt']) { map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; }); }
    map.addSource('hot', { type: 'geojson', data: hotGeo() });
    map.addLayer({ id: 'hot-glow', type: 'circle', source: 'hot', layout: { visibility: 'none' }, paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, ['interpolate', ['linear'], ['get', 'pw'], 0, 4, 300, 10], 10, ['interpolate', ['linear'], ['get', 'pw'], 0, 14, 300, 30]],
      'circle-color': ['interpolate', ['linear'], ['get', 'age'], 0, '#ff3b1f', 6, '#ff7a1a', 24, '#ffb23f'], 'circle-blur': 1,
      'circle-opacity': ['interpolate', ['linear'], ['get', 'age'], 0, 0.55, 24, 0.18] } });
    map.addLayer({ id: 'hot-pt', type: 'circle', source: 'hot', layout: { visibility: 'none' }, paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 1.6, 10, 4],
      'circle-color': ['interpolate', ['linear'], ['get', 'age'], 0, '#d6230f', 6, '#f0590e', 24, '#f59f00'],
      'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 6, 0, 10, 1] } });
    map.on('click', 'hot-pt', (e) => {
      const p = e.features[0].properties;
      new maplibregl.Popup({ closeButton: false, className: 'hot-pop' }).setLngLat(e.lngLat)
        .setHTML(`<b>${t().hot} · ${t().hotLevel[p.pw < 10 ? 0 : p.pw < 50 ? 1 : p.pw < 200 ? 2 : 3]}</b><span>${t().hotSeen.replace('{h}', Math.max(1, Math.round(p.age)))}</span><span>${t().hotPowerLong.replace('{p}', p.pw)}</span><span>${p.st ? stName(p.st) : t().hotOffshore}</span>`).addTo(map);
    });
    map.on('mouseenter', 'hot-pt', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'hot-pt', () => { map.getCanvas().style.cursor = ''; });
    applyHot(); applyExtraLayers();
    map.addSource('crashes', { type: 'geojson', data: crashGeo() });
    map.addLayer({ id: 'crash-heat', type: 'heatmap', source: 'crashes', maxzoom: 13, layout: { visibility: 'none' }, paint: {
      'heatmap-weight': ['match', ['get', 's'], 1, 0.5, 0.08], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 12, 1.2], 'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 4, 3, 12, 12],
      'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.8, 13, 0],
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(62,139,255,0)', 0.15, 'rgba(156,195,255,.55)', 0.4, '#6ea8ff', 0.7, '#7048e8', 1, '#d6336c'] } });
    map.addLayer({ id: 'crash-pt', type: 'circle', source: 'crashes', minzoom: 11, layout: { visibility: 'none' }, paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['match', ['get', 's'], 1, 2.5, 1.5], 16, ['match', ['get', 's'], 1, 6, 4]], 'circle-color': ['match', ['get', 's'], 1, '#d6336c', '#7c9fe0'],
      'circle-stroke-color': '#fff', 'circle-stroke-width': ['match', ['get', 's'], 1, 1, 0], 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 12, ['match', ['get', 's'], 1, 0.75, 0.4]] } });
    map.addSource('schools', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'school-pt', type: 'circle', source: 'schools', layout: { visibility: 'none' }, paint: {
      // Visible at every zoom: tiny dots for the whole country, real pins when zoomed in.
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 1.2, 5, 1.8, 10, 4, 16, 8], 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.7, 7, 1], 'circle-color': ['match', ['get', 'l'], 'primary', LEVEL_C.primary, 'secondary', LEVEL_C.secondary, 'combined', LEVEL_C.combined, 'special', LEVEL_C.special, LEVEL_C.other], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 7, 0, 10, 1.5] } });
    map.addLayer({ id: 'school-sel', type: 'circle', source: 'schools', filter: ['==', ['get', 'i'], -1], layout: { visibility: 'none' }, paint: { 'circle-radius': 13, 'circle-color': 'rgba(112,72,232,.15)', 'circle-stroke-color': '#7048e8', 'circle-stroke-width': 2.5 } });
    applySchoolLayer(); // schools may have loaded before the map did
    map.on('click', 'school-pt', (e) => { if (tab !== 'schools') return; select('school', e.features[0].properties.i, 'pin'); });
    map.on('mouseenter', 'school-pt', () => { if (tab === 'schools') map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'school-pt', () => { map.getCanvas().style.cursor = ''; });
    map.addLayer({ id: 'school-lb', type: 'symbol', source: 'schools', minzoom: 14, layout: { visibility: 'none', 'text-field': ['get', 'n'], 'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#5b3cc4', 'text-halo-color': '#fff', 'text-halo-width': 1.4 } });
    map.addSource('travel', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    // Events and landmarks for the picked month: small white pins with a ring, so they read apart from places.
    map.addSource('tv-spots', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    // Spots: a soft shadow, then a solid dot in its kind's colour with a white ring; names from zoom 10.
    const SPOT_C = ['match', ['get', 'k'], 'restaurant', '#c46a3a', 'cafe', '#7a5230', 'landmark', '#2b3a67', 'event', '#c2410c', '#1f6f68'];
    const R = (lo, hi) => ['interpolate', ['linear'], ['zoom'], 6, lo, 12, hi];
    map.addLayer({ id: 'tvs-sh', type: 'circle', source: 'tv-spots', layout: { visibility: 'none' }, paint: { 'circle-radius': R(6, 10), 'circle-blur': 0.8, 'circle-color': 'rgba(6,18,30,.35)', 'circle-translate': [0, 1.5] } });
    map.addLayer({ id: 'tvs-pt', type: 'circle', source: 'tv-spots', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, ['case', ['==', ['get', 'a'], 1], 14, 4], 12, ['case', ['==', ['get', 'a'], 1], 14, 7.5]], 'circle-opacity': ['case', ['==', ['get', 'a'], 1], 0.25, 1], 'circle-color': SPOT_C, 'circle-stroke-color': '#fff', 'circle-stroke-width': R(1.5, 2.5) } });
    map.addLayer({ id: 'tvs-lb', type: 'symbol', source: 'tv-spots', minzoom: 10, layout: { visibility: 'none', 'text-font': ['Noto Sans Regular'], 'text-field': ['get', 'n'], 'text-size': 12, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': SPOT_C, 'text-halo-color': 'rgba(255,255,255,.95)', 'text-halo-width': 1.6 } });
    map.addLayer({ id: 'tv-pt', type: 'circle', source: 'travel', layout: { visibility: 'none' }, paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, ['case', ['==', ['get', 'sel'], 1], 10, 7], 8, ['case', ['==', ['get', 'sel'], 1], 14, 10]],
      'circle-color': ['get', 'c'], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['case', ['==', ['get', 'sel'], 1], 3, 2] } });
    map.addLayer({ id: 'tv-lb', type: 'symbol', source: 'travel', minzoom: 5, layout: { visibility: 'none', 'text-font': ['Noto Sans Regular'], 'text-field': ['get', 'n'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top',
      'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#1f3b33', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });
    map.on('click', 'tv-pt', (e) => { if (tab === 'travel') tvPick(e.features[0].properties.s, true); });
    map.addSource('wl-pick', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'wl-pick', type: 'circle', source: 'wl-pick', layout: { visibility: 'none' }, paint: { 'circle-radius': 9, 'circle-color': '#3f7a2e', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 } });
    map.on('click', (e) => { if (tab === 'wild') wildAt(e.lngLat.lat, e.lngLat.lng); });
    if (tab === 'wild') { loadWild(); applyWildLayer(); }
    // A landmark, attraction or restaurant pin opens its own page.
    map.on('click', 'tvs-pt', (e) => { if (tab === 'travel') openSpot(e.features[0].properties.id); });
    map.on('mouseenter', 'tvs-pt', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'tvs-pt', () => { map.getCanvas().style.cursor = ''; });
    map.on('mouseenter', 'tv-pt', () => { if (tab === 'travel') map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'tv-pt', () => { map.getCanvas().style.cursor = ''; });
    applyTravelLayer();
    for (const [id, tiles] of Object.entries(HAZARDS)) {
      // NSW only draws these maps when zoomed in (the service's own scale limits); Vicmap draws at any zoom.
      const mz = HZ_MINZOOM[id] || 5;
      map.addSource(id, { type: 'raster', tiles, tileSize: 256, minzoom: mz, attribution: 'Hazard maps: NSW Planning, Vicmap, WA DFES (CC BY 4.0)' });
      // WA's service draws in magenta: turn it towards the orange the legend uses.
      map.addLayer({ id, type: 'raster', source: id, minzoom: mz, layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.55, ...(id === 'hz-fire-wa' ? { 'raster-hue-rotate': 90 } : {}) } });
    }
    // Suburb boundaries (~0.8 MB) load the first time something needs them, not on every visit.
    map.addSource('areas', { type: 'geojson', data: areasGeo || { type: 'FeatureCollection', features: [] } });
    if (showsAreas()) areasOnMap();
    const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    map.addLayer({ id: 'areas-fill', type: 'fill', source: 'areas', filter: ['==', ['get', 'st'], ONLY], paint: {
      'fill-color': ['match', ['get', 'b'], 1, css('--b1'), 2, css('--b2'), 3, css('--b3'), 4, css('--b4'), 5, css('--b5'), '#ccc'],
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.55, 10, 0.4, 14, 0.25] } }, firstLabel);
    map.addLayer({ id: 'areas-line', type: 'line', source: 'areas', minzoom: 8, filter: ['==', ['get', 'st'], ONLY],
      paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.3, 13, 1.2] } }, firstLabel);
    map.addLayer({ id: 'areas-sel-halo', type: 'line', source: 'areas', filter: ['==', ['get', 'n'], ''],
      paint: { 'line-color': '#1f6f68', 'line-width': 9, 'line-opacity': .18, 'line-blur': 3 } }, firstLabel);
    map.addLayer({ id: 'areas-sel', type: 'line', source: 'areas', filter: ['==', ['get', 'n'], ''],
      paint: { 'line-color': '#1f6f68', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 13, 2.5] } }, firstLabel);
    // Each suburb's name on the map once zoomed in enough to tell them apart; the base map's own place names hide underneath.
    map.addLayer({ id: 'areas-label', type: 'symbol', source: 'areas', minzoom: 9.5, filter: ['==', ['get', 'st'], ONLY],
      layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 9.5, 11, 13, 14], 'text-max-width': 8, 'symbol-placement': 'point', 'text-padding': 4 },
      paint: { 'text-color': '#16302c', 'text-halo-color': 'rgba(255,251,246,.95)', 'text-halo-width': 1.6 } });
    const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
    map.on('mousemove', 'areas-fill', (e) => {
      const p = e.features[0].properties;
      map.getCanvas().style.cursor = 'pointer';
      if (tab === 'safety' && !areaName) hoverRow([...document.querySelectorAll('#stats .rk[data-n]')].find((r) => r.dataset.n === p.n && r.dataset.st === p.st) || null);
      // No hover label while the card is open, or over the suburb already open: one thing at a time.
      if (pop.isOpen() || (p.n === areaName && p.st === areaState)) { tip.remove(); return; }
      const sx = stats?.suburbs.find((x) => x.name === p.n && x.state === p.st), zh = lang === 'zh-Hans', W = t().mc;
      const lead = colourBy && colourBy !== 'fuel' ? `<b class="tip-v">${esc(W.k[colourBy])}: ${esc(fmtMetric(colourBy, metricOf(sx, colourBy), zh) || t().noData)}</b><br>` : '';
      const more = sx?.m ? ['house', 'rent', 'cbd'].filter((k) => k !== colourBy && metricOf(sx, k) != null).map((k) => `${W.short[k]} ${fmtMetric(k, metricOf(sx, k), zh)}`).join(' · ') : '';
      tip.setLngLat(e.lngLat).setHTML(`<div class="tip"><b>${esc(p.n)}</b> <span>${p.st}</span><br>${lead}${t().band[p.b]} · ${p.r} ${t().perK}${more ? `<br><small>${esc(more)}</small>` : ''}</div>`).addTo(map);
    });
    map.on('mouseleave', 'areas-fill', () => { map.getCanvas().style.cursor = ''; tip.remove(); hoverRow(null); });
    map.on('click', 'areas-fill', (e) => {
      if (e.originalEvent.target.closest?.('.pin')) return;
      const p = e.features[0].properties;
      // Clicking the open suburb again deselects it, but the map stays where it is (no zoom out to all of Victoria).
      if (areaName === p.n && areaState === p.st) {
        const cam = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
        pop?.remove?.(); closeArea();
        for (const ms of [0, 60, 300]) setTimeout(() => { map.stop(); map.jumpTo(cam); }, ms);
        return;
      }
      openArea(p.n, p.st, false);
      // No card on the map: the panel already shows this suburb, joined to it by the dashed line. One place, no repeats.
    });
    const pop = new maplibregl.Popup({ closeButton: false, offset: 10, className: 'vpop-wrap' });
    applyLayers();
    if (areaName) highlightArea();
  });
}

// Each section owns the map: news -> news dots, live -> incident squares,
// suburbs/statistics -> the coloured suburbs. Nothing from one section shows in another.
const showsAreas = () => tab === 'safety';
let lastFit = '', lastFillKey = null;
function applyStateOutline() {
  if (!map?.getLayer('state-line')) return;
  const st = tab === 'safety' ? (areaName ? areaState : rankState) : tab === 'wild' ? 'VIC' : $('state').value;
  const c = SECTIONS[tab].accent;
  // Wildlife: GBIF's tiles cover the whole country, so the other states are covered almost fully.
  map.setPaintProperty('state-veil', 'fill-opacity', tab === 'wild' ? 0.94 : 0.55);
  map.setFilter('state-line', ['==', ['get', 'st'], st || '']);
  map.setFilter('state-glow', ['==', ['get', 'st'], st || '']);
  // On the safety tab the choropleth already fades other states; a veil on top would double it.
  map.setFilter('state-veil', st && tab !== 'safety' ? ['!=', ['get', 'st'], st] : ['==', ['get', 'st'], '__none']);
  map.setPaintProperty('state-line', 'line-color', c);
  map.setPaintProperty('state-glow', 'line-color', c);
}
function applyLayers() {
  applyStateOutline();
  applyInc();
  $('legend').hidden = !showsAreas();
  if (!map?.getLayer('areas-fill')) return;
  if (showsAreas()) areasOnMap();
  for (const id of ['areas-fill', 'areas-line', 'areas-sel-halo', 'areas-sel', 'areas-label']) map.setLayoutProperty(id, 'visibility', showsAreas() ? 'visible' : 'none');
  // Focus the picked state: other states fade so the colours being compared are only this state's.
  const focusSt = areaName ? areaState : rankState;
  // Colour by the picked crime type (its own band per suburb), or by all crime.
  let fillKey = ['get', 'b'];
  fuelLayer();
  if (fuelOn()) { map.setLayoutProperty('areas-fill', 'visibility', 'none'); fillKey = lastFillKey ?? fillKey; }
  else if (colourBy && colourBy !== 'fuel' && stats) {
    const vic = stats.suburbs.filter((x) => x.state === 'VIC' && x.m), { band } = bandsFor(vic, colourBy);
    const m = ['match', ['concat', ['get', 'n'], '|', ['get', 'st']]];
    for (const x of vic) { const b = band(metricOf(x, colourBy)); if (b) m.push(`${x.name}|${x.state}`, b + 10); }
    fillKey = m.length > 2 ? [...m, 0] : 0;
  } else if (rankType && stats) {
    const m = ['match', ['concat', ['get', 'n'], '|', ['get', 'st']]];
    for (const x of stats.suburbs) if (x.typeBand?.[rankType]) m.push(`${x.name}|${x.state}`, x.typeBand[rankType]);
    fillKey = m.length > 2 ? [...m, 0] : 0;
  }
  if (fillKey !== lastFillKey) { lastFillKey = fillKey; map.setPaintProperty('areas-fill', 'fill-color', ['match', fillKey, 1, css('--b1'), 2, css('--b2'), 3, css('--b3'), 4, css('--b4'), 5, css('--b5'), 11, css('--m1'), 12, css('--m2'), 13, css('--m3'), 14, css('--m4'), 15, css('--m5'), '#d9dde4']); }
  const on = focusSt ? ['==', ['get', 'st'], focusSt] : true;
  // Finder on: suburbs that fail it fade right back, so the matches stand out on the map.
  const miss = fqMatch && !colourBy && tab === 'safety' && !areaName ? ['!', ['in', ['get', 'n'], ['literal', fqMatch]]] : false;
  map.setPaintProperty('areas-fill', 'fill-opacity', ['interpolate', ['linear'], ['zoom'], 4, ['case', miss, 0.05, on, 0.62, 0.12], 10, ['case', miss, 0.04, on, 0.42, 0.1], 14, ['case', miss, 0.03, on, 0.25, 0.06]]);
  const key = tab === 'safety' && !areaName && !scope ? rankState : '';
  if (key && key !== lastFit) fitState(key);
  lastFit = key;
}

// Pins are grouped into numbered bubbles when they would overlap on screen (re-done on every zoom);
// the selected item always stays its own pin. From zoom 13 everything is shown, fanned out.
let pinData = [], approxCircles = [];
function drawMarkers() {
  if (!map) return;
  pinData = [];
  // City-only items (approx) are drawn as a soft circle around the city, never as a pin:
  // a pin would claim an exact spot we don't know. One circle per city; clicking it opens the newest.
  const cities = new Map();
  const add = (kind, i, item, color) => {
    if (!item.at) return;
    if (!item.approx) { pinData.push({ kind, i, item, color }); return; }
    const k = item.at.join();
    const c = cities.get(k);
    if (!c) cities.set(k, { kind, i, item, color, n: 1 }); else c.n++;
  };
  if (tab === 'live') liveSorted().forEach((x) => add('live', news.live.indexOf(x), x, css(`--l-${x.level}`)));
  if (roadTab()) roadItems().forEach(({ kind, i, x }) => add(kind, i, x, coverColor(x, kind)));
  if (tab === 'news') newsFiltered(false).forEach(({ kind, i, x }) => add(kind, i, x, css(`--c-${x.category}`)));
  approxCircles = [...cities.values()];
  syncUrl();
  const dg = document.querySelector('.hs-dg > span'); if (dg) dg.innerHTML = digest(); // the hero count follows filters too
  map.getSource('cities')?.setData({ type: 'FeatureCollection', features: approxCircles.map((c, n) => ({ type: 'Feature', id: n,
    properties: { n: c.n, c: c.color }, geometry: { type: 'Polygon', coordinates: [ringAround(c.item.at, 15)] } })) });
  layoutPins();
}
function pinEl(d) {
  const el = document.createElement('button');
  el.className = `pin${d.item.approx ? ' approx' : ''}${d.kind === 'live' ? ' live' : d.kind === 'media' ? ' media' : ''}${selected?.kind === d.kind && selected.i === d.i ? ' sel' : ''}`;
  el.style.setProperty('--c', d.color);
  el.innerHTML = icon(coverKey(d.item, d.kind), 13);
  el.title = d.item.title;
  el.onclick = (e) => { e.stopPropagation(); select(d.kind, d.i, 'map'); };
  return el;
}
function layoutPins() {
  markers.forEach((m) => m.remove());
  markers = [];
  if (!map) return;
  const z = map.getZoom(), R = 30;
  const isSel = (d) => selected?.kind === d.kind && selected.i === d.i;
  const pts = pinData.map((d) => ({ d, p: map.project([d.item.at[1], d.item.at[0]]) }));
  const groups = [];
  for (const o of pts) {
    const g = z < 13 && !isSel(o.d) && groups.find((g) => !g.sel && Math.abs(g.p.x - o.p.x) < R && Math.abs(g.p.y - o.p.y) < R);
    if (g) g.items.push(o); else groups.push({ p: o.p, items: [o], sel: isSel(o.d) });
  }
  const seen = {};
  for (const g of groups) {
    if (g.items.length === 1) {
      const { d } = g.items[0];
      const key = d.item.at.join(), n = (seen[key] = (seen[key] || 0) + 1) - 1;
      const ang = n * 2.4, rad = n ? 10 + n * 2.5 : 0;
      const m = new maplibregl.Marker({ element: pinEl(d), offset: [Math.cos(ang) * rad, Math.sin(ang) * rad] }).setLngLat([d.item.at[1], d.item.at[0]]).addTo(map);
      m.smKey = `${d.kind}:${d.i}`;
      markers.push(m);
      continue;
    }
    // Bubble: count, ring split by the colours inside (most common first).
    const tally = {};
    g.items.forEach(({ d }) => { tally[d.color] = (tally[d.color] || 0) + 1; });
    let acc = 0;
    const stops = Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([c, n]) => { const from = acc; acc += (n / g.items.length) * 360; return `${c} ${from}deg ${acc}deg`; }).join(',');
    const el = document.createElement('button');
    el.className = 'cluster';
    el.style.setProperty('--ring', `conic-gradient(${stops})`);
    el.style.setProperty('--s', `${Math.min(52, 30 + Math.sqrt(g.items.length) * 4)}px`);
    el.innerHTML = `<span>${g.items.length}</span>`;
    el.title = t().clusterTip.replace('{n}', g.items.length);
    const lons = g.items.map((o) => o.d.item.at[1]), lats = g.items.map((o) => o.d.item.at[0]);
    el.onclick = (e) => {
      e.stopPropagation();
      const bb = [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]];
      if (bb[1][0] - bb[0][0] < 0.002 && bb[1][1] - bb[0][1] < 0.002) map.easeTo({ center: bb[0], zoom: 14 });
      else map.fitBounds(bb, { padding: 80, maxZoom: 14 });
    };
    const c = g.items.reduce((a, o) => [a[0] + o.d.item.at[1] / g.items.length, a[1] + o.d.item.at[0] / g.items.length], [0, 0]);
    const cm = new maplibregl.Marker({ element: el }).setLngLat(c).addTo(map);
    cm.smKeys = new Set(g.items.map((o) => `${o.d.kind}:${o.d.i}`));
    markers.push(cm);
  }
}

// The map view before a card from the list was opened: closing the detail goes back to it, so reading
// one story doesn't leave the list shrunk to the place that story flew to.
let camBefore = null;
function select(kind, i, from) {
  const same = selected?.kind === kind && selected.i === i;
  if (map && !same) {
    const cam = { center: map.getCenter(), zoom: map.getZoom() };
    if (from === 'card' && !selected) camBefore = cam; else if (from === 'step') camBefore ??= cam; else if (from !== 'card') camBefore = null; // a pin click stays where the reader put the map
  }
  selected = same ? null : { kind, i };
  if (!selected && camBefore && map) { map.easeTo({ ...camBefore, duration: 600 }); camBefore = null; }
  document.querySelectorAll('.card').forEach((c) => c.classList.toggle('sel', !!selected && c.dataset.kind === kind && +c.dataset.i === i));
  if (selected) {
    loadPlaces();
    const it = listOf(kind)[i]; // crash data (2.6 MB) only matters for road-related items
    if (kind === 'road' || it?.category === 'road' || /crash|accident|mva|transport/i.test(it?.kind || '')) loadCrashes();
    if (!stats) loadStats().then(() => selected && renderDetail()); }
  renderDetail();
  layoutPins();
  if (narrow() && selected) {
    const step = () => { if (selected && !history.state?.detail) history.pushState({ detail: 1 }, '', location.href); };
    if (backing) backing.then(step); else step();
  }
  if (!selected && map) setTimeout(onView, 300);
  const item = selected && listOf(kind)[i];
  if (item) {
    const card = document.querySelector(`.card[data-kind="${kind}"][data-i="${i}"]`);
    if (card) card.scrollIntoView({ block: 'nearest' });
    if (kind === 'school') { if (from === 'card') map.flyTo({ center: [item.at[1], item.at[0]], zoom: Math.max(map.getZoom(), 14), duration: 900 }); }
    else if ((from === 'card' || from === 'step') && item.at && !item.approx) map.flyTo({ center: [item.at[1], item.at[0]], zoom: Math.max(map.getZoom(), 12), duration: 900 });
    else if (!item.at || item.approx) approxFocus(item, from === 'card' || from === 'step');
  }
  if (!selected || (item?.at && !item.approx)) approxFocus(null);
  drawLink();
}

// No exact point: outline the suburb named in the item (if we know its boundary), else frame the state.
function approxFocus(item, fly = true) {
  const src = map?.getSource('approx'); if (!src) return;
  const name = item?.place?.split(',')[0].trim().toLowerCase();
  if (name && !item?.approx && !areasGeo) ensureAreas(); // outlines the suburb once loaded
  let f = !item?.approx && name && areasGeo?.features.find((x) => x.properties.st === item.state && x.properties.n.toLowerCase() === name);
  // A city name only: a ~15 km ring around the city centre says "somewhere around here".
  if (!f && item?.approx && item.at) f = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ringAround(item.at, 15)] } };
  // A national story (no state): frame the whole country and outline every state.
  const national = item && !item.at && !item.state;
  if (map?.getLayer('state-line')) {
    if (national) { for (const id of ['state-line', 'state-glow']) map.setFilter(id, ['has', 'st']); map.setFilter('state-veil', ['==', ['get', 'st'], '__none']); }
    // Only a state is known: outline that whole state so the rough area is still circled.
    else if (item && !item.at && item.state) { for (const id of ['state-line', 'state-glow']) map.setFilter(id, ['==', ['get', 'st'], item.state]); map.setFilter('state-veil', ['==', ['get', 'st'], '__none']); }
    else applyStateOutline();
  }
  if (national && fly) { map.fitBounds([[112, -44], [154, -10]], { padding: 30, duration: 900 }); return; }
  src.setData({ type: 'FeatureCollection', features: f ? [f] : [] });
  if (!item || !fly) return;
  if (f) map.fitBounds(bbox(f), { padding: 80, maxZoom: 12, duration: 900 });
  else if (item.state) fitState(item.state);
}
function ringAround([la, lo], r) {
  const ring = [];
  for (let i = 0; i <= 64; i++) { const a = i / 64 * 2 * Math.PI; ring.push([lo + r / (111 * Math.cos(la * Math.PI / 180)) * Math.cos(a), la + r / 111 * Math.sin(a)]); }
  return ring;
}
// A list row with data-pin="lat,lng" (an ED, a rated restaurant...) puts one pin on the map and the line joins them.
// data-approx marks a place we only know to the suburb: its pin is hollow.
let pinRow = null, pinMarker = null;
function rowPin(el, fly) {
  if (!map || !el?.dataset.pin) return;
  const [lat, lng] = el.dataset.pin.split(',').map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
  if (!pinMarker) { const p = document.createElement('div'); pinMarker = new maplibregl.Marker({ element: p }).setLngLat([lng, lat]).addTo(map); }
  const pe = pinMarker.getElement();
  pe.className = `rowpin${el.dataset.approx ? ' approx' : ''}`; pe.style.setProperty('--c', el.dataset.c || 'var(--brand)');
  pinMarker.setLngLat([lng, lat]);
  document.querySelectorAll('[data-pin].pinned').forEach((r) => r.classList.remove('pinned'));
  el.classList.add('pinned'); pinRow = el;
  if (fly && (!map.getBounds().contains([lng, lat]) || map.getZoom() < 10)) map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), el.dataset.approx ? 12 : 13), duration: 900 });
  drawLink();
}
function clearRowPin() { if (pinMarker) { pinMarker.remove(); pinMarker = null; } pinRow = null; drawLink(); }
document.addEventListener('click', (e) => { const r = e.target.closest('[data-pin]'); if (r && !e.target.closest('a,button')) rowPin(r, true); });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('[data-pin]')) rowPin(e.target, true); });
document.addEventListener('mouseover', (e) => { const r = e.target.closest('[data-pin]'); if (r && r !== pinRow && innerWidth > 900) rowPin(r, false); });

let hoverRk = null;
document.addEventListener('mouseover', (e) => { if (!e.target.closest('#map')) hoverRow(e.target.closest('.rk[data-n], .rk-fu, [data-wlrow]')); });
document.addEventListener('focusin', (e) => { const r = e.target.closest('.rk-fu, .rk[data-n]'); if (r?.matches(':focus-visible')) hoverRow(r); });
// One row and its point light up together, from either side: pointing at the row, or at the point on the map (id).
let hoverFu = '';
function hoverRow(r, id = r?.dataset.fus || '') {
  if (r === hoverRk && id === hoverFu) return;
  hoverRk?.classList.remove('hov'); hoverRk = r; hoverFu = id; r?.classList.add('hov');
  hoverFuel(); drawLink();
}
function hoverFuel() {
  if (!map?.getSource?.('fu-hov')) return;
  const s = hoverFu && fuelOn() && fuelTop && matchMedia('(hover: hover)').matches ? fuelSt.find((x) => x.id === hoverFu) : null, p = s?.p[fuelType];
  hoverTag(map, s, p == null ? 0 : fuelTop?.[2](p), fuelTop?.[1].get(hoverFu) || 0, p ?? null);
}
// A hovered petrol station or wildlife spot: its row, its point and its colour.
function hoverSpot() {
  if (!hoverRk?.isConnected || !map) return null;
  if (hoverRk.dataset.fus) { const r = fuelSt?.find((x) => x.id === hoverRk.dataset.fus); return r?.at && map.getLayer('fu-tag') ? { at: r.at, fuel: r, colour: hoverRk.querySelector('b').style.getPropertyValue('--c') } : null; }
  const w = hoverRk.dataset.wlrow && wildIdx?.find((x) => x[0] === hoverRk.dataset.wlrow); return w ? { at: [w[2], w[3]], colour: '#3f7a2e' } : null;
}
function drawLink() {
  const svg = $('link'); if (!svg) return;
  if (pinRow && !pinRow.isConnected) { const again = pinRow.dataset.pin && document.querySelector(`[data-pin="${pinRow.dataset.pin}"]`); if (again) { pinRow = again; again.classList.add('pinned'); } else { pinMarker?.remove(); pinMarker = null; pinRow = null; } }
  if (innerWidth <= 900 || page) { svg.classList.remove('on'); return; } // desktop map only; Sources/About cover the map
  const own = pinRow && pinMarker && !selected;
  let m = own ? pinMarker : selected && markers.find((x) => x.smKey === `${selected.kind}:${selected.i}`);
  let card = own ? pinRow : selected && $('detail').querySelector('.d-head');
  let p, colour;
  // Suburbs: the open one joins its preview photo; a hovered ranking row joins its suburb on the map.
  const spot = !m && hoverSpot();
  if (spot) { const q = map.project([spot.at[1], spot.at[0]]), r = $('map').getBoundingClientRect(); p = { left: r.left + q.x, top: r.top + q.y, width: 0, height: 0 }; card = hoverRk; colour = spot.colour; m = true; }
  const sub = !m && map && stats && (hoverRk?.dataset.n ? stats.suburbs.find((x) => x.name === hoverRk.dataset.n && x.state === hoverRk.dataset.st) : areaName && stats.suburbs.find((x) => x.name === areaName && x.state === areaState));
  if (sub) {
    const at = areaCentre(sub); card = hoverRk?.dataset.n ? hoverRk : $('area').querySelector('.vp-photo');
    if (at && card) { const q = map.project([at[1], at[0]]), r = $('map').getBoundingClientRect(); p = { left: r.left + q.x - 1, top: r.top + q.y - 1, width: 2, height: 2 }; colour = `var(${BAND_VARS[(sub.band || 3) - 1]})`; m = true; }
  }
  if (!m || !card || card.offsetParent === null || innerWidth <= 900) { svg.classList.remove('on'); return; }
  p ??= m.getElement().getBoundingClientRect(); const c = card.getBoundingClientRect();
  const mapR = $('map').getBoundingClientRect(), bodyR = (own || sub || spot ? $('body') : $('detail')).getBoundingClientRect();
  const x1 = p.left + p.width / 2, y1 = p.top + p.height / 2;
  const inMap = x1 >= mapR.left && x1 <= mapR.right && y1 >= mapR.top && y1 <= mapR.bottom;
  const inPanel = c.bottom > bodyR.top + 10 && c.top < bodyR.bottom - 10;
  if (!inMap || !inPanel) { svg.classList.remove('on'); return; }
  const x2 = c.left > x1 ? c.left : c.right, y2 = Math.min(Math.max(y1, c.top + 18, bodyR.top + 10), c.bottom - 18, bodyR.bottom - 10);
  const line = svg.querySelector('line'), dot = svg.querySelector('circle'), e1 = spot?.fuel ? tagEdge(map, spot.fuel, x2, y2, fuelTop?.[1].get(spot.fuel.id)) : { x: x1, y: y1 };
  line.setAttribute('x1', e1.x); line.setAttribute('y1', e1.y); line.setAttribute('x2', x2); line.setAttribute('y2', y2);
  dot.setAttribute('cx', x2); dot.setAttribute('cy', y2);
  svg.style.setProperty('--c', colour || m.getElement().style.getPropertyValue('--c'));
  svg.classList.add('on');
}

addEventListener('mapready', () => map.on('move', drawLink), { once: true });
$('body')?.addEventListener('scroll', () => requestAnimationFrame(drawLink), { passive: true });
function highlightArea() {
  if (!map?.getLayer('areas-sel')) return;
  const f = ['all', ['==', ['get', 'n'], areaName || ''], ['==', ['get', 'st'], areaState || '']];
  map.setFilter('areas-sel', f); if (map.getLayer('areas-sel-halo')) map.setFilter('areas-sel-halo', f);
}
// Statistics: fit the map to the chosen state.
const STATE_BOUNDS = { WA: [[112.9, -35.2], [129, -13.7]], TAS: [[143.8, -43.7], [148.5, -39.5]], NT: [[129, -26], [138, -10.9]], QLD: [[138, -29.2], [153.6, -10]], NSW: [[141, -37.6], [153.7, -28.1]], VIC: [[140.9, -39.2], [150, -34]], SA: [[129, -38.1], [141, -26]], ACT: [[148.7, -35.95], [149.4, -35.1]] };
function fitState(st) { if (map && STATE_BOUNDS[st]) map.fitBounds(STATE_BOUNDS[st], { padding: 30 }); }

let placeOnly = null; // { name, state, kind: 'place', c } while a place without crime figures is open
async function openArea(name, state, fly = true, push = true) {
  if (zoneShown != null) { zoneShown = null; map?.getSource('zone')?.setData({ type: 'FeatureCollection', features: [] }); }
  // push=false when restoring from a link or retrying after the map loads, so Back still leaves the page in one press.
  const same = areaName === name && areaState === state && tab === 'safety';
  if (scope) { scope = null; drawScope(); } // the suburb page replaces any "around a place" filter
  if (state && $('state').value !== state) { $('state').value = state; if (COVER.safety.includes(state)) rankState = state; }
  areaName = name; areaState = state; tab = 'safety'; if (colourBy === 'fuel') colourBy = '';
  // Each suburb is its own history step (the address names it at once, so Back can find it again).
  if (push && !same) pushUrl(`${urlFor('safety')}?${new URLSearchParams({ area: name, ast: state || '' })}`); else if (!push) history.replaceState(null, '', urlFor('safety') + location.search);
  await Promise.all([loadStats(), ensureAreas()]);
  // A link to a suburb we have no figures for (typo, old link): show the area list instead of a dead end.
  // A town or suburb with no crime figures (WA, QLD, TAS, NT have none per suburb) still gets a page with everything
  // else we know about the spot: weather, toilets, hospitals, schools, rent, bushfire land.
  placeOnly = null;
  if (stats && !stats.suburbs.some((x) => x.name === name && x.state === state)) {
    await loadLocalities();
    const r = findLocality(name, state);
    if (r && r[1] === state) placeOnly = { name, state, kind: 'place', c: [r[2], r[3]] };
  }
  if (stats && !placeOnly && !stats.suburbs.some((x) => x.name === name && x.state === state)) { // (stats missing = couldn't load, not "no such place")
    areaName = areaState = null; history.replaceState(history.state, '', urlFor('safety')); render(); qHint(name); return;
  }
  render();
  highlightArea();
  if (fly && areasGeo && !map) { addEventListener('mapready', () => openArea(name, state, fly, false), { once: true }); } // opened from a link before the map exists
  if (fly && areasGeo && map) {
    const f = areasGeo.features.find((x) => x.properties.n === name && x.properties.st === state);
    if (f) map.fitBounds(bbox(f), { padding: sheetMode() ? 60 : { top: 100, bottom: 60, left: 60, right: (document.querySelector('.panel')?.offsetWidth || 0) + 60 }, maxZoom: 13 });
    else {
      const s = stats.suburbs.find((x) => x.name === name && x.state === state) || placeOnly;
      const c = s && areaCentre(s);
      if (c) map.flyTo({ center: [c[1], c[0]], zoom: 12 });
    }
  }
  $('body').scrollTop = 0;
}

// ---------- shell ----------
function renderLegend() {
  document.querySelector('.mapnote')?.toggleAttribute('hidden', tab === 'safety' || tab === 'schools' || tab === 'travel');
  if (colourBy === 'fuel') {
    const F = t().fu;
    $('legend').innerHTML = `<h5>${esc(F.types[fuelType])}, ${esc(F.unit)}</h5>${[1, 2, 3].map((k) => `<div class="hzl"><span style="background:${FUEL_COL[k]}"></span>${esc(F.mapKey[k])}</div>`).join('')}<p class="lg-note fu-lgm"><i class="md1"></i><i class="md2"></i><i class="md3"></i>${esc(F.medals)}</p>`;
    return;
  }
  if (colourBy && stats) {
    const W = t().mc, zh = lang === 'zh-Hans', { cuts, min, max } = bandsFor(stats.suburbs.filter((x) => x.state === 'VIC' && x.m), colourBy);
    $('legend').innerHTML = `<h5>${esc(W.legend.replace('{m}', W.k[colourBy]))}</h5><div class="row">${[1, 2, 3, 4, 5].map((i) => `<span style="background:var(--m${i})"></span>`).join('')}</div>
      <div class="lab"><span>${esc(fmtMetric(colourBy, min, zh))}</span><span>${esc(fmtMetric(colourBy, cuts[2], zh))}</span><span>${esc(fmtMetric(colourBy, max, zh))}</span></div><p class="nodata"><span></span>${t().noData}</p>`;
    return;
  }
  $('legend').innerHTML = `<h5>${rankType ? t().legendType.replace('{type}', t().groups[rankType]) : t().legendTitle}</h5>
    <div class="row">${BAND_VARS.map((v) => `<span style="background:var(${v})"></span>`).join('')}</div>
    <div class="lab"><span>${t().band[1]}</span><span>${t().band[3]}</span><span>${t().band[5]}</span></div>
    <p class="nodata"><span></span>${t().noData}</p><p class="lg-note">${t().mapNote}</p>`;
}

// Section counts follow the picked state and searched place, like the lists they lead to.
const inPick = (x) => { const st = $('state').value; return (!st || x.state === st) && (!scope || (!!x.at && km(scope.at, x.at) <= scope.r)); };
function tabCount(k) {
  if (k === 'news') return news.items.filter(inPick).length + media.items.filter(inPick).length;
  if (k === 'live') return news.live.filter((x) => x.level !== 'info' && inPick(x)).length; // routine incidents are folded away
  if (k === 'roads') return roads.items.filter((x) => ROAD_DEFAULT.has(x.type) && !TRANSIT.has(x.type) && inPick(x)).length + roadLive().filter(inPick).length;
  if (k === 'transit') return roads.items.filter((x) => TRANSIT.has(x.type) && inPick(x)).length;
  return 0;
}
// What a section tab shows after its name: a count, "0" when a picked state or place has none,
// or "no data" when the picked state has no open data for that section at all.
const moveBadge = () => { const n = tabCount('roads') + tabCount('transit'); return n ? `<em>${num(n)}</em>` : tabBadge('roads'); };
$('mvseg').addEventListener('click', (e) => { const b = e.target.closest('[data-mv]'); if (!b || b.dataset.mv === tab) return; const f = document.createElement('button'); f.dataset.tab = b.dataset.mv; $('tabs').onclick({ target: f }); });
function tabBadge(k) {
  const n = tabCount(k);
  // Roads with no traffic feed for the state can still list its road crashes from the emergency services.
  if (lacks(k) && !n) return `<em class="tab-nd" title="${t().gapTitle.replace('{s}', stName(pickedState()))}">${t().noDataShort}</em>`;
  if (n) return `<em>${num(n)}</em>`;
  return ['news', 'live', 'roads', 'transit'].includes(k) && (pickedState() || scope) ? '<em>0</em>' : '';
}

// Empty list inside a scope: say how many there are with a wider radius, one tap to widen.
function emptyMsg(base, countAt) {
  // Zoomed in with the list following the map: say so, and offer everything, if there is anything elsewhere.
  if (!scope && view && follow) {
    const f0 = follow; follow = false; const all = countAt(); follow = f0;
    if (all) return `<div class="empty scoped"><p>${t().vNone}</p><button class="btn" data-vfollow="0">${t().vAllN.replace('{n}', num(all))}</button></div>`;
  }
  // Filters or a search emptied the list: say that, not "nothing is happening", and offer the way back.
  // This comes before the place's radius: widening it won't help while the filters are what emptied the list.
  const filtered = !!kw || (tab === 'news' ? range || src || mediaLang || cat || here : tab === 'live' ? liveLevel || liveType : tab === 'schools' ? schoolLevel || schoolSector || schoolFlag : roadTab() ? roadFilter : false);
  if (scope && filtered) {
    return `<div class="empty scoped"><p>${kw ? t().noMatchQ.replace('{q}', esc(kw)) : t().noMatch}</p>
      <button class="btn" data-clear="${roadTab() ? 'roads' : tab}">${t().clearFilters}</button></div>`;
  }
  if (!scope) {
    const st = $('state').value;
    if (!filtered && !st) return `<p class="empty">${base}</p>`;
    return `<div class="empty scoped"><p>${kw ? t().noMatchQ.replace('{q}', esc(kw)) : t().noMatch}</p>
      ${filtered ? `<button class="btn" data-clear="${roadTab() ? 'roads' : tab}">${t().clearFilters}</button>` : ''}${st ? ` <button class="btn ghost" data-gap-st="">${t().allStates}</button>` : ''}</div>`;
  }
  const r0 = scope.r, wider = RADII.filter((r) => r > r0).map((r) => { scope.r = r; const n = countAt(); return [r, n]; }).find(([, n]) => n);
  scope.r = r0;
  return `<div class="empty scoped"><p>${t().scopeNone.replace('{r}', r0).replace('{p}', esc(scopeLabel()))}</p>
    ${wider ? `<button class="btn" data-r="${wider[0]}">${t().scopeWiden.replace('{r}', wider[0]).replace('{n}', wider[1])}</button>` : `<button class="btn ghost" data-scope="clear">${t().scopeAll}</button>`}</div>`;
}
function kSearch() {
  // News sorts by distance with its own Near me; the other lists narrow to 10 km around the reader.
  // One search box for the whole site (#q at the top): it narrows the list as you type and picks a place on Enter.
  return tab !== 'news' && tab !== 'travel' && !scope ? `<div class="ksearch"><button class="pill-btn ks-near" data-scope="me">${icon('pin', 14)} ${t().near}</button></div>` : '';
}
// Typing in the search box narrows the open list (not on Area safety, where it only finds places).
const kwTab = () => tab !== 'safety';
document.addEventListener('input', (e) => {
  if (e.target.id !== 'q' || !kwTab()) return;
  kw = kws[tab] = e.target.value.trim().toLowerCase(); selected = null; renderDetail();
  renderNews(); renderLive(); renderRoads(); renderSchools(); renderTravel(); applyTravelLayer(); renderWild(); applyWildLayer(); if (tab === 'safety' && !areaName) renderStats(); drawMarkers();
});
// ---------- my places ----------
// Suburbs the reader follows (localStorage 'watch': { n, st, at? }), shown on every list tab with what is
// near each one now; red when an Emergency Warning or Watch and Act is within 20 km. One tap narrows to it.
const sameW = (w, n, st) => w.n === n && w.st === st;
function placeAt(w) {
  if (w.at) return w.at;
  const s = stats?.suburbs.find((x) => sameW(w, x.name, x.state));
  return s ? areaCentre(s) : null;
}
// When this browser last opened the site (before this visit): followed places show how many news items are new since.
const lastSeen = (() => { const v = +localStorage.getItem('seen') || 0; localStorage.setItem('seen', String(Date.now())); return v; })();
function newSince(at) {
  if (!lastSeen || tab !== 'news') return 0;
  return [...news.items, ...media.items].filter((x) => x.at && !x.approx && km(at, x.at) <= 10 && new Date(x.date) > lastSeen).length;
}
function nearCount(at) {
  const near = (x, r) => x.at && !x.approx && km(at, x.at) <= r;
  if (tab === 'news') { const since = Date.now() - 30 * 864e5; return [...news.items, ...media.items].filter((x) => near(x, 10) && new Date(x.date) >= since).length; }
  if (tab === 'live') return news.live.filter((x) => x.level !== 'info' && near(x, 20)).length;
  if (roadTab()) return roads.items.filter((x) => TRANSIT.has(x.type) === (tab === 'transit') && near(x, 10)).length;
  return null;
}
const MAX_PLACES = 10; // saving an 11th drops the oldest, however it was saved
function placesStrip() {
  if (!watch.length) return '';
  // Places followed from Area safety are stored by name: their position comes with the crime figures.
  if (!stats && watch.some((w) => !w.at)) loadStats();
  return `<div class="myplaces"><span class="mp-lab">★ ${t().myPlaces}</span><div class="chips">${watch.map((w, i) => {
    const at = placeAt(w); const n = at ? nearCount(at) : null, fresh = at ? newSince(at) : 0;
    const alert = at && news.live.some((x) => (x.level === 'emergency' || x.level === 'watch') && x.at && !x.approx && km(at, x.at) <= 20);
    const on = scope && sameW(w, scope.name, scope.state);
    return `<button class="chip mp${alert ? ' alert' : ''}${on ? ' on' : ''}" data-mp="${i}" aria-pressed="${!!on}"${alert ? ` title="${t().mpAlert}"` : ''}>${alert ? '<span class="live-dot"></span>' : ''}${esc(w.n)}${n != null ? ` <em>${n}</em>` : ''}${fresh ? ` <b class="mp-new" title="${t().mpNewT}">+${fresh}</b>` : ''}</button>`;
  }).join('')}</div></div>`;
}
document.addEventListener('click', async (e) => {
  const s = e.target.closest('[data-wscope]');
  if (s && scope) {
    const has = watch.some((w) => sameW(w, scope.name, scope.state));
    watch = has ? watch.filter((w) => !sameW(w, scope.name, scope.state)) : [...watch, { n: scope.name, st: scope.state, at: scope.at }].slice(-MAX_PLACES);
    localStorage.setItem('watch', JSON.stringify(watch)); render(); return;
  }
  const b = e.target.closest('[data-mp]'); if (!b) return;
  const w = watch[+b.dataset.mp]; if (!w) return;
  if (scope && sameW(w, scope.name, scope.state)) return setScope(null);
  if (!w.at && !stats) await loadStats();
  if (tab === 'safety' && stats?.suburbs.some((x) => sameW(w, x.name, x.state))) return openArea(w.n, w.st);
  const at = placeAt(w); if (at) setScope({ name: w.n, state: w.st, at, r: scope?.r || 10 });
});
// "Near me" is the reader's position, named in the current language; it is not a place to save.
const scopeLabel = () => (scope?.me ? t().myPlace : scope?.name || '');
function scopeBar() {
  if (!scope) return `<div class="scope"><button class="scope-pick" data-scope="pick">${icon('pin', 14)} ${t().scopePick}</button><button class="scope-me" data-scope="me">${t().near}</button></div>`;
  return `<div class="scope on"><span class="scope-name">${icon('pin', 14)} <b>${esc(scopeLabel())}</b>${scope.state ? ` <em>${stName(scope.state)}</em>` : ''}</span>
    <span class="segs">${RADII.map((r) => `<button class="seg ${r === scope.r ? 'on' : ''}" data-r="${r}">${t().kmShort.replace('{d}', r)}</button>`).join('')}</span>
    ${scope.me ? '' : `<button class="scope-star" data-wscope aria-pressed="${watch.some((w) => sameW(w, scope.name, scope.state))}" title="${watch.some((w) => sameW(w, scope.name, scope.state)) ? t().unsaveP : t().saveP}">${watch.some((w) => sameW(w, scope.name, scope.state)) ? '★' : '☆'}</button>`}
    <button class="scope-x" data-scope="clear" aria-label="${t().clear}">×</button></div>`;
}
function setScope(next) {
  scope = next; selected = null; renderDetail();
  // A place searched while a suburb page is open replaces that page (it has no figures of its own).
  if (next && areaName) { areaName = areaState = null; highlightArea(); if (tab === 'safety') history.replaceState(history.state, '', urlFor('safety')); }
  // A place in another state than the picked one: follow the place, or every list would be empty.
  const st = $('state').value;
  if (next?.state && st && st !== next.state && [...$('state').options].some((o) => o.value === next.state)) {
    $('state').value = next.state; if (COVER.safety.includes(next.state)) rankState = next.state;
  }
  drawScope();
  if (!scope && map) setTimeout(onView, 0); // back to following the map where it is now
  if (scope && map) { const d = scope.r / 111, w = d / Math.cos(scope.at[0] * Math.PI / 180); map.fitBounds([[scope.at[1] - w, scope.at[0] - d], [scope.at[1] + w, scope.at[0] + d]], { padding: 40, duration: 600 }); }
  render();
}
// A dashed ring on the map for the current scope.
function drawScope() {
  if (!map?.getSource('scope')) return;
  const f = [];
  if (scope) {
    const ring = ringAround(scope.at, scope.r);
    f.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} });
  }
  map.getSource('scope').setData({ type: 'FeatureCollection', features: f });
}
// A row of the newest news videos under the section title (News),
// plus a one-line digest of where things are happening. Generated scenes fill in when there is no picture.
const narrow = () => matchMedia('(max-width: 600px)').matches;
// Phones on their side: too short for a bottom sheet, so the list is a column on the left (see style.css).
const SIDEWAYS = '(max-width: 900px) and (max-height: 500px) and (orientation: landscape)';
const sideways = () => matchMedia(SIDEWAYS).matches;
const sheetMode = () => innerWidth <= 900 && !sideways();
// Phones: the section tabs scroll sideways; a fade on the right edge shows there is more, until the end is reached.
// Chip rows scroll sideways too: the same fade on the right while more chips are hidden there.
function chipsFade(root = document) { root.querySelectorAll('.chips').forEach((n) => n.classList.toggle('fade-r', n.scrollWidth - n.scrollLeft - n.clientWidth > 4)); }
document.addEventListener('scroll', (e) => { if (e.target.classList?.contains('chips')) chipsFade(e.target.parentNode); }, { capture: true, passive: true });
new MutationObserver(() => requestAnimationFrame(() => chipsFade())).observe(document.querySelector('.panel') || document.body, { childList: true, subtree: true });
function tabsFade() { const n = $('tabs'); if (n) n.classList.toggle('fade-r', n.scrollWidth - n.scrollLeft - n.clientWidth > 4); }
$('tabs')?.addEventListener('scroll', tabsFade, { passive: true }); addEventListener('resize', tabsFade);
function heroStrip() {
  // (A row of video thumbnails used to sit here; the same clips are in the list below, so it was dropped.)
  return `${freshLine()}<div class="hstrip"><p class="hs-dg"><span>${digest()}</span><span class="vbar" id="vbar" hidden></span></p></div>`;
}
// The lists are refreshed when the site is published, a few times a day: say plainly how old they are.
function freshLine() {
  const iso = tab === 'roads' || tab === 'transit' ? roads.updated : tab === 'live' || tab === 'news' ? news.updated : null;
  if (!iso) return '';
  const old = Date.now() - Date.parse(iso) > 3600e3;
  return `<p class="fresh${old ? ' old' : ''}">${t().fresh.at.replace('{t}', updAt(iso)).replace('{r}', rel(iso))}${tab === 'live' ? ` ${t().fresh.sos}` : ''}</p>`;
}
// "7 days: 412 reports · busiest: Melbourne 31, Sydney 24, Brisbane 18"
function digest() {
  let list = [];
  if (tab === 'news') list = newsFiltered(false).map(({ kind, i }) => listOf(kind)[i]);
  else if (tab === 'live') list = liveSorted();
  else if (roadTab()) list = roadItems().map(({ kind, i }) => listOf(kind)[i]);
  else return '';
  list = list.filter(Boolean);
  if (!list.length) return '';
  const by = new Map();
  for (const x of list) { const k = x.place; if (k) by.set(k, (by.get(k) || 0) + 1); }
  const top = [...by].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${esc(k)} <b>${n}</b>`).join(' · ');
  return `${tn('hsTotal', list.length).replace('{n}', `<b>${num(list.length)}</b>`)}${top ? ` — ${t().hsTop} ${top}` : ''}`;
}

// Area safety ranks one state at a time: when the map moves into another state, rank that one.
// Run when the map moves, when the crime figures arrive, and on switching to the tab.
// Only a suburb within 50 km of the map's centre counts: Hobart must not pick a Victorian suburb.
function stateFromView() {
  if (!view || !follow || tab !== 'safety' || areaName || !stats?.suburbs) return false;
  const c = view.getCenter(), at = [c.lat, c.lng];
  let best = null, bd = Infinity;
  for (const x of stats.suburbs) { const p = areaCentre(x); if (!p) continue; const d = km(at, p); if (d < bd) { bd = d; best = x; } }
  if (!best || bd > 50 || !stats.states[best.state] || best.state === rankState) return false;
  rankState = best.state; return true;
}
// The part of the map the reader can see: inside the padding that the header, list panel and sheet cover.
function seenBounds() {
  const p = map.getPadding(), c = map.getCanvas(), w = c.clientWidth, h = c.clientHeight;
  if (w - p.left - p.right < 60 || h - p.top - p.bottom < 60) return map.getBounds();
  return new maplibregl.LngLatBounds(map.unproject([p.left, h - p.bottom]), map.unproject([w - p.right, p.top]));
}
let pickMove = 0; // when the state picker last moved the map
function onView() {
  if (selected) return; // moves made by opening or stepping through details must not shrink the list being stepped through
  const next = map.getZoom() >= 7 && !scope && !(areaName && tab === 'safety') ? seenBounds() : null;
  const key = (b) => (b ? b.toArray().flat().map((v) => v.toFixed(3)).join() : '');
  if (key(next) === key(view)) return;
  view = next;
  if (tab === 'wild') renderWild();
  stateFromView();
  if (!follow) return vbar();
  const f = focusKey(); // a redraw must not drop keyboard focus
  renderNews(); renderLive(); renderRoads(); renderSchools(); renderTravel(); applyTravelLayer(); renderWild(); applyWildLayer(); if (tab === 'safety' && !areaName) renderStats(); drawMarkers(); vbar(); requestAnimationFrame(watchThumbs);
  restoreFocus(f);
}
// Small bar under the title while the list follows the map, with a way out.
function vbar() {
  const el = $('vbar'); if (!el) return;
  el.hidden = !view;
  el.parentElement.classList.contains('mode-vbar') && (el.parentElement.hidden = !view);
  el.innerHTML = view ? (follow ? `${t().vOn} · <button data-vfollow="0">${t().vAll}</button>` : `<button data-vfollow="1">${t().vOnly}</button>`) : '';
}
// Cards open with Enter or Space as well as a click, so the lists work from the keyboard.
document.addEventListener('keydown', (e) => {
  if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.matches?.('article.card[tabindex]')) return;
  e.preventDefault(); e.target.click();
  if (selected) requestAnimationFrame(() => $('detail').focus({ preventScroll: true })); // keyboard users land in what they opened
});
// Wide list: the panel takes the whole screen and cards flow in columns, to read more at once.
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-wide]')) return;
  const on = document.body.classList.toggle('wide'); localStorage.setItem('wide', on ? '1' : '');
  render();
});
if (localStorage.getItem('wide') && innerWidth > 900) document.body.classList.add('wide');
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-vfollow]'); if (!b) return;
  follow = b.dataset.vfollow === '1';
  renderNews(); renderLive(); renderRoads(); renderSchools(); renderTravel(); applyTravelLayer(); renderWild(); applyWildLayer(); if (tab === 'safety' && !areaName) renderStats(); drawMarkers(); vbar();
});
// Data that arrives late re-renders the panel. Whatever had keyboard focus there (the list search, a chip,
// a card) gets it back, with the caret where it was, so typing and tabbing carry on.
function focusKey() {
  const a = document.activeElement;
  if (!a || a === document.body || !a.closest('.panel, .top')) return null;
  const data = [...a.attributes].filter((x) => x.name.startsWith('data-')).map((x) => `[${x.name}="${CSS.escape(x.value)}"]`).join('');
  // The same data attributes can appear twice (the scope bar's × and an empty list's "all of Australia"):
  // the enclosing block's class tells them apart.
  const box = a.parentElement?.closest('[class]');
  const scopeSel = box && box.classList[0] ? `.${CSS.escape(box.classList[0])} ` : '';
  const sel = a.id ? `#${CSS.escape(a.id)}` : data ? `${scopeSel}${a.tagName.toLowerCase()}${data}` : null;
  return sel && { a, sel, s: a.selectionStart, e: a.selectionEnd };
}
function restoreFocus(f) {
  if (!f || (f.a.isConnected && document.activeElement === f.a)) return;
  const n = document.querySelector(f.sel); if (!n) return;
  n.focus({ preventScroll: true });
  if (f.s != null) try { n.setSelectionRange(f.s, f.e); } catch { /* not a text field */ }
}
function render() {
  const f = focusKey();
  renderAll();
  restoreFocus(f);
}
function renderAll() {
  kw = kws[tab] || '';
  document.body.dataset.mode = ['travel', 'wild', 'fuel'].includes(mode()) ? mode() : 'safety';
  document.querySelectorAll('#modeseg [data-mode]').forEach((b) => { const on = b.dataset.mode === mode(); b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  const root = document.documentElement;
  root.lang = lang;
  setMeta();
  const sec = SECTIONS[tab];
  root.style.setProperty('--brand', sec.accent);
  root.style.setProperty('--brand-soft', sec.soft);
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t()[el.dataset.t]; });
  document.querySelectorAll('[data-tm]').forEach((el) => { el.textContent = t().mnav[el.dataset.tm]; });
  document.querySelectorAll('[data-href]').forEach((el) => { el.href = urlFor(el.dataset.href); });
  $('drivingLink').href = lang === 'zh-Hans' ? '/zh/driving/' : '/driving/'; // the card text comes from data-t
  $('azLink').href = lang === 'zh-Hans' ? '/zh/vic/' : '/vic/';
  $('helpLink').href = lang === 'zh-Hans' ? '/zh/help/' : '/help/';
  if ($('esq')) $('esq').placeholder = t().esFind;
  if ($('eatsafe')?.open) renderEatSafe();
  // The box's real width decides: the tabs beside it squeeze it on laptop screens too.
  const qw = $('q').clientWidth || innerWidth / 6;
  $('q').placeholder = kwTab() ? (qw < 130 ? t().searchTiny : t().searchAny) : qw < 130 ? t().searchTiny : qw < 230 ? t().searchShort : t().search;
  if (document.activeElement !== $('q')) $('q').value = kwTab() ? kws[tab] || '' : '';
  $('lang').innerHTML = Object.entries(LANGS).map(([k, v]) => `<button data-lang="${k}" class="${k === lang ? 'on' : ''}">${v.label}</button>`).join('');
  const urgent = news.live.filter((x) => (x.level === 'emergency' || x.level === 'watch') && inPick(x)).length;
  // Roads and Trains & buses share one tab ("Getting around"), switched inside the panel.
  const isOn = (k) => k === tab || (k === 'roads' && tab === 'transit');
  const tabBtn = (k) => `<button data-tab="${k === 'roads' && tab === 'transit' ? 'transit' : k}" class="${isOn(k) ? 'on' : ''}"${isOn(k) ? ' aria-current="page"' : ''} style="--a:${SECTIONS[k].accent}">
    ${k === 'live' && urgent ? '<span class="live-dot"></span>' : ''}${k === 'roads' ? t().tabs.move : t().tabs[k]}${k === 'roads' ? moveBadge() : tabBadge(k)}</button>`;
  // Area safety is the product; the other sections stay reachable from a More menu.
  const rest = Object.keys(SECTIONS).filter((k) => k !== 'transit' && k !== 'safety');
  const restOn = rest.some(isOn);
  $('tabs').innerHTML = tabBtn('safety'); void rest; void restOn;
  document.querySelectorAll('#mvseg [data-mv]').forEach((b) => { b.classList.toggle('on', b.dataset.mv === tab); b.setAttribute('aria-selected', b.dataset.mv === tab); });
  requestAnimationFrame(() => { const n = $('tabs'), on = n.querySelector('.on'); if (on && n.scrollWidth > n.clientWidth) n.scrollLeft = Math.max(0, on.offsetLeft - (n.clientWidth - on.offsetWidth) / 2); tabsFade(); });
  const rated = stats ? stats.suburbs.filter((x) => x.band).length : '…';
  const [h1, h2] = tab === 'travel' && tvView === 'use' ? [t().useTitle, ''] : t().hero[tab];
  const mapTab = tab === 'safety' || tab === 'travel' || tab === 'wild';
  $('hero').innerHTML = `${mapTab ? '' : `<button class="share-btn" data-share>${t().share}</button>`}<button class="wide-btn" data-wide aria-pressed="${document.body.classList.contains('wide')}">${document.body.classList.contains('wide') ? t().wideOff : t().wideOn}</button>${mapTab ? '' : `<h2>${h1}</h2>`}${tab === 'safety' || tab === 'wild' ? (scope ? scopeBar() : '') : `${kSearch()}${scope ? scopeBar() : ''}`}${mapTab || tab === 'schools' ? '' : placesStrip()}${mapTab ? '' : heroStrip()}`;
  // On the two map modes the "only what's on the map" line sits under the mode switch, next to the list it filters.
  $('vslot').innerHTML = mapTab ? '<p class="hs-dg mode-vbar"><span class="vbar" id="vbar" hidden></span></p>' : '';
  $('hero').hidden = mapTab && !scope;
  vbar();
  const st = $('state').value || pendingSt;
  $('state').innerHTML = `<option value="">${narrow() ? t().allShort : t().allStates}</option>` + ['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'ACT', 'NT'].map((s) => `<option value="${s}">${stName(s)}${lacks(tab, s) ? ` · ${t().noDataShort}` : ''}</option>`).join('');
  $('state').value = st;
  $('near').classList.toggle('on', !!here);
  $('tabs').querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  for (const k of Object.keys(SECTIONS)) if (k !== 'transit') $(`tab-${k}`).hidden = k !== (tab === 'transit' ? 'roads' : tab);
  document.querySelector('#tab-roads .intro').textContent = tab === 'transit' ? t().transitIntro : t().roadIntro;
  $('area').hidden = false; // with no place open it holds the start card $('stats').hidden = !!areaName || cmpOpen; $('statsIntro').hidden = !!areaName || cmpOpen;
  $('srcs').innerHTML = sourcesHtml();
  requestAnimationFrame(watchThumbs);
  if (pendingSt && $('state').value === pendingSt) pendingSt = '';
  // Only the open tab's list is drawn: the hidden ones are drawn when their tab opens (the tab click renders again).
  const on = tab === 'transit' ? 'roads' : tab;
  renderLegend();
  if (on === 'news') renderNews();
  if (on === 'live') renderLive(); else applyHot();
  if (on === 'roads') renderRoads();
  if (on === 'schools') renderSchools();
  applySchoolLayer();
  if (on === 'travel') renderTravel();
  applyTravelLayer();
  if (on === 'wild') renderWild();
  applyWildLayer();
  if (on === 'safety') { renderArea(); renderStats(); }
  drawMarkers(); applyLayers(); applyHazards(); applyExtraLayers(); renderLayers(); drawLink();
}

// Where every layer comes from and what it covers, grouped; feeds that failed on the last run are named.
// ---------- sources page (/sources) ----------
// Every source with what we take, its licence and how the last update went: shows where each item comes from.
const LIC = { cc: 'CC BY 4.0', gov: 'gov', link: 'link', yt: 'yt', odbl: 'ODbL' };
// A source card. The tile is our own monogram (initials + group colour), not the organisation's logo:
// their logos and coats of arms are trademarks and could suggest an endorsement we do not have.
const SP_C = { police: '#2f4bd6', emergency: '#e8590c', media: '#c2255c', video: '#e03131', roads: '#0c8599', env: '#2b8a3e', crime: '#5f3dc4', living: '#0b7a75', school: '#7048e8', map: '#495057' };
let spGroup = 'police';
const mono = (name) => name.replace(/\(.*?\)|·.*$/g, '').split(/[\s/-]+/).filter((w) => /^[A-Z0-9]/.test(w) && !/^(of|and|the|via)$/i.test(w)).slice(0, 3).map((w) => /^[A-Z]{2,5}$/.test(w) ? w : w[0]).join('').slice(0, 4) || name.slice(0, 2);
function srcRow(name, what, lic, st, href) {
  const ok = st == null ? null : st.ok;
  const status = ok == null ? '' : ok ? `<span class="sr-st ok" title="${t().srcOk}"><i></i>${st.n != null ? num(st.n) : t().srcOk}</span>` : `<span class="sr-st bad"${st.last ? ` title="${esc(t().srcLast.replace('{t}', rel(st.last)))}"` : ''}><i></i>${t().srcFail}${st.n ? ` · ${num(st.n)}` : ''}</span>`;
  return `<a class="sr" ${href ? `href="${esc(href)}" target="_blank" rel="noopener"` : ''}>
    <span class="sr-mono" aria-hidden="true">${esc(mono(name))}</span>
    <span class="sr-main"><b>${esc(name)}</b><small>${what}</small></span>
    <span class="sr-side"><em>${t().lic[lic] || lic}</em>${status}</span></a>`;
}
const srcCount = (html) => (html.match(/class="sr"/g) || []).length;
// Every source row, grouped; the Sources page draws them and the list's "where the data comes from" link counts them.
function sourceGroups() {
  const g = t().srcGroups, W = t().srcWhat;
  spGroup = 'police';
  const pol = news.sources.map((x) => { const st = news.status.find((s) => s.state === x.state && !s.live); return srcRow(x.name, x.feed ? W.police : W.policeLink, x.feed ? 'gov' : 'linkonly', x.feed ? (st && { ok: st.ok, n: st.count }) : null, x.news); }).join('');
  // Only emergency feeds whose terms allow republishing (checked Dec 2026); VicEmergency, Emergency WA, TasALERT
  // and ACT ESA don't grant it clearly, and BoM's FTP warnings are for personal use only.
  const LIVE_SRC = { NSW: ['NSW Rural Fire Service', 'https://www.rfs.nsw.gov.au'], QLD: ['Queensland Fire Department', 'https://www.fire.qld.gov.au'] };
  spGroup = 'emergency';
  const emg = Object.entries(LIVE_SRC).map(([st, [n, h]]) => { const s = news.status.find((x) => x.state === st && x.live); return srcRow(n, W.live, 'gov', s && { ok: s.ok, n: s.count }, h); }).join('');
  const feeds = media.feeds || [], mst = media.status || [];
  const one = (f) => { const ss = mst.filter((x) => x.outlet === f.outlet); return ss.length ? { ok: ss.some((x) => x.ok), n: ss.reduce((a, x) => a + (x.kept || 0), 0) } : null; };
  const uniq = (arr) => [...new Map(arr.map((f) => [f.outlet, f])).values()];
  const ls = (n) => { const s = news.status.find((x) => x.name === n); return s && { ok: s.ok, n: s.count }; };
  const ACSC = 'Australian Cyber Security Centre', FSANZ = 'Food Standards Australia New Zealand';
  const natl = [['Geoscience Australia (earthquakes)', W.quake, 'cc', ls('Geoscience Australia earthquakes'), 'https://earthquakes.ga.gov.au'],
    [ACSC, W.cyber, 'cc', feeds.some((f) => f.outlet === ACSC) ? one(feeds.find((f) => f.outlet === ACSC)) : null, 'https://www.cyber.gov.au/about-us/view-all-content/alerts-and-advisories'],
    [FSANZ, W.recall, 'cc', feeds.some((f) => f.outlet === FSANZ) ? one(feeds.find((f) => f.outlet === FSANZ)) : null, 'https://www.foodstandards.gov.au/food-recalls']].map((r) => srcRow(...r)).join('');
  // Feeds with a `group` (the ABC's regional stations) share one row: how many work, and the stories they gave.
  const grouped = new Map();
  for (const f of feeds) if (f.group) { if (!grouped.has(f.group)) grouped.set(f.group, []); grouped.get(f.group).push(f); }
  const groupRows = [...grouped].map(([name, fs]) => {
    const ss = fs.map(one).filter(Boolean);
    const st = ss.length ? { ok: ss.some((x) => x.ok), n: ss.reduce((a, x) => a + (x.n || 0), 0) } : null;
    return srcRow(`${name} (${fs.length})`, t().srcWhatGroup.replace('{s}', [...new Set(fs.map((f) => f.state).filter(Boolean))].map(stName).join(t().listSep)), 'link', st, fs[0].home);
  }).join('');
  const med = uniq(feeds.filter((f) => !/youtube/.test(f.home || '') && f.outlet !== ACSC && f.outlet !== FSANZ && !f.group)).map((f) => srcRow(f.outlet + (f.lang !== 'en' ? ` · ${t().langNames[f.lang] || f.lang}` : ''), W.media, 'link', one(f), f.home)).join('') + groupRows;
  spGroup = 'video';
  const vid = uniq(feeds.filter((f) => /youtube/.test(f.home || ''))).map((f) => srcRow(f.outlet, W.video, 'yt', one(f), f.home)).join('');
  const rs = (n) => { const s = (roads.status || []).find((x) => x.name === n); return s && { ok: s.ok, n: s.n, last: s.last }; };
  spGroup = 'roads';
  const road = [['TransLink', W.transit, 'cc', rs('TransLink'), 'https://translink.com.au'],
    ['Main Roads WA', W.roads, 'cc', rs('Main Roads WA'), 'https://www.mainroads.wa.gov.au/travelmap/'], ['SA Outback Road Warnings', W.outback, 'cc', rs('SA Outback Road Warnings'), 'https://www.dit.sa.gov.au/outbackroads'],
    ['Adelaide Metro', W.transit, 'cc', rs('Adelaide Metro'), 'https://www.adelaidemetro.com.au'],
    ['Transport for NSW', W.cams, 'cc', null, 'https://opendata.transport.nsw.gov.au']].map((r) => srcRow(...r)).join('');
  const as = (n) => { const s = (air?.status || []).find((x) => x.name === n); return s && { ok: s.ok, n: s.n }; };
  spGroup = 'env';
  const env = [['Digital Earth Australia Hotspots', W.hot, 'cc', hot ? { ok: true, n: hot.points?.length } : null, 'https://hotspots.dea.ga.gov.au'], ['NSW Air Quality', W.air, 'cc', as('NSW'), 'https://www.airquality.nsw.gov.au'],
    ['Queensland air monitoring', W.air, 'cc', as('QLD'), 'https://www.data.qld.gov.au'], ['ACT Health air quality', W.air, 'cc', as('ACT'), 'https://www.data.act.gov.au'],
    ['Beachwatch NSW', W.beach, 'cc', beaches ? { ok: true, n: beaches.items.length } : null, 'https://www.beachwatch.nsw.gov.au'],
    ['NSW Planning (bushfire & flood maps)', W.hz, 'cc', null, 'https://www.planning.nsw.gov.au'], ['Vicmap (bushfire & flood maps)', W.hz, 'cc', null, 'https://www.land.vic.gov.au']].map((r) => srcRow(...r)).join('');
  const crime = [['BOCSAR (NSW)', 'https://www.bocsar.nsw.gov.au'], ['Crime Statistics Agency (VIC)', 'https://www.crimestatistics.vic.gov.au'], ['Queensland Police Service', 'https://www.police.qld.gov.au/maps-and-statistics'],
    ['SA Police via data.sa.gov.au', 'https://data.sa.gov.au'], ['ACT Policing', 'https://www.police.act.gov.au'], ['NT Police via data.nt.gov.au', 'https://data.nt.gov.au'], ['ABS (population)', 'https://www.abs.gov.au', W.pop]].map(([n, h, w]) => srcRow(n, w || W.crime, 'cc', null, h)).join('');
  spGroup = 'school';
  const school = [['NSW Department of Education', 'https://data.nsw.gov.au', W.school], ['Victorian Department of Education', 'https://www.education.vic.gov.au', W.school], ['Queensland Department of Education', 'https://www.data.qld.gov.au', W.school]].map(([n, h, w]) => srcRow(n, w, 'cc', null, h)).join('');
  spGroup = 'living';
  const living = [['NSW Rural Fire Service (fire danger ratings)', W.fd, 'cc', null, 'https://www.rfs.nsw.gov.au/fire-information/fdr-and-tobans'],
    ['AIHW MyHospitals', W.ed, 'cc', null, 'https://www.aihw.gov.au/myhospitals'],
    ['NSW Department of Communities and Justice', W.rent, 'cc', null, 'https://dcj.nsw.gov.au/about-us/families-and-communities-statistics/housing-rent-and-sales/rent-and-sales-report.html'],
    ['Homes Victoria', W.rent, 'cc', null, 'https://discover.data.vic.gov.au/dataset/rental-report-quarterly-moving-annual-rents-by-suburb-and-town'],
    ['SA Housing Trust', W.rent, 'cc', null, 'https://data.sa.gov.au/data/dataset/private-rent-report'],
    ['ABS Census 2021', W.census, 'cc', null, 'https://www.abs.gov.au/census'],
    ['National Public Toilet Map', W.wc, 'cc', null, 'https://toiletmap.gov.au/'],
    ['Brisbane City Council (Eat Safe)', W.eat, 'cc', null, 'https://data.brisbane.qld.gov.au/explore/dataset/food-safety-permits/'],
    ['Open-Meteo', W.wx, 'cc', null, 'https://open-meteo.com/']].map((r) => srcRow(...r)).join('');
  spGroup = 'map';
  const mapS = [['OpenStreetMap', W.map, 'odbl', null, 'https://www.openstreetmap.org/copyright'], ['OpenFreeMap', W.tiles, 'odbl', null, 'https://openfreemap.org'], ['Natural Earth', W.outline, 'gov', null, 'https://www.naturalearthdata.com']].map((r) => srcRow(...r)).join('');
  const groups = [['police', g.police, pol, t().srcPoliceNote], ['emergency', g.emergency, emg + natl], ['media', g.media, med, t().srcMediaNote], ['video', g.video, vid, t().srcVideoNote],
    ['roads', g.roads, road, t().srcRoadsNote], ['env', g.env, env], ['crime', g.crime, crime], ['living', g.living, living], ['school', t().spSchools, school, t().schoolNote], ['map', g.map, mapS]].filter((x) => x[2]);
  return { groups, LIVE_SRC };
}
// Source history from scripts/health.mjs, loaded the first time the Sources page opens.
let health;
const STALLED_DAYS = 14;
function stalledNames() {
  const out = [];
  for (const [k, v] of Object.entries(health?.sources || {})) {
    if (v.ok || !v.since || Date.now() - Date.parse(v.since) < STALLED_DAYS * 864e5) continue;
    const [file, ...rest] = k.split(':'), n = rest.join(':'), st = n.split(' ')[0];
    out.push(file === 'news' && HOT_STATES.includes(st) ? `${stName(st)} · ${n.endsWith(' live') ? t().srcGroups.emergency : t().srcGroups.police}` : file === 'air' ? `${t().lay.air} ${n}` : n);
  }
  return out;
}
// Victoria's sources, grouped the way the suburb page reads. Dates come from /suburbs/sources.json where we hold them.
const VSRC = [
  ['safety', 'csa-vic', 'Crime Statistics Agency Victoria', { en: 'Recorded criminal incidents by suburb, ten years, by offence type', zh: '各区警方记录的刑事案件，十年，按类型' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/criminal-incident'],
  ['safety', 'vic-crash', 'Victoria Road Crash Data (Department of Transport and Planning)', { en: 'Crashes where someone was killed or seriously injured, with location and year', zh: '有人死亡或重伤的车祸，含位置和年份' }, 'CC BY 4.0', 'https://opendata.transport.vic.gov.au/dataset/bb77800e-1857-4edc-bf9e-e188437a1c8e'],
  ['living', 'lcv-liquor', 'Liquor Control Victoria: current licences by location', { en: 'Bottle shops, pubs, bars, clubs, late-night and restaurant licences per suburb, monthly', zh: '各区酒铺、酒吧、俱乐部、深夜营业和餐厅酒牌，每月更新' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/victorian-liquor-licences-by-location'],
  ['living', 'vgccc-density', 'VGCCC poker machine density and expenditure by council', { en: 'Money lost per adult and machines per 1,000 adults in each council, yearly', zh: '各 council 成年人人均老虎机亏损和每千人机器数，每年更新' }, 'CC BY 4.0', 'https://www.vgccc.vic.gov.au/for-community/gambling-victoria/gambling-data'],
  ['living', 'servo-saver', 'Service Victoria: Servo Saver (Fair Fuel Open Data API)', { en: 'Petrol, diesel and LPG prices at every Victorian service station, about 24 hours old (Fuel prices, home map, My place, suburb pages). © State of Victoria accessed via the Victorian Government Service Victoria Platform', zh: '维州每个加油站的汽油、柴油和 LPG 价格，大约是 24 小时前的（油价、主页地图、我家、各区页面）。© State of Victoria accessed via the Victorian Government Service Victoria Platform' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/servo-saver-public-api'],
  ['living', 'hv-rents-lga', 'Homes Victoria Rental Report: quarterly median rents by council', { en: 'Median weekly rent on new leases in each council, by home type', zh: '各 council 按房型的新签租约每周租金中位数' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/rental-report-quarterly-quarterly-median-rents-by-lga'],
  ['living', 'hv-affordable-lga', 'Homes Victoria Rental Report: affordable lettings by council', { en: 'Share of new leases a lower-income household could afford, by council', zh: '各 council 低收入家庭租得起的新租约比例' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/rental-report-quarterly-affordable-rental-dwellings-by-lga'],
  ['living', 'epa-waste-lga', 'EPA Victoria local government waste data', { en: 'Bin services and how much kerbside waste each council recycles', zh: '各 council 的垃圾桶服务和路边垃圾回收比例' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/victorian-local-government-waste-data-dashboard'],
  ['living', 'casey-places', 'City of Casey: dog-friendly spaces, libraries and kindergartens', { en: 'Dog-friendly spaces, library branches and kindergartens in Casey', zh: 'Casey 的狗友好区域、图书馆和幼儿园' }, 'CC BY 3.0 AU', 'https://data.casey.vic.gov.au/explore/dataset/dog-friendly-spaces/'],
  ['living', 'ballarat-places', 'City of Ballarat: dog off-leash areas, playgrounds and early learning centres', { en: 'Off-leash areas, council playgrounds and early learning centres in Ballarat', zh: 'Ballarat 的狗可不牵绳区域、council 游乐场和早教中心' }, 'CC BY 3.0 AU', 'https://data.ballarat.vic.gov.au/explore/dataset/ballaratplaygrounds/'],
  ['living', 'bendigo-news', 'City of Greater Bendigo news feed', { en: 'Council news headlines, each linking to the council\'s site', zh: 'Council 新闻标题，点开到 council 网站' }, 'Headlines and links only', 'https://www.bendigo.vic.gov.au/about-us/news-and-media'],
  ['living', 'casey-bins', 'City of Casey: waste collection areas', { en: 'Bin collection day and fortnight for each Casey suburb', zh: 'Casey 各区的收垃圾日和隔周安排' }, 'CC BY 3.0 AU', 'https://data.casey.vic.gov.au/explore/dataset/waste-collection-area/'],
  ['living', 'ballarat-bins', 'City of Ballarat: waste collection days', { en: 'Next bin dates for a Ballarat address, looked up live', zh: '按 Ballarat 地址实时查询下一次收垃圾日期' }, 'CC BY 3.0', 'https://data.ballarat.vic.gov.au/explore/dataset/waste-collection-days/'],
  ['hazards', 'epa-psr', 'EPA Victoria Priority Sites Register', { en: 'Polluted land where EPA has issued a notice to manage or clean it up', zh: 'EPA 因污染发出管理或清理通知的地块' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/epa-victoria-priority-sites-register-psr-location-points'],
  ['hazards', 'gbif-wildlife', 'GBIF occurrence records (incl. Victorian Biodiversity Atlas, DEECA)', { en: 'Animals recorded within 3 km of each suburb since 2021, and the wildlife map; CC0 and CC BY records only, no eBird, threatened species not listed', zh: '2021 年以来每个区 3 公里内记录到的动物，以及野生动物地图；只用 CC0 和 CC BY 记录，不含 eBird，不列受威胁物种' }, 'CC0 / CC BY 4.0', 'https://www.gbif.org/'],
  ['hazards', 'wiki-wildlife', 'Wikimedia Commons, Wikipedia and Wikidata', { en: 'Animal photos (author and licence shown on each; public domain, CC0, CC BY or CC BY-SA only) and the two-sentence introductions, linked to each article', zh: '动物照片（每张标明作者和授权，只用公有领域、CC0、CC BY、CC BY-SA）和两句话的介绍，每段都链接到原文' }, 'CC BY-SA 4.0 (text); per photo', 'https://commons.wikimedia.org/'],
  ['hazards', 'epa-beach', 'EPA Victoria Beach Report sample results', { en: 'Enterococci at 36 Port Phillip Bay beaches, sampled about weekly September to May, against the swimming standard', zh: '墨尔本湾 36 个海滩的肠球菌检测，每年 9 月到 5 月约每周一次，对照游泳标准' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/beach-report-enterococci-data'],
  ['hazards', 'vic-bpa', 'Designated Bushfire Prone Areas (Vicmap)', { en: 'Whether the suburb centre is in a bushfire prone area', zh: '区中心是否在山火易发区' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/designated-bushfire-prone-area-bpa'],
  ['hazards', 'vicmap-planning', 'Vicmap Planning: overlays and zones', { en: 'Flood, aircraft noise, landslip, heritage and bushfire management overlays', zh: '洪水、机场噪音、滑坡、遗产保护和山火管理管控' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/vicmap-planning-planning-scheme-overlay-polygon'],
  ['living', 'dffh-rental-report', 'Homes Victoria Rental Report', { en: 'Median rent of new leases by suburb and home type', zh: '各区新租约的租金中位数，按房型' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/rental-report-quarterly-moving-annual-rents-by-suburb-and-town'],
  ['living', 'vic-school-zones', 'Victorian Government School Zones, Department of Education', { en: 'Primary and secondary school zones at the suburb centre', zh: '区中心所在的小学和中学学区' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/victorian-government-school-zones-2027'],
  ['living', 'aihw-myhospitals', 'AIHW MyHospitals', { en: 'Nearest emergency department and how long patients stay', zh: '最近的急诊和病人停留时间' }, 'CC BY 4.0', 'https://www.aihw.gov.au/myhospitals'],
  ['living', 'abs-census-2021', 'ABS Census 2021, SEIFA, suburb boundaries', { en: 'Population, age, languages, renting, suburb outlines', zh: '人口、年龄、语言、租房比例、区界' }, 'CC BY 4.0', 'https://www.abs.gov.au/census/find-census-data'],
  ['safety', '', 'Plan Melbourne 2017–2050 and Victoria Planning Provisions clause 11.01', { en: 'Which suburbs hold a major activity centre (Central City, metropolitan activity centres, major regional cities); ranked apart', zh: '哪些区含大都会商业中心（中央城区、大都会商业中心、主要地区城市），排名时另列' }, { en: 'Names from a public plan, linked', zh: '公开规划文件里的名单，附链接' }, 'https://www.planning.vic.gov.au/__data/assets/pdf_file/0027/628416/plan-melbourne-outcome-1.pdf'],
  ['living', '', 'Department of Education: School Locations', { en: 'Every open school with sector, type and position, for the school pages and nearest-school distances', zh: '所有在办学校的类型和位置，用于学校页面和最近学校的距离' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/school-locations-2026'],
  ['extra', '', 'vic.gov.au: school term dates', { en: 'School holiday dates, for the busy-days line and travel pages', zh: '学校假期日期，用于"人多"提醒和旅行页面' }, 'CC BY 4.0', 'https://www.vic.gov.au/school-term-dates-and-holidays-victoria'],
  ['extra', '', 'Business Victoria: Victorian public holidays', { en: 'Public holiday dates, for the busy-days line and travel pages', zh: '公众假期日期，用于"人多"提醒和旅行页面' }, { en: 'Dates only (facts), linked', zh: '只用日期（事实），附链接' }, 'https://business.vic.gov.au/business-information/public-holidays'],
  ['living', '', 'CFA: Total Fire Bans and Fire Danger Ratings forecast', { en: 'Fire danger rating and Total Fire Ban days for your fire district (My place), as CFA publishes them', zh: '你家所在火险区的山火危险等级和全面禁火日（我家这周），按 CFA 原文显示' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/cfa-data-feeds-for-incidents-total-fire-bans-fire-danger-ratings-and-latest-news'],
  ['living', '', 'Vicmap Admin: CFA Total Fire Ban districts', { en: 'Which fire district your home is in (My place)', zh: '你家属于哪个火险区（我家这周）' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/vicmap-admin-country-fire-authority-cfa-total-fire-ban-district-polygon'],
  ['living', '', 'EPA Victoria Environment Monitoring API', { en: 'Measured fine-particle air pollution (PM2.5) at the nearest EPA station, with EPA\'s health advice (My place)', zh: '最近的 EPA 监测站实测的细颗粒物（PM2.5）和 EPA 的健康建议（我家这周）' }, 'CC BY 4.0', 'https://discover.data.vic.gov.au/dataset/environment-monitoring-api'],
  ['living', '', 'Transport Victoria Open Data: VicTraffic, service alerts and trip updates', { en: 'Road closures, crashes and hazards, and train and tram disruptions, near you (My place, suburb pages, road map); how often every train line, tram and bus route runs on time (How on time, My place), how they are running right now (My place), and every train and tram disruption with the stations it covers (Trains and trams)', zh: '你附近的封路、车祸、道路危险，以及火车电车停运（我家这周、区页面、道路地图）；每条火车线、电车和公交线路的准点率（准点率页、我家这周），现在的运行情况（我家这周），以及每一条火车电车停运和受影响的车站（火车电车页）' }, 'CC BY 4.0', 'https://opendata.transport.vic.gov.au/'],
  ['living', '', 'Public Transport Victoria: GTFS Schedule', { en: 'Train, tram and bus stops, routes, how often they run through the week, last services, step-free tram stops, and door-to-door commute times (suburb pages, commute map, compare, My place); each train line\'s stations in order and its track (Trains and trams)', zh: '火车、电车、公交的站点、线路、一周里的班次、末班车、无台阶电车站，以及门到门通勤时间（区页面、通勤地图、对比、我家这周）；每条火车线按顺序的车站和线路走向（火车电车页）' }, 'CC BY 4.0', 'https://opendata.transport.vic.gov.au/dataset/gtfs-schedule'],
  ['map', '', 'OpenStreetMap Nominatim', { en: 'Turns an address you type into a map point, only when you press search', zh: '把你输入的地址变成地图上的点，只在你按搜索时使用' }, 'ODbL', 'https://nominatim.org'],
  ['map', '', 'OpenStreetMap contributors, OpenFreeMap tiles', { en: 'The base map', zh: '底图' }, 'ODbL', 'https://www.openstreetmap.org/copyright'],
  ['map', '', 'OpenStreetMap road network, routed with OSRM', { en: 'Driving and cycling times on the commute map; libraries and pools for hot days on My place', zh: '通勤地图上的开车、骑车时间；“我家这周”里热天可以去的图书馆和游泳馆' }, 'ODbL', 'https://www.openstreetmap.org/copyright'],
  ['map', '', 'Wikimedia Commons', { en: 'Suburb photos; author and licence shown on each photo', zh: '各区照片；作者和授权标在每张照片旁' }, 'CC BY / BY-SA / CC0', 'https://commons.wikimedia.org'],
  ['extra', '', 'National Public Toilet Map', { en: 'Public toilets near the suburb', zh: '附近的公共厕所' }, 'CC BY 3.0 AU', 'https://data.gov.au'],
  ['extra', '', 'Geoscience Australia: satellite hotspots and earthquakes', { en: 'Fire hotspots and recent earthquakes', zh: '卫星火点和近期地震' }, 'CC BY 4.0', 'https://www.ga.gov.au'],
  ['extra', '', 'Open-Meteo', { en: 'Weather, UV and air-quality (PM2.5) forecast, including at your home on My place this week; the weekend forecast for travel destinations', zh: '天气、紫外线和空气质量（PM2.5）预报，包括“我家这周”里你家的预报；旅行目的地的周末天气预报' }, 'CC BY 4.0', 'https://open-meteo.com'],
];
let vSources;
function renderSourcesPage() {
  if (vSources === undefined) { vSources = null; getData('/suburbs/sources.json').then((d) => { vSources = d || {}; if (page === 'sources') renderSourcesPage(); }); }
  const V = t().vs, zh = lang === 'zh-Hans';
  const groups = Object.keys(V.groups).map((k) => [k, VSRC.filter((x) => x[0] === k)]);
  const subs = stats?.suburbs.length || 2617;
  const val = { sources: VSRC.length, suburbs: num(subs), open: '100%', upd: vSources ? rel(Object.values(vSources).map((x) => x.updated).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort().at(-1) || new Date().toISOString()) : '…' };
  $('srcpage').innerHTML = `<div class="sp-in vp-page">
    <button class="sp-close icon-btn" data-sp-close aria-label="${t().close}">✕</button>
    <header class="vp-hero vp-hero-src"><img class="vp-mosaic" src="/vic-poly.svg" alt=""><p class="sp-eyebrow">${t().title}</p><h2 id="srcpage-h">${V.title}</h2><p class="sp-lead">${V.lead}</p>
      <dl class="vp-stats">${V.stats.map(([k, l]) => `<div><dd>${val[k]}</dd><dt>${l}</dt></div>`).join('')}</dl>
      <ul class="vp-rules">${V.rules.map((r) => `<li>${r}</li>`).join('')}</ul><p><a href="${zh ? '/zh' : ''}/corrections/">${esc(t().cx.link)} →</a></p></header>
    <section class="vp-from"><h3>${V.from}</h3><ul>${[...new Set(VSRC.filter((x) => x[1]).map((x) => x[2].split(/[,(:]/)[0].trim()))].map((n) => `<li>${esc(n)}</li>`).join('')}</ul></section>
    <section class="vp-how"><h3>${V.howH}</h3><ol>${V.how.map(([h, p]) => `<li><b>${h}</b><p>${p}</p></li>`).join('')}</ol></section>
    <div class="vp-filter" role="search"><div class="vp-chips" role="group" aria-label="${esc(V.filterLab)}"><button type="button" data-vp-g="" aria-pressed="true">${esc(V.all)} <small>${VSRC.length}</small></button>${groups.map(([k, list]) => `<button type="button" data-vp-g="${k}" aria-pressed="false">${esc(V.groups[k])} <small>${list.length}</small></button>`).join('')}</div><input type="search" id="vp-q" placeholder="${esc(V.searchPh)}" aria-label="${esc(V.searchPh)}"></div><p class="vp-none mut" hidden>${esc(V.none)}</p>
    ${groups.map(([k, list]) => `<section class="vp-group" id="sp-${k}" data-g="${k}"><h3>${V.groups[k]}</h3><div class="vp-cards">${list.map(([, id, name, use, lic, url]) => `<a class="vp-card" href="${esc(url)}" target="_blank" rel="noopener">
      <b>${esc(name)}</b><p>${esc(zh ? use.zh : use.en)}</p>
      <div class="vp-meta"><span>${esc(typeof lic === 'object' ? (zh ? lic.zh : lic.en) : lic)}</span>${id && vSources?.[id]?.updated ? `<span>${V.upd} ${esc(zh ? zhPeriod(vSources[id].updated) : vSources[id].updated)}</span>` : ''}<em>${V.open} ↗</em></div></a>`).join('')}</div></section>`).join('')}
    <p class="sp-foot">${V.foot}</p>
  </div>`;
}
// Sources page: a category and a word narrow the cards; a section with no card left hides.
let vpG = '';
function vpFilter() {
  const q = ($('vp-q')?.value || '').trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll('.vp-group').forEach((s) => {
    let n = 0;
    s.querySelectorAll('.vp-card').forEach((c) => { const ok = (!vpG || s.dataset.g === vpG) && (!q || c.textContent.toLowerCase().includes(q)); c.hidden = !ok; if (ok) n++; });
    s.hidden = !n; shown += n;
  });
  const none = document.querySelector('.vp-none'); if (none) none.hidden = shown > 0;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-vp-g]');
  if (!b) return;
  vpG = b.dataset.vpG;
  document.querySelectorAll('[data-vp-g]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  vpFilter();
});
document.addEventListener('input', (e) => { if (e.target.id === 'vp-q') vpFilter(); });
// Where partners reach us: a mailto: or form URL. Empty hides the button until the owner sets one.
const SP_CONTACT = '';
// ---------- about page (/about) ----------
// Where partners and readers reach us. Fill in when ready; an empty value hides that option.
document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (f.id !== 'abForm') return;
  e.preventDefault();
  const A = t().ab, out = f.querySelector('.ab-sent'), btn = f.querySelector('button[type=submit]');
  if (!f.message.value.trim()) { f.message.focus(); return; }
  btn.disabled = true;
  try {
    await sendContact(f);
    f.reset(); out.textContent = A.fSent; out.className = 'ab-sent';
  } catch {
    out.innerHTML = `${A.fFail} <a href="${contactUrl()}" target="_blank" rel="noopener">${A.fOpen}</a>`; out.className = 'ab-sent err';
  }
  out.hidden = false; btn.disabled = false;
});
// About has three pages: about (the map's own page), updates and notes from the maker (built pages).
function aboutTabs(on) {
  const z = lang === 'zh-Hans', b = z ? '/zh' : '';
  const it = [['about', z ? '关于' : 'About', `${b}/about/`], ['updates', z ? '更新记录' : 'Updates', `${b}/updates/`], ['notes', z ? '作者的话' : 'From the maker', `${b}/notes/`]];
  return `<nav class="ab-tabs" aria-label="${z ? '关于' : 'About'}">${it.map(([k, l, h]) => `<a href="${h}" data-ab-sub="${k}"${k === on ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
}
let abSub = 'about', upd = null, updLoading = null;
// Updates and From the maker: the about page's frame and cards, filled from /updates.json (content/updates.json).
function renderAboutSub() {
  const z = lang === 'zh-Hans', L = z ? 'zh' : 'en';
  if (!upd) updLoading ??= fetch('/updates.json').then((r) => r.json()).then((d) => { upd = d; if (page === 'about') renderAbout(); }).catch(() => { updLoading = null; });
  const notes = abSub === 'notes';
  const head = notes ? [z ? '作者的话' : 'From the maker', z ? '做这个网站的人写给大家的话。' : 'Notes from the person who makes the site.'] : [z ? '更新记录' : 'Updates', z ? '网站每个版本改了什么。' : 'What changed in each version of the site.'];
  const body = !upd ? skeleton(4) : notes
    ? (upd.notes || []).map((n) => `<aside class="ab-note"><h3>${esc(n.title[L])}</h3>${n.body[L].map((x) => `<p>${esc(x)}</p>`).join('')}</aside>`).join('')
    : (upd.releases || []).map((r) => `<section class="ab-why"><h3>${esc(z ? `版本 ${r.version}` : `Version ${r.version}`)}</h3><ul class="ab-rel">${r.points.map((x) => `<li>${esc(x[L])}</li>`).join('')}</ul></section>`).join('');
  $('aboutpage').innerHTML = `<div class="sp-in ab-in vp-page ab-sub">
    <button class="sp-close icon-btn" data-ab-close aria-label="${t().close}">✕</button>
    ${aboutTabs(abSub)}
    <header class="ab-hero2 ab-hero-s"><div class="ab-mid"><p class="sp-eyebrow">${t().title}</p><h2 id="aboutpage-h">${esc(head[0])}</h2><p class="sp-lead">${esc(head[1])}</p></div></header>
    ${body}
  </div>`;
}
function renderAbout() {
  if (abSub !== 'about') return renderAboutSub();
  const A = t().ab;
  const issue = CONTACT.issues && `<a class="ab-alt" href="https://github.com/${esc(CONTACT.issues)}/issues/new" target="_blank" rel="noopener">${A.issueBtn}</a>`;
  const cform = `<form class="ab-form" id="abForm">
      <fieldset><legend>${A.fTopic}</legend>${A.fTopics.map((x, i) => `<label class="ab-chip"><input type="radio" name="topic" value="${i}"${i ? '' : ' checked'}><span>${x}</span></label>`).join('')}</fieldset>
      <label>${A.fMsg}<textarea name="message" required maxlength="4000" rows="5"></textarea></label>
      <label>${A.fEmail}<input type="email" name="email" maxlength="200" autocomplete="email"></label>
      <p class="ab-fine">${A.fPrivacy}</p>
      <div class="ab-ways"><button class="btn" type="submit">${A.formBtn}</button>${issue || ''}<a class="ab-alt" href="${contactUrl()}" target="_blank" rel="noopener">${A.fOpen}</a></div>
      <p class="ab-sent" role="status" hidden></p></form>`;
  // Floating cards around the title: real items from the site right now (a story, a warning, an area, a road).
  const card = (dot, label, text, sub) => `<span class="abf-l"><i style="background:${dot}"></i>${label}</span><b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
  const n0 = media.items.find((x) => x.place && x.lang === 'en' && !x.video);
  const l0 = news.live.find((x) => x.level === 'watch' || x.level === 'emergency') || news.live[0];
  // Re-render for the stats card, but never wipe a message someone is typing.
  if (!stats) loadStats().then(() => page === 'about' && !$('abForm')?.message.value && renderAbout());
  const a0 = stats?.suburbs.filter((x) => x.band && x.pop > 20000).sort((x, y) => y.pop - x.pop)[0];
  const r0 = roads.items.find((x) => x.type === 'incident' || x.type === 'closure') || roads.items[0];
  const floats = [
    n0 && card('var(--c-violence)', t().tabs.news, title(n0), [n0.place, stName(n0.state)].filter(Boolean).join(', ')),
    a0 && card('var(--b3)', t().tabs.safety, a0.name, `${stName(a0.state)} · ${t().residents.replace('{n}', num(a0.pop))}`),
    l0 && card('#e8590c', t().tabs.live, title(l0), `${kindName(l0.kind)} · ${t().level[l0.level] || ''}`),
    r0 && card('#0c8599', t().tabs.roads, title(r0), r0.place || ''),
  ].filter(Boolean);
  const V = t().va;
  // Floating cards: real Victorian suburbs from the data, so the page shows what the site does.
  const pick = (n) => stats?.suburbs.find((x) => x.name === n);
  // One well-known suburb from each end of the scale and the middle, so the cards show the range, not four reds.
  const byBand = (b) => stats?.suburbs.filter((x) => x.band === b && x.pop > 15000).sort((x, y) => y.pop - x.pop)[0];
  void pick; const fl = [byBand(1), byBand(5), byBand(3), byBand(2)].filter(Boolean).map((s) => `<span class="abf-l"><i style="background:var(${BAND_VARS[(s.band || 3) - 1]})"></i>${t().band[s.band] || ''}</span><b>${esc(s.name)}</b><small>${t().residents.replace('{n}', num(s.pop))}</small>`);
  $('aboutpage').innerHTML = `<div class="sp-in ab-in vp-page">
    <button class="sp-close icon-btn" data-ab-close aria-label="${t().close}">✕</button>
    ${aboutTabs('about')}
    <header class="ab-hero2">
      ${fl.slice(0, 2).map((f, i) => `<div class="ab-f l${i}" style="--d:${i * 120}ms">${f}</div>`).join('')}
      ${fl.slice(2).map((f, i) => `<div class="ab-f r${i}" style="--d:${(i + 2) * 120}ms">${f}</div>`).join('')}
      <div class="ab-mid"><p class="sp-eyebrow">${t().title}</p><h2 id="aboutpage-h">${V.title}</h2><p class="sp-lead">${V.lead}</p>
        <div class="ab-cta"><a class="btn" href="${urlFor('safety')}" data-ab-close>${V.open}</a><a class="btn ghost2" href="${urlFor('sources')}" data-sp-open>${V.sources}</a></div></div>
    </header>
    <section class="ab-why"><h3>${V.whyH} <span class="beta">${V.beta}</span></h3>${V.why.map((x) => `<p>${esc(x)}</p>`).join('')}</section>
    <aside class="ab-note"><h3>${V.noteH}</h3>${V.note.map((x) => `<p>${esc(x)}</p>`).join('')}<p class="sign">— ${V.sign}</p></aside>
    <div class="ab-grid">${V.blocks.map(([h, p]) => `<section><h3>${h}</h3><p>${p}</p></section>`).join('')}</div>
    <section class="sp-partner" id="contact"><div><h3>${A.contactH}</h3><p>${A.contactP}</p></div>
      ${cform}</section>
  </div>`;
}
// Full-screen pages over the map: 'sources' or 'about' (null closes them).
let page = null;
function showPage(p) {
  document.documentElement.style.setProperty('--toph', `${Math.round(document.querySelector('.top').getBoundingClientRect().bottom)}px`);
  const was = page; page = p;
  $('srcpage').hidden = p !== 'sources'; $('aboutpage').hidden = p !== 'about';
  document.body.classList.toggle('on-page', !!p); drawLink(); // the header spans the full width on Sources/About, the map only on the map
  document.body.classList.toggle('sp-open', !!p);
  document.querySelectorAll('.toplink').forEach((a) => a.classList.toggle('on', !!p && a.getAttribute('href').replace(/\/$/, '') === `/${p}`));
  // Re-renders (late data, language switch) keep the reader's place; a newly opened page starts at the top,
  // or at the section its link names (/sources/#sp-crime, /about/#contact).
  const top = (el) => { if (p === was) return; const tg = location.hash.length > 1 && el.querySelector(`[id="${CSS.escape(location.hash.slice(1))}"]`); if (tg) requestAnimationFrame(() => tg.scrollIntoView()); else el.scrollTop = 0; };
  if (p === 'sources') { renderSourcesPage(); top($('srcpage')); document.title = `${t().spTitle} · ${t().title}`; }
  else if (p === 'about') { renderAbout(); top($('aboutpage')); document.title = `${t().ab.title} · ${t().title}`; }
  setMeta();
  // Keyboard and screen-reader users land inside the page that just opened.
  // (Only when a page newly opens: a language switch or late data re-renders the same page in place.)
  const box = p && p !== was && $(p === 'sources' ? 'srcpage' : 'aboutpage');
  if (box) { box.tabIndex = -1; box.focus({ preventScroll: true }); }
}
const showSources = (on) => showPage(on ? 'sources' : null);
const pageFromUrl = () => {
  const p = pathNoLang().replace(/\/$/, '');
  if (p === '/about' || p === '/updates' || p === '/notes') abSub = p.slice(1);
  return ({ '/sources': 'sources', '/about': 'about', '/updates': 'about', '/notes': 'about' })[p] || null;
};
document.addEventListener('click', (e) => {
  const sub = e.target.closest('[data-ab-sub]');
  if (sub && page === 'about' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (sub.dataset.abSub === abSub) return;
    abSub = sub.dataset.abSub; history.replaceState({ page: 1 }, '', urlFor(abSub)); renderAbout(); $('aboutpage').scrollTop = 0;
    document.title = `${sub.textContent} · ${t().title}`; return; }
  const o = e.target.closest('[data-sp-open], [data-ab-open]');
  if (o) { e.preventDefault(); const p = o.matches('[data-ab-open]') ? 'about' : 'sources'; if (p === 'about' && page !== 'about') abSub = 'about';
    if (p === page) return; // already here
    // Sources <-> About swap in place: only one history step ever sits above the map, so X or Back always lands on the map.
    if (page) history.replaceState({ page: 1 }, '', urlFor(p)); else pushUrl(urlFor(p), { page: 1 });
    showPage(p); return; }
  if (e.target.closest('[data-sp-close], [data-ab-close]')) { e.preventDefault(); closePage(); }
});
addEventListener('popstate', () => { if (!backing) showPage(pageFromUrl()); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && page) closePage(); });
function sourcesHtml() {
  const feeds = media.feeds || [];
  const down = [...(media.status || []).filter((x) => !x.ok).map((x) => x.outlet), ...(roads.status || []).filter((x) => !x.ok).map((x) => x.name), ...(air?.status || []).filter((x) => !x.ok).map((x) => `${t().lay.air} ${x.name}`)];
  return `<a class="srcbtn" href="${urlFor('sources')}" data-sp-open><b>${t().srcSummary.replace('{n}', sourceGroups().groups.reduce((n, x) => n + srcCount(x[2]), 0))}</b><span>${t().spOpen} →</span></a>
    ${down.length ? `<p class="src-down">${t().srcDown.replace('{s}', [...new Set(down)].map(esc).join(t().listSep))}</p>` : ''}`;
}

// ---------- events ----------
$('lang').onclick = (e) => { const l = e.target.dataset.lang; if (l) { lang = l; localStorage.setItem('lang', l); history.replaceState(history.state, '', urlFor(page || tab) + location.search); primeTr(); render(); if (selected) renderDetail(); setMeta(); if (page) showPage(page); if (map?.getStyle()) setMapLang(); } };
const onScope = (e) => {
  const b = e.target.closest('[data-scope],[data-r]'); if (!b) return;
  if (b.dataset.r) return setScope({ ...scope, r: +b.dataset.r });
  if (b.dataset.scope === 'clear') return setScope(null);
  if (b.dataset.scope === 'pick') { loadStats(); $('q').focus(); $('q').placeholder = t().scopeHint; return; }
  navigator.geolocation?.getCurrentPosition((p) => { here = [p.coords.latitude, p.coords.longitude]; setScope({ name: '', me: true, at: here, r: 10 }); },
    () => { const box = b.parentNode; if (!box.querySelector('.scope-err')) box.insertAdjacentHTML('beforeend', `<small class="scope-err" role="status">${t().noLoc}</small>`); }, { timeout: 10000 });
};
$('hero').addEventListener('click', onScope);
$('body').addEventListener('click', (e) => { if (e.target.closest('.empty.scoped, .start-me')) onScope(e); });
$('layers').addEventListener('click', (e) => {
  if (e.target.closest('[data-lay-open]')) { $('layers').classList.toggle('open'); renderLayers(); return; }
  const b = e.target.closest('[data-lay]'); if (!b) return;
  const k = b.dataset.lay;
  if (k === 'hot') hotOn = !hotOn; else lay[k] = !lay[k];
  if (k === 'crash' && lay.crash) loadCrashes();
  render();
});
$('tabs').onclick = (e) => {
  const k = e.target.closest('[data-tab]')?.dataset.tab; if (!k) return;
  e.target.closest?.('details')?.removeAttribute('open');
  if (page) showPage(null); // the header stays on the sources and about pages: a tab goes back to the map
  if (k !== tab) roadFilter = '';
  tab = k; selected = null; renderDetail(); if (location.pathname !== urlFor(k)) pushUrl(urlFor(k)); setMeta();
  if (k === 'safety') loadStats();
  if (k === 'safety') stateFromView();
  if (k === 'roads' && lay.crash) loadCrashes();
  if (k === 'schools') { loadSchools(); loadStats(); }
  if (k === 'travel') loadTravel();
  if (k === 'wild') loadWild();
  render(); applyStateOutline(); $('body').scrollTop = 0;
};
$('body').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hz]'); if (!b) return;
  const k = b.dataset.hz;
  hz[k] = !hz[k];
  if (k === 'crash') loadCrashes();
  if (k === 'school') loadSchools();
  // Only some states publish these maps: if the state in view has none, go to one that does.
  const st = areaName ? areaState : rankState;
  if (hz[k] && !areaName && HZ_STATES[k] && !HZ_STATES[k].includes(st)) setState(HZ_STATES[k][0]);
  render();
  // In NSW the map only appears close up: go somewhere it can be seen instead of showing nothing.
  const need = { fire: 11, flood: 13 }[k], now = areaName ? areaState : rankState;
  if (hz[k] && need && now === 'NSW' && map.getZoom() < need - 0.5) {
    const c = map.getCenter(), inNsw = c.lng > 141 && c.lng < 153.7 && c.lat < -28.2 && c.lat > -37.5 && map.getZoom() > 8;
    map.flyTo({ center: inNsw ? c : [151.0, -33.78], zoom: need, duration: 1200 });
  }
});
$('detail').addEventListener('click', (e) => {
  const zb = e.target.closest('[data-zone]');
  if (zb) { showZone(+zb.dataset.zone); return; }
  const ar = e.target.closest('[data-area]');
  if (ar) { const [n, st] = ar.dataset.area.split('|'); selected = null; renderDetail(); openArea(n, st); return; }
  const io = e.target.closest('[data-inc-open]');
  if (io) { selected = null; select('inc', +io.dataset.incOpen, 'detail'); return; }
  const pl = e.target.closest('[data-play]');
  if (pl) { const v = pl.closest('[data-video]'); v.classList.add('playing'); v.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.dataset.video)}?autoplay=1&rel=0" title="video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`; return; }
  if (e.target.closest('[data-close]')) {
    if (selected.kind === 'school' && zoneShown != null && !areaName) { zoneShown = null; map?.getSource('zone')?.setData({ type: 'FeatureCollection', features: [] }); }
    select(selected.kind, selected.i); return;
  }
  const st = e.target.closest('[data-step]');
  if (st) { const p = detailPos(), nx = p.list[p.at + +st.dataset.step]; if (nx) { selected = null; select(nx.kind, nx.i, 'step'); } return; }
});
function closeArea() { areaName = areaState = null; highlightArea(); render(); $('body').scrollTop = 0; if (map) setTimeout(onView, 0); }
addEventListener('keydown', (e) => {
  // Escape with no item open closes the open suburb (Area safety).
  if (e.key === 'Escape' && !selected && !page && areaName && !e.target.matches('input, select')) { closeArea(); return; }
  if (!selected || e.target.matches('input, select')) return;
  if (e.key === 'Escape') {
    const k = `.card[data-kind="${selected.kind}"][data-i="${selected.i}"]`;
    select(selected.kind, selected.i);
    document.querySelector(k)?.focus({ preventScroll: true }); // back to where the reader was in the list
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); $('detail').querySelector(`[data-step="${e.key === 'ArrowDown' ? 1 : -1}"]`)?.click(); }
});
$('stats').onclick = (e) => {
  const ft = e.target.closest('[data-fut]');
  if (ft) { fuelType = ft.dataset.fut; try { localStorage.setItem('fu-type', JSON.stringify(fuelType)); } catch { /* private mode */ } fuelPop?.remove(); renderStats(); applyLayers(); renderLegend(); return; }
  const fs = e.target.closest('[data-fus]');
  if (fs) { const r = fuelSt.find((x) => x.id === fs.dataset.fus); map.easeTo({ center: [r.at[1], r.at[0]], zoom: Math.max(map.getZoom(), 13), offset: [0, narrow() ? 90 : 60] }); pickFuel(r.id, true); return; }
  const mc = e.target.closest('[data-mc]');
  if (mc) { colourBy = mc.dataset.mc; if (UNI_KEYS.includes(colourBy)) lastUni = colourBy; rankDir = 'high'; renderStats(); applyLayers(); renderLegend(); writeUrl?.(); return; }
  const c = e.target.closest('[data-st]');
  const g = e.target.closest('[data-g]');
  if (g) { rankType = g.dataset.g; renderStats(); applyLayers(); renderLegend(); return; }
  if (c?.dataset.n) { openArea(c.dataset.n, c.dataset.st); return; }
  if (c) setState(c.dataset.st);
};
// One state filter for the whole site: the header select. Section chips just set it.
function setState(st) { const el = $('state'); el.value = st; el.dispatchEvent(new Event('input')); }
// Filter pills are native selects (keyboard and screen-reader friendly), styled as pills.
// Shows its name ("Time") until something other than the default is picked, then the choice.
function pill(name, value, opts, empty, label) {
  const cur = opts.find(([v]) => String(v) === String(value)), on = String(value) !== String(empty);
  return `<label class="pill${on ? ' on' : ''}"><span>${esc(on || !label ? cur?.[1] ?? '' : label)}</span>
    <select data-f="${name}" aria-label="${name}">${opts.map(([v, l]) => `<option value="${v}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
}
$('body').addEventListener('change', (e) => {
  const f = e.target.dataset?.f; if (!f) return;
  const v = e.target.value;
  if (f === 'range') range = +v; else if (f === 'src') { src = v; if (v === 'police') mediaLang = ''; } else if (f === 'lang') mediaLang = v;
  else if (f === 'ltype') liveType = v;
  else if (f === 'ssector' || f === 'sflag') { if (f === 'ssector') schoolSector = v; else schoolFlag = v; schoolMore = 0; selected = null; renderDetail(); renderSchools(); return; }
  else if (f === 'rtype') { rankType = v; renderStats(); applyLayers(); renderLegend(); return; }
  selected = null; renderDetail();
  if (f === 'ltype') renderLive(); else renderNews();
  drawMarkers();
});
$('body').addEventListener('click', (e) => {
  const c = e.target.closest('[data-clear]'); if (!c) return;
  if (c.dataset.clear === 'news') { range = 0; src = ''; mediaLang = ''; cat = ''; here = null; }
  if (c.dataset.clear === 'live') { liveLevel = ''; liveType = ''; liveMinor = false; }
  if (c.dataset.clear === 'news' || c.dataset.clear === 'live') { kw = kws[tab] = ''; $('q').value = ''; }
  if (c.dataset.clear === 'schools') { schoolLevel = ''; schoolSector = ''; schoolFlag = ''; kw = kws[tab] = ''; $('q').value = ''; }
  if (c.dataset.clear === 'roads') { roadFilter = ''; kw = kws[tab] = ''; $('q').value = ''; }
  selected = null; renderDetail(); render();
});
$('roads').addEventListener('click', (e) => { const b = e.target.closest('[data-rt]'); if (b) { roadFilter = b.dataset.rt; selected = null; renderDetail(); renderRoads(); drawMarkers(); } });
$('live').addEventListener('click', (e) => {
  if (e.target.closest('[data-lminor]')) { liveMinor = !liveMinor; selected = null; renderDetail(); renderLive(); drawMarkers(); return; }
  const b = e.target.closest('[data-hot],[data-hst],[data-hh],[data-air]');
  if (!b) return;
  e.stopPropagation();
  if (b.dataset.hot) hotOn = !hotOn;
  else if (b.dataset.air) { const [la, lo] = b.dataset.air.split(',').map(Number); map.flyTo({ center: [lo, la], zoom: 11 }); return; }
  else if (b.dataset.hh) hotHours = +b.dataset.hh;
  else { const v = $('state').value === b.dataset.hst ? '' : b.dataset.hst; $('state').value = v; $('state').dispatchEvent(new Event('input')); return; }
  renderLive(); render();
});
// A level in the Today card filters the list to it, like the level chips above.
$('live').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tlv]'); if (!b) return;
  liveLevel = b.dataset.tlv; selected = null; renderDetail(); renderLive(); drawMarkers();
});
$('livef').addEventListener('click', (e) => {
  const lv = e.target.closest('[data-lv]'), lt = e.target.closest('[data-lt]');
  if (lv && !lv.dataset.lv) liveMinor = false;
  if (lv) liveLevel = lv.dataset.lv; else if (lt) liveType = lt.dataset.lt; else return;
  selected = null; renderDetail(); renderLive(); drawMarkers();
});
$('area').onclick = (e) => {
  const zb = e.target.closest('[data-zone]');
  if (zb) { showZone(+zb.dataset.zone); return; }
  if (e.target.closest('[data-cmp-add]')) {
    const has = cmp.some((x) => x.n === areaName && x.st === areaState);
    cmp = has ? cmp.filter((x) => !(x.n === areaName && x.st === areaState)) : [...cmp, { n: areaName, st: areaState }].slice(-CMP_MAX);
    saveCmp(); renderArea(); return;
  }
  const del = e.target.closest('[data-cmp-del]');
  if (del) { const [n, st] = del.dataset.cmpDel.split('|'); cmp = cmp.filter((x) => !(x.n === n && x.st === st)); saveCmp(); if (cmp.length < 2) cmpOpen = false; renderArea(); return; }
  if (e.target.closest('[data-cmp-open]')) { cmpOpen = true; areaName = areaState = null; highlightArea(); render(); $('body').scrollTop = 0; return; }
  if (e.target.closest('[data-cmp-close]')) { cmpOpen = false; renderArea(); return; }
  if (e.target.closest('[data-watch]')) {
    const has = watch.some((w) => w.n === areaName && w.st === areaState);
    const s0 = stats?.suburbs.find((x) => x.name === areaName && x.state === areaState), at = s0 && areaCentre(s0);
    watch = has ? watch.filter((w) => !(w.n === areaName && w.st === areaState)) : [...watch, { n: areaName, st: areaState, ...(at ? { at } : {}) }].slice(-MAX_PLACES);
    localStorage.setItem('watch', JSON.stringify(watch)); renderArea(); return;
  }
  if (e.target.closest('[data-back]')) { closeArea(); return; }
  if (e.target.closest('[data-focusq]')) { $('q').focus(); return; }
  const ag = e.target.closest('[data-ag]');
  if (ag) { const el = $(`ag-${ag.dataset.ag}`); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; } // .ag's scroll-margin keeps it below the sticky bar
  const go = e.target.closest('[data-go]'); if (go) { document.querySelector(`#tabs [data-tab="${go.dataset.go}"]`)?.click(); return; }
  const c = e.target.closest('[data-n]'); if (c) { cmpOpen = false; openArea(c.dataset.n, c.dataset.st); }
};
$('cats').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { cat = b.dataset.c; renderNews(); drawMarkers(); } };
$('state').oninput = () => {
  const st = $('state').value;
  if (scope && st && scope.state && scope.state !== st) { scope = null; drawScope?.(); }
  selected = null; renderDetail();
  // A picked state shows the whole state in every list, at once: not the part of the map the camera is
  // still flying over, and not just the part visible when it lands (small states like the ACT land zoomed in).
  view = null; pickMove = Date.now();
  // Area safety ranks the picked state, or shows "no data" for a state without figures (never the last state's list).
  rankState = st && COVER.safety.includes(st) ? st : '';
  if (st) fitState(st); else map?.fitBounds([[112, -44], [154, -10]]);
  render();
};
$('q').addEventListener('focus', loadStats, { once: true });
// Searching a suburb: on the safety tab it opens that area; elsewhere it narrows every list to around it.
// Every suburb and locality in Australia (ABS), for places the crime figures don't cover:
// QLD is by council, WA/TAS have none, so "Chermside" or "Fremantle" must still be found. 600 KB, on demand.
let localities = null, localitiesLoading = null;
const loadLocalities = () => (localitiesLoading ??= getData('/localities.json', ['items']).then((d) => { localities = (d?.items || []).filter((r) => r[1] === ONLY); return localities; }));
const baseName = (n) => n.replace(/\s*\(.*\)$/, '');
function findLocality(v, st) {
  const q = v.toLowerCase();
  const hits = (localities || []).filter((r) => r[0].toLowerCase() === q || baseName(r[0]).toLowerCase() === q);
  // "Darwin" is the locality "Darwin City" (the ABS name for a city's centre), when nothing is called just that.
  if (!hits.length) hits.push(...(localities || []).filter((r) => r[0].toLowerCase() === `${q} city`));
  return hits.sort((a, b) => (b[1] === st) - (a[1] === st))[0] || null;
}
// Touch screens: once a search is done, put the on-screen keyboard away so the result can be seen.
const dropKeyboard = () => { if (matchMedia('(pointer: coarse)').matches && document.activeElement?.matches?.('input')) document.activeElement.blur(); };
async function pickPlace(name, state) {
  dropKeyboard();
  const s = stats?.suburbs.find((x) => x.name === name && x.state === state) || (await loadStats(), stats?.suburbs.find((x) => x.name === name && x.state === state));
  if (mode() === 'fuel') { // petrol view: go to the place and list its stations
    let c = s && areaCentre(s); if (!c) { await loadLocalities(); const r = findLocality(name, state); if (r) c = [r[2], r[3]]; }
    if (c) { follow = true; fuelPop?.remove(); map.easeTo({ center: [c[1], c[0]], zoom: 12.5 }); return; }
  }
  if (tab === 'safety' && s) return openArea(name, state);
  if (tab === 'safety') { await loadLocalities(); const r = findLocality(name, state); if (r) return openArea(r[0], r[1]); } // no figures: a place page
  // A police region (Darwin covers half the Top End) is placed at its town, not the middle of its outline.
  let at = s && s.kind !== 'region' && areaCentre(s);
  if (!at) { await loadLocalities(); const r = findLocality(name, state); if (r) at = [r[2], r[3]]; }
  // Regions and councils (Darwin, Cairns) have no centre point of their own: use the middle of their outline,
  // so other sections narrow around them instead of jumping to Area safety.
  if (!at && s) {
    await ensureAreas();
    const f = areasGeo?.features.find((x) => x.properties.n === name && x.properties.st === state);
    if (f) { const b = bbox(f); at = [Math.round(((b[0][1] + b[1][1]) / 2) * 1e4) / 1e4, Math.round(((b[0][0] + b[1][0]) / 2) * 1e4) / 1e4]; }
  }
  if (at) setScope({ name: baseName(name), state, at, r: scope?.r || 10 }); else if (s) openArea(name, state); else qHint(name);
}
// Nothing found: say so under the box instead of silently doing nothing.
function qHint(v) {
  let h = $('qhint'); if (!h) { h = document.createElement('p'); h.id = 'qhint'; h.setAttribute('role', 'status'); $('q').parentNode.append(h); }
  h.textContent = v ? t().qNone.replace('{q}', v) : ''; h.hidden = !v;
  clearTimeout(qHint.t); if (v) qHint.t = setTimeout(() => { h.hidden = true; }, 5000);
}
$('q').addEventListener('input', () => {
  const v = $('q').value.trim();
  const m = v.match(/^(.+),\s*(NSW|VIC|SA|ACT|QLD|WA|TAS|NT)$/);
  if (m && (stats?.suburbs.some((s) => s.name === m[1] && s.state === m[2]) || localities?.some((r) => r[0] === m[1] && r[1] === m[2]))) { $('q').value = ''; pickPlace(m[1], m[2]); }
  qHint('');
});
$('q').addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter') return;
  await loadStats();
  const v = $('q').value.trim().toLowerCase();
  // Same name in several states (Box Hill NSW / VIC): the picked state first, then the bigger place.
  const st = $('state').value;
  const s = stats.suburbs.filter((x) => x.name.toLowerCase() === v).sort((a, b) => (b.state === st) - (a.state === st) || (b.pop || 0) - (a.pop || 0))[0];
  // A crime-data entry with no residents (Hobart SA, a stray row) must not beat a real town of that name elsewhere.
  if (s && (s.pop || st === s.state)) { $('q').value = ''; if (kwTab()) { kw = kws[tab] = ''; } pickPlace(s.name, s.state); return; }
  await loadLocalities();
  const loc = findLocality(v, st);
  const r = s && (!loc || loc[1] === s.state) ? [s.name, s.state] : loc;
  if (r) { $('q').value = ''; if (kwTab()) { kw = kws[tab] = ''; } pickPlace(r[0], r[1]); } else if (v && !kwTab()) qHint($('q').value.trim()); else dropKeyboard();
});
// Suggestions: the rated suburbs at once, every locality after the first focus (one download).
$('q').addEventListener('focus', () => loadLocalities().then(() => {
  fillSuggestions(); // rated suburbs first, then every locality not already there
}), { once: true });
$('body').addEventListener('click', (e) => {
  if (e.target.closest('[data-zoom]')) {
    const it = selected && listOf(selected.kind)[selected.i]; if (!it?.at) return;
    // The wide list covers the map: go back to the map view first, so the zoom is visible.
    if (document.body.classList.contains('wide')) { document.body.classList.remove('wide'); localStorage.setItem('wide', ''); render(); map.resize(); }
    map.flyTo({ center: [it.at[1], it.at[0]], zoom: 15 }); return;
  }
  const c = e.target.closest('.card'); if (!c || e.target.closest('a') || e.target.closest('.detail')) return;
  select(c.dataset.kind, +c.dataset.i, 'card');
});
let hoverSchool = -2;
$('body').addEventListener('mouseover', (e) => {
  const c = e.target.closest('.card');
  hotPin(c?.dataset.kind ? `${c.dataset.kind}:${c.dataset.i}` : null);
  // School rows: ring the matching dot (falls back to the selected school when not hovering a row).
  if (tab === 'schools' && map?.getLayer('school-sel')) {
    const i = c?.dataset.kind === 'school' ? +c.dataset.i : selected?.kind === 'school' ? selected.i : -1;
    if (i !== hoverSchool) { hoverSchool = i; map.setFilter('school-sel', ['==', ['get', 'i'], i]); } // only when the row changes
  }
});
let linkQ = false; const drawLinkSoon = () => { if (!linkQ) { linkQ = true; requestAnimationFrame(() => { linkQ = false; drawLink(); }); } };
$('body').addEventListener('scroll', drawLinkSoon, { passive: true });
$('near').onclick = () => {
  if (here) { here = null; render(); return; }
  navigator.geolocation?.getCurrentPosition(
    (p) => { here = [p.coords.latitude, p.coords.longitude]; map?.flyTo({ center: [here[1], here[0]], zoom: 10 }); render(); },
    () => { if (!$('meta').querySelector('.scope-err')) $('meta').insertAdjacentHTML('beforeend', ` <small class="scope-err" role="status">${t().noLoc}</small>`); }, { timeout: 10000 });
};
addEventListener('resize', drawLink);
addEventListener('resize', () => { const qw = $('q').clientWidth; $('q').placeholder = qw < 130 ? t().searchTiny : qw < 230 ? t().searchShort : t().search; }, { passive: true });
addEventListener('scroll', drawLinkSoon, { passive: true });

// ---------- shareable address ----------
// Filters and the map view live in the query string (?cat=fire&st=VIC&map=-33.87,151.21,11), so a link
// opens the same view for someone else. Only non-default values are written; replaceState, no history spam.
const Q0 = new URLSearchParams(location.search);
let pendingSt = ONLY;
if (pendingSt && COVER.safety.includes(pendingSt)) rankState = pendingSt; // a shared Area safety link ranks that state
if (CATS.includes(Q0.get('cat'))) cat = Q0.get('cat');
if ([1, 7, 30].includes(+Q0.get('range'))) range = +Q0.get('range');
if (['police', 'media', 'video'].includes(Q0.get('src'))) src = Q0.get('src');
if (/^[a-z]{2,3}(-[A-Za-z]+)?$/.test(Q0.get('ml') || '')) mediaLang = Q0.get('ml');
if (['emergency', 'watch', 'advice', 'info'].includes(Q0.get('lv'))) liveLevel = Q0.get('lv');
if (Object.hasOwn(t().liveTypes, Q0.get('lt') || '')) liveType = Q0.get('lt');
if (ROAD_ORDER.includes(Q0.get('rt'))) roadFilter = Q0.get('rt');
if (Q0.get('q')) kws[tab] = Q0.get('q').slice(0, 80).toLowerCase();
if (Q0.get('fq')) { fq = finderFromParam(Q0.get('fq')); fqOpen = fqOn(); }
if (Q0.get('area') && tab === 'safety') loadStats().then(() => openArea(Q0.get('area').slice(0, 60), (Q0.get('ast') || '').slice(0, 3), !Q0.get('map'), false));
{
  const [n, st, rr] = (Q0.get('near') || '').split('|');
  if (n && tab !== 'safety') {
    pickPlace(n.slice(0, 60), (st || '').slice(0, 3)).then(() => { if (scope && RADII.includes(+rr) && +rr !== scope.r) setScope({ ...scope, r: +rr }); });
  }
}
const mapAt0 = (Q0.get('map') || '').split(',').map(Number);
// Only a view in and around Australia, at a zoom the base map has (out to 3 shows the whole country).
const mapView0 = mapAt0.length === 3 && mapAt0.every(Number.isFinite) && mapAt0[0] > -56 && mapAt0[0] < 0 && mapAt0[1] > 90 && mapAt0[1] < 180
  ? [mapAt0[0], mapAt0[1], Math.min(16, Math.max(3, mapAt0[2]))] : null;
// A shared link's map view wins over the first "fit the ranked state" (applyLayers).
if (mapView0) lastFit = rankState;
let urlTick = 0;
function syncUrl() {
  clearTimeout(urlTick);
  urlTick = setTimeout(writeUrl, 250);
}
function writeUrl() {
  clearTimeout(urlTick);
  {
    if (page) return;
    const p = new URLSearchParams();
    const st = $('state').value || pendingSt;
    if (st) p.set('st', st);
    if (tab === 'safety' && colourBy) p.set('c', colourBy);
    if (tab === 'news') { if (cat) p.set('cat', cat); if (range) p.set('range', range); if (src) p.set('src', src); if (mediaLang) p.set('ml', mediaLang); }
    if (tab === 'live') { if (liveLevel) p.set('lv', liveLevel); if (liveType) p.set('lt', liveType); }
    if (roadTab() && roadFilter) p.set('rt', roadFilter);
    if (kws[tab]) p.set('q', kws[tab]);
    if (tab === 'wild' && (wildSp || wildSpKey)) p.set('sp', wildSp ? wildSp[0] : wildSpKey);
    if (tab === 'wild' && wildMonth) p.set('wm', wildMonth);
    if (tab === 'safety' && areaName) { p.set('area', areaName); p.set('ast', areaState || ''); }
    if (tab === 'safety' && !areaName && fqOn()) p.set('fq', finderToParam(fq));
    // A searched place travels with the link; the reader's own position ("Near me") never does.
    if (scope && !scope.me && tab !== 'safety') p.set('near', [scope.name, scope.state || '', scope.r].join('|'));
    if (map && map.getZoom() >= 6) { const c = map.getCenter(); p.set('map', `${c.lat.toFixed(4)},${c.lng.toFixed(4)},${map.getZoom().toFixed(1)}`); }
    const s = p.toString().replace(/%2C/g, ',');
    const next = `${location.pathname}${s ? `?${s}` : ''}${location.hash}`;
    if (next !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', next);
  }
}
// Share: the phone's share sheet where there is one, else copy the link.
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-share]'); if (!b) return;
  writeUrl(); // a filter changed a moment ago is still waiting to reach the address
  const url = location.href.replace(/#toggle-goatcounter$/, '');
  try {
    if (navigator.share && narrow()) { await navigator.share({ title: document.title, url }); return; }
    await navigator.clipboard.writeText(url);
    b.textContent = t().copied; setTimeout(() => { b.textContent = t().share; }, 1800);
  } catch (err) {
    // Closing the share sheet is not a failure; a refused clipboard is: show the link to copy by hand.
    if (err?.name !== 'AbortError') prompt(t().copyLink, url);
  }
});
// Hovering or focusing a card lifts its pin (or the bubble it sits in) on the map.
function hotPin(k) {
  for (const m of markers) m.getElement().classList.toggle('hot', !!k && (m.smKey === k || !!m.smKeys?.has(k)));
}
for (const ev of ['focusin']) { // hover is handled by the body mouseover listener (it also rings school dots)
  document.addEventListener(ev, (e) => {
    const c = e.target.closest?.('article.card[data-kind][data-i]');
    hotPin(c ? `${c.dataset.kind}:${c.dataset.i}` : null);
  }, { passive: true });
}
render();
initMap();
if (!map) document.getElementById('maplibre')?.addEventListener('load', () => { initMap(); requestAnimationFrame(watchThumbs); }, { once: true });
// Headlines translated on the server (scripts/translate.mjs) work in every browser; the browser's own
// translator only fills the gaps. File keys are "zh|title" / "en|title", the cache uses trKey's format.
getData('/translations.json').then((d) => {
  if (!d) return;
  for (const [k, v] of Object.entries(d)) trCache.set(k.startsWith('zh|') ? k.slice(3) : k, v);
  render(); if (selected) renderDetail();
}).catch(() => {}).finally(() => { trServer = true; if (trQueue.size && !trBusy) runTr(); });
news = { ...news, ...(await getData('/news.json', ['items'])) };
for (const k of ['live', 'sources', 'status']) if (!Array.isArray(news[k])) news[k] = [];
render();
// Once the first view has settled, fetch what the other tabs need in the background, so switching to
// Area safety or Schools doesn't wait on a download. Skipped on data saver and slow connections.
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 8000 }) : setTimeout(fn, 4000));
setTimeout(() => idle(() => {
  const c = navigator.connection;
  if (c?.saveData || /(^|-)2g$/.test(c?.effectiveType || '')) return;
  // Download only, into the browser cache: parsing 2-3 MB of JSON here froze the page while people used it.
  for (const f of ['/stats.json', '/areas.geojson', '/schools.json']) fetch(f, { priority: 'low' }).then((r) => r.blob()).catch(() => {});
}), 3000);
let renderQueued = false;
const renderSoon = () => { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); };
getData('/media.json', ['items']).then((d) => { if (d) { media = d; if (mediaLang && !d.items.some((x) => x.lang === mediaLang)) mediaLang = ''; /* a language no outlet uses */ renderSoon(); if (pageFromUrl()) showPage(pageFromUrl()); } });
if (tab === 'safety') loadStats();
if (tab === 'roads' && lay.crash) loadCrashes();
getData('/incidents.json', ['items']).then((d) => { if (d) { inc = d; renderSoon(); } });
getData('/air.json', ['points']).then((d) => { if (d) { air = d; renderSoon(); } });
// beaches.json and cameras.json (NSW only) are not shipped while the site is Victoria only.
if (ONLY === 'NSW') getData('/cameras.json', ['points']).then((d) => { if (d) { cams = d; renderSoon(); } });
getData('/hotspots.json', ['points']).then((d) => { if (d) { const s = d.updated ? Math.max(0, (Date.now() - Date.parse(d.updated)) / 36e5) : 0; d.points.forEach((p) => { p[3] = Math.round((p[3] + s) * 10) / 10; }); hot = d; renderSoon(); } }); // hotspot ages were counted when the file was built: re-count from now
getData('/roads.json', ['items']).then((d) => { if (d) { roads = d; renderSoon(); } });
const onUrl = () => {
  if (backing) return; // our own step back from a closed detail sheet, not the reader's Back
  // Phones: the detail sheet is a step of its own, so the Back button closes it instead of leaving the section.
  if (narrow() && selected && !history.state?.detail) { select(selected.kind, selected.i); return; }
  const h = tabFromUrl();
  if (SECTIONS[h] && h !== tab) document.querySelector(`#tabs [data-tab="${h}"]`)?.click();
  // Back and Forward through suburbs opened on Area safety.
  if (h === 'safety') {
    const q = new URLSearchParams(location.search), a = q.get('area')?.slice(0, 60) || null, st = (q.get('ast') || '').slice(0, 3);
    if (a && (a !== areaName || st !== (areaState || ''))) openArea(a, st, true, false);
    else if (!a && areaName) closeArea();
    if (!a) setMode(q.get('c') === 'fuel' ? 'fuel' : 'safety', false);
  } else {
    const [n, st, rr] = (new URLSearchParams(location.search).get('near') || '').split('|');
    if (n && (!scope || scope.me || scope.name !== n)) pickPlace(n.slice(0, 60), (st || '').slice(0, 3)).then(() => { if (scope && RADII.includes(+rr) && +rr !== scope.r) setScope({ ...scope, r: +rr }); });
  }
};
addEventListener('hashchange', onUrl);
addEventListener('popstate', onUrl);
// Per-section title and description, for tabs, shares and search results.
function setMeta() {
  const [h, sub] = t().hero?.[tab] || [];
  document.title = page ? (page === 'about' ? t().ab.title : `${t().spTitle} · ${t().title}`) : `${h ? h.replace('{n}', '').trim() + ' · ' : ''}${t().title}`;
  document.documentElement.lang = lang;
  let m = document.querySelector('meta[name=description]');
  if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.append(m); }
  m.content = `${t().tagline}. ${(sub || '').replace(/\{n\}\s*/, '')}`.trim();
  let c = document.querySelector('link[rel=canonical]');
  if (!c) { c = document.createElement('link'); c.rel = 'canonical'; document.head.append(c); }
  c.href = `${location.origin}${urlFor(page || tab)}`;
  countPage(urlFor(page || tab), document.title);
  // Keep the address in the page's language (a saved Chinese choice on an English link moves to /zh/).
  if (ZH_PATH.test(location.pathname) !== (lang === 'zh-Hans')) history.replaceState(null, '', urlFor(page || tab) + location.search + location.hash);
  if (page) m.content = page === 'about' ? t().ab.lead : t().spLead;
}
setMeta();
// Lists re-render from many places; pick up new covers whenever the panel's content changes.
let thumbTick = 0;
new MutationObserver(() => { cancelAnimationFrame(thumbTick); thumbTick = requestAnimationFrame(watchThumbs); }).observe($('body'), { childList: true, subtree: true });

// Phones: the list is a bottom sheet with three heights (folded, half, full). Drag the handle or the
// header to resize; it snaps to the nearest height. A tap on the handle steps through them.
{
  const panel = document.querySelector('.panel');
  const snaps = () => { const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mtop')) || 160; return [118, Math.round(innerHeight * 0.52), Math.round(innerHeight - top - 14)]; };
  let level = 1;
  const apply = (h, animate = true) => {
    panel.style.transition = animate ? 'height .28s cubic-bezier(.2,.8,.2,1)' : 'none';
    panel.style.height = `${h}px`;
    panel.classList.toggle('folded', h <= snaps()[0] + 4);
    document.body.classList.toggle('sheet-tall', h > innerHeight * 0.62); // the map's layer box would sit on top of the list
    document.documentElement.style.setProperty('--sheet', `${h}px`);
    // Map padding only when the sheet settles: changing it every drag frame re-rendered the map and felt laggy.
    if (map && animate) { const p = map.getPadding(); map.setPadding({ ...p, bottom: Math.min(h, innerHeight * 0.6) }); }
    $('grip').setAttribute('aria-label', t().sheetLevels[level]); $('grip').setAttribute('aria-expanded', level > 0);
  };
  const snapTo = (i) => { level = Math.max(0, Math.min(2, i)); apply(snaps()[level]); };
  let start = null, moved = false;
  const onDown = (e) => {
    if (!sheetMode() || e.target.closest('button:not(#grip), a, input, select')) return;
    start = { y: e.clientY, h: panel.getBoundingClientRect().height, grip: !!e.target.closest('#grip') }; moved = false;
    panel.setPointerCapture?.(e.pointerId);
  };
  panel.addEventListener('pointerdown', (e) => { if (e.target.closest('#grip, .hero')) onDown(e); });
  panel.addEventListener('pointermove', (e) => {
    if (!start) return;
    const dy = start.y - e.clientY;
    if (Math.abs(dy) > 6) moved = true;
    if (moved) { const [lo, , hi] = snaps(); apply(Math.max(lo, Math.min(hi, start.h + dy)), false); }
  });
  // A cancelled gesture (browser took over scrolling, call came in) must not leave the sheet stuck mid-drag.
  panel.addEventListener('pointercancel', () => { if (start) { start = null; snapTo(level); } });
  panel.addEventListener('pointerup', (e) => {
    if (!start) return;
    const h = panel.getBoundingClientRect().height, s = snaps();
    if (moved) { const v = start.y - e.clientY; level = v > 350 ? 2 : v < -350 ? 0 : v > 60 ? s.findIndex((x) => x > start.h + 10) : v < -60 ? s.findLastIndex((x) => x < start.h - 10) : s.reduce((b, x, i) => (Math.abs(x - h) < Math.abs(s[b] - h) ? i : b), 0); snapTo(level < 0 ? (v > 0 ? 2 : 0) : level); }
    else if (start.grip) snapTo(level === 2 ? 0 : level + 1);
    start = null;
  });
  // Picking a card on a folded sheet opens it to half so the detail is visible.
  $('body').addEventListener('click', () => { if (sheetMode() && level === 0) snapTo(1); });
  addEventListener('resize', () => {
    if (sheetMode()) return apply(snaps()[level], false);
    panel.style.height = ''; panel.classList.remove('folded'); document.body.classList.remove('sheet-tall');
  });
  if (sheetMode()) requestAnimationFrame(() => apply(snaps()[1], false));
}
// "No data here" card: jump to a state that has it (drops a suburb scope from another state).
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-gap-st]'); if (!b) return;
  if (scope && scope.state !== b.dataset.gapSt) { scope = null; drawScope?.(); }
  setState(b.dataset.gapSt);
});
// If the translation model still needs downloading, the first tap anywhere starts it.
addEventListener('pointerdown', function once() { removeEventListener('pointerdown', once); for (const k in translators) if (!translators[k]) delete translators[k]; primeTr(); if (trServer && trQueue.size && !trBusy) runTr(); });

// Offline fallback (public/sw.js). Not on the dev server unless localStorage.sw is set, so local edits never come from a cache.
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || localStorage.getItem('sw'))) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

// Cross-document view transitions: the browser can abort one (e.g. when opt-in is off for this navigation) and
// rejects its promises. Nothing here awaits them, so mark them handled instead of leaving uncaught rejections.
for (const ev of ['pageswap', 'pagereveal']) addEventListener(ev, (e) => { const vt = e.viewTransition; if (vt) for (const p of ['ready', 'finished', 'updateCallbackDone']) vt[p]?.catch?.(() => {}); });
