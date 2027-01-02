// Travel pages: "when to go" for each destination in content/travel/, as plain HTML that search engines
// and link previews read without running JavaScript. /travel/<slug>/ in English, /zh/travel/<slug>/ in Chinese.
// build.mjs writes them into dist/; server.mjs renders them on request. public/travel.js adds the live
// warnings around the place, the month picker and the comment box.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { T } from '../public/i18n.js';
import { km } from '../public/lib/labels.js';

const dir = new URL('../content/travel/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const SHARED = ['spot-photos.json', 'climate.json', 'comments.json', 'holidays.json', 'hazards.json', 'highlights.json', 'rules.json', 'parkpages.json']; // files every place uses, not places
export const travelFiles = () => readdirSync(dir).filter((f) => f.endsWith('.json') && !SHARED.includes(f)).map((f) => f.slice(0, -5));
// Places with their climate worked out (travel-climate.mjs): a new place stays off the site until then.
export const travelSlugs = () => { const c = read('climate.json'); return travelFiles().filter((s) => c[s]); };

const STATES = { en: { QLD: 'Queensland', NSW: 'New South Wales', VIC: 'Victoria', SA: 'South Australia', WA: 'Western Australia', TAS: 'Tasmania', NT: 'Northern Territory', ACT: 'ACT' },
  zh: { QLD: '昆士兰州', NSW: '新南威尔士州', VIC: '维多利亚州', SA: '南澳', WA: '西澳', TAS: '塔斯马尼亚', NT: '北领地', ACT: '首都领地' } };
const SHORT = { en: STATES.en, zh: { QLD: '昆州', NSW: '新州', VIC: '维州', SA: '南澳', WA: '西澳', TAS: '塔州', NT: '北领地', ACT: '首都领地' } };
const MON = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], zh: Array.from({ length: 12 }, (_, i) => `${i + 1}月`) };
const MONTH = { en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], zh: MON.zh };
const L = {
  en: {
    title: (n) => `Best time to visit ${n}: weather, stingers and crowds by month`,
    desc: (n) => `When to go to ${n}, month by month: temperature, rain, marine stingers, cyclones, school holidays and the warnings in force right now, from official sources.`,
    h1: (n) => `When to visit ${n}`, allPlaces: 'All destinations', cue: 'See month by month', site: 'SettleMap Victoria', map: 'Open the map',
    now: (m) => `${m} at a glance`, year: 'Month by month', pick: 'Pick a month', live: 'Recent warnings near here', liveNote: 'Emergencies and road incidents within 60 km, from the official feeds SettleMap Victoria collects.',
    parksLinkH: 'Park alerts and closures', parksLinkNote: 'Closures change often: check the park agency’s page before you go.', rulesH: 'Good to know before you go', rulesNote: 'Passes and the rules visitors most often get fined for. Rules change: check the linked page.', wx: 'Weather now and this week', wxNote: 'Forecast, UV, air and sea from Open-Meteo, read by your browser when you open the page (kept for an hour).', wxCredit: 'Weather data by', wxCams: 'air quality from the Copernicus Atmosphere Monitoring Service (CAMS)',
    spotsH: 'Places to see and eat nearby', spotAll: (n) => `Show all ${n}`, spotK: { landmark: 'Landmarks', attraction: 'Things to do', restaurant: 'Places to eat', cafe: 'Coffee' },
    liveOpen: 'See them on the map', loading: 'Loading…', liveNone: 'No warnings or road incidents within 60 km in the latest update.',
    verdict: { best: 'Best time', good: 'Good', wet: 'Wet season', hot: 'Hot', cool: 'Cool' },
    why: 'Best time = average highs of 20–32°, under 80 mm of rain, fewer than 3 days of 35° or more a year, and no stinger or cyclone season. Wet season = over 200 mm of rain in the month. Hot = highs of 35° or more. Cool = highs under 16°.',
    hi: 'Average high', lo: 'Average low', rain: 'Rain', wet: (n) => `${n} rain days`, sunL: 'Sunshine', perDay: 'a day',
    crowds: 'Holidays and crowds', school: (st, a, b) => `${st} school holidays ${a} – ${b}`, schoolNone: (st) => `No ${st} school holidays.`, busy: 'Busy',
    see: 'What’s on', risks: 'Seasonal risks', risksNone: 'No seasonal risk this month beyond the usual care.', allYear: 'all year',
    comments: 'Visitors’ notes', commentsNone: 'No notes yet. Been there in this season? Tell other travellers what it was like.',
    cmLabel: 'Your note (what month you went, what it was like)', cmSend: 'Send', cmSent: 'Thanks. Notes appear here after a quick check.',
    cmFail: 'It didn’t send. Please try again later.', cmFine: 'Notes are checked before they appear. No account needed; please don’t include personal details.',
    sources: 'Sources', climate: (y) => `Climate: averages for ${y} from the Open-Meteo historical weather API (ERA5 reanalysis, CC BY 4.0). Modelled for the area, so they can differ by a degree or two from the airport station. Contains modified Copernicus Climate Change Service information.`,
    photo: 'Photo', resized: 'resized', date: (d) => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }),
    sum: (c, m) => `Typical day: high ${Math.round(c.hi[m])}°, low ${Math.round(c.lo[m])}°. ${c.rain[m]} mm of rain over ${c.wet[m]} days.${c.max ? ` Hottest day on record ${Math.round(c.max[m])}°${c.hot?.[m] ? `, about ${c.hot[m]} day${c.hot[m] === 1 ? '' : 's'} of 35° or more a year` : ''} (${c.years}).` : ''}`,
  },
  zh: {
    title: (n) => `${n}什么时候去最好？每月天气、水母季和人流`,
    desc: (n) => `${n}每个月适不适合去：气温、降雨、水母、旋风、学校假期，以及现在正在生效的警告，资料来自官方。`,
    h1: (n) => `什么时候去${n}`, allPlaces: '全部目的地', cue: '往下看每个月的情况', site: '维州安居地图', map: '打开地图',
    now: (m) => `${m}概况`, year: '每月一览', pick: '选一个月份', live: '附近最近的警告', liveNote: '方圆 60 公里内的应急事件和道路事故，来自维州安居地图汇总的官方数据。',
    parksLinkH: '公园警报和关闭', parksLinkNote: '关闭情况经常变，出发前请看一下公园管理机构的页面。', rulesH: '出发前须知', rulesNote: '门票，以及游客最常被罚款的规定。规定会变，请以链接里的官方页面为准。', wx: '现在的天气和未来一周', wxNote: '天气预报、紫外线、空气和海水数据来自 Open-Meteo，打开页面时由你的浏览器读取（保留一小时）。', wxCredit: '天气数据：', wxCams: '空气质量来自哥白尼大气监测服务（CAMS）',
    spotsH: '附近玩什么、吃什么', spotAll: (n) => `显示全部 ${n} 个`, spotK: { landmark: '地标', attraction: '景点', restaurant: '餐厅', cafe: '咖啡' },
    liveOpen: '在地图上看', loading: '加载中…', liveNone: '最近一次更新时，方圆 60 公里内没有警告或道路事故。',
    verdict: { best: '最佳', good: '适合', wet: '雨季', hot: '炎热', cool: '偏冷' },
    why: '最佳 = 平均最高气温 20–32°、降雨少于 80 毫米、每年 35° 以上的日子少于 3 天，而且不在水母季或旋风季。雨季 = 当月降雨超过 200 毫米。炎热 = 最高气温 35° 以上。偏冷 = 最高气温低于 16°。',
    hi: '平均最高', lo: '平均最低', rain: '降雨', wet: (n) => `${n} 天下雨`, sunL: '日照', perDay: '每天',
    crowds: '假期和人流', school: (st, a, b) => `${st}学校假期 ${a} 至 ${b}`, schoolNone: (st) => `没有${st}学校假期。`, busy: '人多',
    see: '当季看点', risks: '季节风险', risksNone: '这个月没有特别的季节风险，正常注意安全即可。', allYear: '全年',
    comments: '游客留言', commentsNone: '还没有留言。这个季节去过？告诉其他游客那时候怎么样。',
    cmLabel: '你的留言（几月去的，感觉怎么样）', cmSend: '发送', cmSent: '谢谢。留言审核后会显示在这里。',
    cmFail: '没发送成功，请稍后再试。', cmFine: '留言审核后才会显示。不用注册账号；请不要写个人信息。',
    sources: '资料来源', climate: (y) => `天气：${y} 年的平均值，来自 Open-Meteo 历史天气数据（ERA5 再分析，CC BY 4.0）。这是按区域模拟的数据，和机场气象站可能相差一两度。包含经过处理的哥白尼气候变化服务（C3S）数据。`,
    photo: '图片', resized: '已缩放', date: (d) => `${d.getMonth() + 1}月${d.getDate()}日`,
    sum: (c, m) => `平均每天最高 ${Math.round(c.hi[m])}°，最低 ${Math.round(c.lo[m])}°；降雨 ${c.rain[m]} 毫米，共 ${c.wet[m]} 天。${c.max ? `记录里最热的一天 ${Math.round(c.max[m])}°${c.hot?.[m] ? `，每年约 ${c.hot[m]} 天达到 35° 以上` : ''}（${c.years}）。` : ''}`,
  },
};

// Simple on purpose, and the page says what each word means. A place whose best months are not about
// mild weather (the snowfields in winter) lists them in its own file as best, with the reason shown.
const SEASONAL = new Set(['stinger', 'cyclone']); // risks that keep a month from being "best"
const plain = (c, m) => (c.rain[m] > 200 ? 'wet' : c.hi[m] >= 35 ? 'hot' : c.hi[m] < 16 ? 'cool' : '');
const verdict = (d, c, m) => (d.best?.includes(m + 1) ? 'best'
  : plain(c, m) || (c.rain[m] < 80 && c.hi[m] >= 20 && c.hi[m] <= 32 && !(c.hot?.[m] >= 3) && !hazardsIn(d, m).some((h) => SEASONAL.has(h.key)) ? 'best' : 'good'));
// Risks with a season (or a peak inside a year-round risk) get a dot on the month strip.
const dotted = (d) => d.hazards.filter((x) => x.months.length < 12);
const hazardsIn = (d, m) => d.hazards.filter((h) => h.months.includes(m + 1));
const day = (s) => new Date(`${s}T00:00:00Z`);
// The next time this month comes round, from the build date: December now, then January next year, and so on.
const yearFor = (m, now) => (m >= now.getUTCMonth() ? now.getUTCFullYear() : now.getUTCFullYear() + 1);
function holidaysIn(d, m, now) {
  const y = yearFor(m, now), a = Date.UTC(y, m, 1), b = Date.UTC(y, m + 1, 0);
  const school = d.holidays.school.map(([s, e]) => [day(s), day(e)]).filter(([s, e]) => +s <= b && +e >= a);
  const days = school.reduce((n, [s, e]) => n + Math.max(0, (Math.min(+e, b) - Math.max(+s, a)) / 864e5 + 1), 0);
  const pub = d.holidays.public.filter(([s]) => +day(s) >= a && +day(s) <= b);
  return { y, school, days, pub };
}

// One destination's file, with the shared parts filled in.
function place(slug) {
  const d = read(`${slug}.json`);
  // School and public holidays are per state; a regional day (a show holiday) lists the places it applies to.
  const hol = read('holidays.json')[d.state];
  d.holidays = { ...hol, public: hol.public.filter((x) => !x[3]?.only || x[3].only.includes(slug)) };
  // Risks shared by several places live in hazards.json and are named by id; a place can also write its own.
  const HZ = read('hazards.json');
  d.hazards = (d.hazards || []).map((x) => (typeof x === 'string' ? HZ[x] : x));
  if (d.hazards.some((x) => !x)) throw new Error(`${slug}: unknown hazard id`);
  // Seasonal sights (whales, wildflowers, aurora) and wildlife cautions (magpies, snakes, ticks) list their places.
  const HL = Object.values(read('highlights.json')).filter((x) => x.places?.includes(slug));
  d.hazards.push(...HL.filter((x) => x.kind === 'caution').map((x) => ({ ...x, key: 'wildlife' })));
  d.highlights = HL.filter((x) => x.kind === 'highlight');
  // Landmarks, attractions and restaurants with their own page: listed under the place, or pinned within 40 km of it.
  d.spots = Object.entries(read('highlights.json')).filter(([id, h]) => spotPageOf(id, h) && (h.places?.includes(slug) || (!h.places?.length && h.at && d.at && km(h.at, d.at) <= 40)))
    .map(([id, h]) => ({ ...h, id, page: spotPageOf(id, h) })); // events, landmarks and restaurants live in the map's travel mode (travel.json)
  // Rules visitors get fined for (drones, fruit at state borders, beach driving) and park passes; general ones last.
  const order = (k) => (k.startsWith('national-park-fees') ? 0 : k.startsWith('beach') ? 1 : k.startsWith('biosecurity') ? 2 : k === 'drones-casa' ? 4 : 3);
  // Park alerts: no park agency publishes them under terms that let us copy them, so each place links to its
  // agency's alerts page (parkpages.json; Kakadu, Uluru and Namadgi have their own).
  { const pp = existsSync(new URL('parkpages.json', dir)) ? read('parkpages.json') : {}; d.parkPage = pp.byPlace?.[slug] || pp[d.state] || null; }
  d.rules = Object.entries(read('rules.json')).filter(([, x]) => x.places.includes(slug)).sort(([a], [b]) => order(a) - order(b)).map(([, x]) => x);
  return d;
}

export function travelPage(slug, lang, { site = '', now = new Date() } = {}) {
  const d = place(slug);
  const c = read('climate.json')[slug], cm = read('comments.json')[slug] || [];
  const t = L[lang], zh = lang === 'zh', name = d.name[lang], st = STATES[lang][d.state];
  const base = zh ? '/zh' : '', path = `${base}/travel/${slug}/`, url = `${site}${path}`;
  const cur = now.getUTCMonth();
  const img = `/travel/img/${d.photo.file}.jpg`;

  const ribbonMax = Math.max(...c.rain, 1);
  const ribbon = MON[lang].map((mn, m) => {
    const v = verdict(d, c, m), hz = hazardsIn(d, m), h = holidaysIn(d, m, now);
    return `<a class="tv-m v-${v}${m === cur ? ' on' : ''}" href="#m${m + 1}" data-m="${m + 1}" data-v="${v}" data-rain="${c.rain[m]}" aria-label="${esc(MONTH[lang][m])}: ${esc(t.verdict[v])}">
      <span class="tv-mn">${mn}</span><b>${Math.round(c.hi[m])}°</b>
      <span class="tv-rain"><i style="height:${Math.max(4, (c.rain[m] / ribbonMax) * 100)}%"></i></span><small>${c.rain[m]}</small>
      <span class="tv-tags">${hz.filter((x) => dotted(d).includes(x)).map((x) => `<i class="hz-${x.key}" title="${esc(x.name[lang])}"></i>`).join('')}${h.days >= 7 ? `<i class="hz-busy" title="${esc(t.busy)}"></i>` : ''}${d.highlights.some((x) => x.months.length < 12 && x.months.includes(m + 1)) ? `<i class="hz-see" title="${esc(t.see)}"></i>` : ''}</span></a>`;
  }).join('');
  const legend = `<p class="tv-legend"><span><i class="v-best"></i>${t.verdict.best}</span><span><i class="v-good"></i>${t.verdict.good}</span>${['wet', 'hot', 'cool'].filter((v) => MON.en.some((_, m) => verdict(d, c, m) === v)).map((v) => `<span><i class="v-${v}"></i>${t.verdict[v]}</span>`).join('')}
    ${dotted(d).map((x) => `<span><i class="hz-${x.key}"></i>${esc(x.name[lang])}</span>`).join('')}<span><i class="hz-busy"></i>${t.busy}</span>${d.highlights.some((x) => x.months.length < 12) ? `<span><i class="hz-see"></i>${t.see}</span>` : ''}</p>`;

  const months = MONTH[lang].map((mn, m) => {
    const v = verdict(d, c, m), hz = hazardsIn(d, m), h = holidaysIn(d, m, now);
    const all = d.hazards.filter((x) => x.all && !x.months.includes(m + 1)); // all-year risks, outside their peak months
    return `<section class="tv-month${m === cur ? ' on' : ''}" id="m${m + 1}" data-m="${m + 1}">
      <header><h3>${zh ? `${h.y} 年 ${m + 1} 月` : `${esc(mn)} <small>${h.y}</small>`}</h3><span class="tv-v v-${v}">${t.verdict[v]}</span></header>
      <p class="tv-sum">${t.sum(c, m)}</p>
      <dl class="tv-clim"><div><dt>${t.hi}</dt><dd>${c.hi[m]}°</dd></div><div><dt>${t.lo}</dt><dd>${c.lo[m]}°</dd></div>
        <div><dt>${t.rain}</dt><dd>${c.rain[m]} mm<small>${t.wet(c.wet[m])}</small></dd></div><div><dt>${t.sunL}</dt><dd>${c.sun[m]} h<small>${t.perDay}</small></dd></div></dl>
      <h4>${t.crowds}</h4>
      <ul class="tv-list">${h.school.length ? h.school.map(([s, e]) => `<li>${t.school(SHORT[lang][d.state], t.date(s), t.date(e))}${h.days >= 7 ? ` · <b>${t.busy}</b>` : ''}</li>`).join('') : `<li class="mut">${t.schoolNone(SHORT[lang][d.state])}</li>`}
        ${h.pub.map(([s, en, z]) => `<li>${t.date(day(s))} · ${esc(zh ? z : en)}</li>`).join('')}</ul>
      ${d.highlights.some((x) => x.months.includes(m + 1)) ? `<h4>${t.see}</h4><ul class="tv-list tv-see">${d.highlights.filter((x) => x.months.includes(m + 1)).map((x) => `<li><b>${esc(x.name[lang])}</b>${zh ? '：' : ': '}${esc(x.text[lang])} <a href="${esc(x.source.url)}" target="_blank" rel="noopener">${esc(x.source.name)} ↗</a></li>`).join('')}</ul>` : ''}
      <h4>${t.risks}</h4>
      ${[...hz, ...all].length ? `<div class="tv-risks">${[...hz, ...all].map((x) => `<div class="tv-risk hz-${x.key}"><b>${esc(x.name[lang])}${x.all && !hz.includes(x) ? ` · ${t.allYear}` : ''}</b><p>${esc(x.text[lang])} <a href="${esc(x.source.url)}" target="_blank" rel="noopener">${esc(x.source.name)} ↗</a></p></div>`).join('')}</div>` : `<p class="mut">${t.risksNone}</p>`}
    </section>`;
  }).join('');

  const v0 = verdict(d, c, cur);
  const nowCard = `<div class="tv-now v-${v0}"><span class="tv-v v-${v0}">${t.verdict[v0]}</span><h2>${t.now(MONTH[lang][cur])}</h2>
    <p>${t.sum(c, cur)} ${hazardsIn(d, cur).map((x) => esc(x.name[lang])).join(zh ? '、' : ', ')}${hazardsIn(d, cur).length ? (zh ? '。' : '.') : ''}</p>
    ${d.highlights.some((x) => x.months.includes(cur + 1)) ? `<p class="tv-nowsee"><b>${t.see}</b> ${d.highlights.filter((x) => x.months.includes(cur + 1)).map((x) => esc(x.name[lang])).join(zh ? '、' : ', ')}</p>` : ''}</div>`;

  const comments = notesBox(slug, cm, t);

  const wx = `<section class="tv-box tv-wx" id="wx" data-at="${d.at.join(',')}" data-lang="${lang}"${d.coast ? ' data-coast="1"' : ''}><h2>${t.wx}</h2>
    <div class="tv-wxin"><p class="mut">${t.loading}</p></div><p class="mut fine">${t.wxNote} ${t.wxCredit} <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>; ${t.wxCams}.</p></section>`;

  const rules = d.rules.length ? `<section class="tv-box tv-rules" id="rules"><h2>${t.rulesH}</h2><p class="mut">${t.rulesNote}</p>
    <ul class="tv-list tv-rl">${d.rules.map((x) => `<li><b>${esc(x.name[lang])}</b><p>${esc(x.text[lang])} <a href="${esc(x.source.url)}" target="_blank" rel="noopener">${esc(x.source.name)} ↗</a></p></li>`).join('')}</ul></section>` : '';

  const near = encodeURIComponent(`${d.name.en}|${d.state}|50`);
  // VIC pages: we carry no VicEmergency feed in 1.0, so the box links to the official one instead of showing our own (empty) list.
  const vicEm = d.state === 'VIC' ? (zh ? '出发前在 VicEmergency 查看当地的火灾、洪水和其他警告。' : 'Before you go, check VicEmergency for fire, flood and other warnings in the area.') : '';
  const live = d.state === 'VIC' ? `<section class="tv-box tv-livebox"><h2>${t.live}</h2><p>${vicEm} <a href="https://emergency.vic.gov.au/" target="_blank" rel="noopener">VicEmergency ↗</a></p>${d.parkPage ? `<div class="tv-parks tv-parklink"><h3>${t.parksLinkH}</h3><p><a href="${esc(d.parkPage.url)}" target="_blank" rel="noopener">${esc(d.parkPage.name[lang])} ↗</a></p><p class="mut fine">${t.parksLinkNote}</p></div>` : ''}</section>`
    : `<section class="tv-box tv-livebox" id="live" data-at="${d.at.join(',')}" data-lang="${lang}"><h2>${t.live}</h2><p class="mut">${t.liveNote} <span class="tv-upd"></span></p>
    <div class="tv-live"><p class="mut">${t.loading}</p></div><p class="tv-live-none" hidden>${t.liveNone}</p>${d.parkPage ? `<div class="tv-parks tv-parklink"><h3>${t.parksLinkH}</h3><p><a href="${esc(d.parkPage.url)}" target="_blank" rel="noopener">${esc(d.parkPage.name[lang])} ↗</a></p><p class="mut fine">${t.parksLinkNote}</p></div>` : ''}
    <a class="btn ghost" href="${base}/live/?near=${near}">${t.liveOpen} →</a></section>`;

  const jsonLd = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'TouristDestination', name: d.name.en, alternateName: d.name.zh, description: d.intro[lang], image: `${site}${img}`,
      geo: { '@type': 'GeoCoordinates', latitude: d.at[0], longitude: d.at[1] }, containedInPlace: { '@type': 'State', name: STATES.en[d.state] } },
    { '@type': 'WebPage', url, name: t.title(name), inLanguage: zh ? 'zh-Hans' : 'en', isPartOf: { '@type': 'WebSite', name: 'SettleMap Victoria', url: `${site}/` } }] };

  return shell({ lang, title: t.title(name), desc: t.desc(name), path: `/travel/${slug}/`, site, jsonLd, img, script: '/travel.js', body: `
    <div class="tv-wrap">
      <header class="tv-hero"><img src="${img}" srcset="/travel/img/${d.photo.file}-800.jpg 800w, ${img} 1600w" sizes="100vw" alt="${esc(d.photo.alt[lang])}" width="1600" height="1200" fetchpriority="high">
        <div class="tv-head"><p class="tv-eyebrow"><a href="${base}/travel/">${esc(t.allPlaces)}</a> · ${esc(st)}</p><h1>${esc(t.h1(name))}</h1><p>${esc(d.intro[lang])}</p><a class="tv-cue" href="#year">${esc(t.cue)}<span aria-hidden="true">↓</span></a></div>
        <small class="tv-credit">${t.photo}: <a href="${esc(d.photo.source)}" target="_blank" rel="noopener">${esc(d.photo.author)}</a>, <a href="${esc(d.photo.licenceUrl)}" target="_blank" rel="noopener">${esc(d.photo.licence)}</a></small></header>
      <div class="tv-main">
      <section class="tv-box tv-year" id="year"><h2>${t.year}</h2><nav class="tv-ribbon" aria-label="${t.pick}">${ribbon}</nav>${legend}<p class="mut fine">${d.bestWhy ? `${esc(d.bestWhy[lang])} ` : ''}${t.why}</p>
        <div class="tv-months">${months}</div></section>
      ${rules}
      </div>
      <div class="tv-side">
      ${nowCard}
      ${wx}
      ${live}
      ${comments}
      </div>
      ${d.spots.length ? `<section class="tv-box tv-spotlist"><h2>${t.spotsH}</h2>${['landmark', 'attraction', 'restaurant', 'cafe'].filter((k) => d.spots.some((x) => x.kind === k)).map((k) => ((all) => `<h3>${t.spotK[k]} · ${all.length}</h3><ul class="tv-spots">${all.slice(0, 8).map((x) => spotCard(x, lang, base)).join('')}</ul>`
          + (all.length > 8 ? `<details class="tv-sp-more"><summary>${t.spotAll(all.length)}</summary><ul class="tv-spots">${all.slice(8).map((x) => spotCard(x, lang, base)).join('')}</ul></details>` : ''))(d.spots.filter((x) => x.kind === k))).join('')}</section>` : ''}
      <details class="tv-src"><summary>${t.sources}</summary><ul>
        <li>${t.climate(c.years)} <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo ↗</a></li>
        ${[...d.holidays.sources, ...[...new Map([...d.hazards, ...d.highlights, ...d.rules].map((x) => [x.source.url, x.source])).values()]].map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)} ↗</a></li>`).join('')}
        <li>${t.photo}: <a href="${esc(d.photo.source)}" target="_blank" rel="noopener">${esc(d.photo.author)}, Wikimedia Commons</a> (${esc(d.photo.licence)}, ${t.resized})</li></ul></details>
    </div>` });
}

// The Travel section of the map (/travel/): every place with its month-by-month verdict, for the list and pins.
// Places without climate data yet are left out, as on the old index page.
// One highlight as the list carries it: enough for a month chip or a pin, with its source.
// Commons photos for spots, from scripts/spot-photos.mjs; credit and licence travel with them.
const spotPhoto = (id) => { const x = read('spot-photos.json')?.[id]; return x ? { photo: { src: x.thumb, credit: x.author, licence: x.licence, licenceUrl: x.licenceUrl, page: x.page, title: x.title } } : {}; };
// Landmarks, attractions and restaurants have their own page (scripts/spots.mjs): /see/<page>/.
// A spot as a card: its Commons photo when there is one (a smaller copy, credited on the card), name and a
// short line, the whole card linking to the spot's own page.
const spotCard = (x, lang, base) => {
  const ph = read('spot-photos.json')?.[x.page] || read('spot-photos.json')?.[x.id];
  const img = ph ? `<span class="tv-sp-img"><img src="${esc(ph.thumb.replace(/\/\d+px-/, '/500px-'))}" alt="" loading="lazy" decoding="async" width="500" height="313"><small>${esc(ph.author || '')} · ${esc(ph.licence || '')}</small></span>` : '';
  return `<li${ph ? '' : ' class="tv-sp-txt"'}><a href="${base}/see/${x.page}/">${img}<b>${esc(x.name[lang])}</b><span class="tv-sp-t">${esc(x.text[lang])}</span></a></li>`;
};
const spotPageOf = (id, h) => (['landmark', 'attraction', 'restaurant', 'cafe'].includes(h.kind) && h.text ? id.replace(/^(see|eat)-/, '') : null);
const seeItem = (id, h) => ({ id, ...(spotPageOf(id, h) ? { page: spotPageOf(id, h) } : {}), ...spotPhoto(id), kind: h.kind, months: h.months, name: h.name, ...(h.text ? { text: h.text } : {}), ...(h.basis ? { basis: h.basis } : {}), ...(h.at ? { at: h.at } : {}), ...(h.approx ? { approx: true } : {}), src: h.source?.url || null });

export function travelList() {
  const clim = read('climate.json');
  const HL = Object.entries(read('highlights.json')).filter(([, h]) => h.kind !== 'caution');
  return { spots: HL.filter(([, h]) => !h.places?.length && h.at).map(([id, h]) => seeItem(id, h)), places: travelSlugs().filter((slug) => clim[slug]).map((slug) => {
    const d = place(slug), c = clim[slug];
    return { slug, see: HL.filter(([, h]) => h.places?.includes(slug)).map(([id, h]) => seeItem(id, h)), name: d.name, state: d.state, at: d.at, img: d.photo.file, v: MON.en.map((_, m) => verdict(d, c, m)),
      hi: c.hi.map(Math.round), rain: c.rain.map(Math.round), credit: { author: d.photo.author, source: d.photo.source, licence: d.photo.licence, licenceUrl: d.photo.licenceUrl } };
  }) };
}

// The page frame every travel page shares: head, the site's floating top bar, then the body.
// Visitors' notes: approved ones from content/travel/comments.json (keyed by destination slug, or "see/<slug>" for a
// spot page), then a form that sends to the site's private Google Form (public/travel.js). t: the page's words.
export function notesBox(key, cm, t, over = {}) {
  const w = { ...t, ...over };
  return `<section class="tv-box tv-notes" id="notes"><h2>${w.comments}</h2>
    ${cm.length ? cm.map((x) => `<blockquote><p>${esc(x.text)}</p><cite>${esc(x.month || '')}${x.name ? ` · ${esc(x.name)}` : ''}</cite></blockquote>`).join('') : `<p class="mut">${w.commentsNone}</p>`}
    <form class="tv-form" id="tvForm" data-slug="${esc(key)}"><label>${w.cmLabel}<textarea name="message" required maxlength="2000" rows="4"></textarea></label>
      <label class="tv-hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
      <p class="fine">${w.cmFine}</p><button class="btn" type="submit">${w.cmSend}</button><p class="tv-sent" role="status" hidden data-ok="${esc(w.cmSent)}" data-fail="${esc(w.cmFail)}"></p></form></section>`;
}
export const travelWords = (lang) => L[lang];

// bg: the page's data for its background (public/lib/mosaic.js): tone names a colour, density 0..1 makes the facets smaller.
export function shell({ lang, title, desc, path, site, jsonLd, img, script, body, nav = 'travel', bg = {} }) {
  const zh = lang === 'zh', base = zh ? '/zh' : '', url = `${site}${base}${path}`;
  const TT = T[zh ? 'zh-Hans' : 'en']; // the site's own words for the header
  return `<!DOCTYPE html>
<html lang="${zh ? 'zh-Hans' : 'en'}">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://unpkg.com 'unsafe-hashes' 'sha256-MhtPZXr7+LpJUY5qtMutB+qWfQtMaPccfe7QXtCcEYc='; style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://unpkg.com https://data.ballarat.vic.gov.au https://nominatim.openstreetmap.org https://tiles.openfreemap.org https://mapprod3.environment.nsw.gov.au https://opendata.maps.vic.gov.au https://public-services.slip.wa.gov.au https://docs.google.com https://safemapaustralia.goatcounter.com https://api.open-meteo.com https://air-quality-api.open-meteo.com https://marine-api.open-meteo.com; worker-src 'self' blob:; child-src blob:; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; form-action 'self' https://docs.google.com"><meta name="referrer" content="strict-origin-when-cross-origin">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
  <meta name="twitter:card" content="summary_large_image">
  ${site ? `<link rel="canonical" href="${url}"><meta property="og:url" content="${url}">${img ? `<meta property="og:image" content="${site}${img}">` : ''}
  <link rel="alternate" hreflang="en" href="${site}${path}"><link rel="alternate" hreflang="zh-Hans" href="${site}/zh${path}"><link rel="alternate" hreflang="x-default" href="${site}${path}">` : ''}
  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
  <script src="/lib/theme.js"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Figtree:wght@400;500;600;700&display=swap" media="print" onload="this.media='all'">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/travel.css">
  <script defer data-goatcounter="https://safemapaustralia.goatcounter.com/count" data-goatcounter-settings='{"no_onload":true}' src="/count.js"></script>
  <script type="module" src="${script}"></script>
</head>
<body data-mode="${nav === 'travel' ? 'travel' : 'safety'}" data-bg-seed="${path}"${bg.tone ? ` data-bg-tone="${bg.tone}"` : ''}${bg.density != null ? ` data-bg-density="${Math.round(bg.density * 100) / 100}"` : ''}>
  <header class="top">
    <a class="brand" href="${base}/"><img class="logo" src="/logo.svg" alt="" width="34" height="34"><span class="brand-text"><span class="brand-row"><strong>${esc(TT.title)}</strong></span><small>${esc(TT.tagline)}</small></span></a>
    <nav class="secnav" aria-label="Sections"><a href="${base}/"${nav === 'safety' ? ' class="on" aria-current="page"' : ''}>${esc(TT.modeSafe || TT.tabs.safety)}</a><a href="${base}/travel/"${nav === 'travel' ? ' class="on" aria-current="page"' : ''}>${esc(TT.tvGo)}</a></nav>
    <div class="top-right"><a class="toplink tl-tool${path === '/me/' ? ' on' : ''}" href="${base}/me/">${esc(TT.me.nav)}</a><a class="toplink tl-tool${path === '/disruptions/' || path === '/ontime/' ? ' on' : ''}" href="${base}/disruptions/">${esc(TT.dz.nav)}</a><a class="toplink tl-tool${path === '/commute/' ? ' on' : ''}" href="${base}/commute/">${esc(TT.navCommute)}</a><a class="toplink tl-tool${path === '/compare/' ? ' on' : ''}" href="${base}/compare/">${esc(TT.navCompare)}</a><a class="toplink tl-tool${path === '/fuel/' ? ' on' : ''}" href="${base}/fuel/">${esc(TT.navFu)}</a><a class="toplink" href="${base}/sources/">${esc(TT.navSources)}</a><a class="toplink" href="${base}/about/">${esc(TT.navAbout)}</a>
      <div class="lang" id="lang"><a href="${path}"${zh ? '' : ' class="on" aria-current="true"'}>EN</a><a href="/zh${path}"${zh ? ' class="on" aria-current="true"' : ''}>中文</a></div></div>
  </header>
  <nav class="mnav" aria-label="${esc(TT.mnavLab)}">${[['me', TT.mnav.me], ['disruptions', TT.mnav.pt], ['commute', TT.mnav.commute], ['compare', TT.mnav.compare], ['fuel', TT.mnav.fuel]].map(([k, n]) => `<a href="${base}/${k}/"${path === `/${k}/` || (k === 'disruptions' && path === '/ontime/') ? ' aria-current="page"' : ''}>${esc(n)}</a>`).join('')}</nav>
  <main>${body}
  </main>
</body>
</html>
`;
}
