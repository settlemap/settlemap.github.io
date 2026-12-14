// One page per landmark, attraction and restaurant in content/travel/highlights.json: /see/<slug>/ in English,
// /zh/see/<slug>/ in Chinese. Plain HTML that search engines and link previews read without JavaScript.
// Only what the highlight file says, with its own source: no ratings, no copied reviews, no invented hours.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { shell, notesBox, travelWords } from './travel.mjs';
import { km } from '../public/lib/labels.js';

const dir = new URL('../content/travel/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const SPOT_KINDS = ['landmark', 'attraction', 'restaurant', 'cafe'];
// The page address: the highlight id without its list prefix (see-, eat-).
export const spotSlug = (id) => id.replace(/^(see|eat)-/, '');

/** Every spot that gets a page: { slug: [id, highlight] }. Two ids that would share a slug is a content error. */
export function spots() {
  const out = {};
  for (const [id, h] of Object.entries(read('highlights.json'))) {
    if (!SPOT_KINDS.includes(h.kind) || !h.text) continue;
    const s = spotSlug(id);
    if (out[s]) throw new Error(`spot slug ${s} used by ${out[s][0]} and ${id}`);
    out[s] = [id, h];
  }
  return out;
}
export const spotSlugs = () => Object.keys(spots());

// Suburb centres, for "in <suburb>" and the link to its page. Read once; empty when the suburb data isn't built.
let SUBS = null;
function suburbs() {
  if (SUBS) return SUBS;
  const d = new URL('../data/suburbs/vic/', import.meta.url);
  SUBS = existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => { try { const r = JSON.parse(readFileSync(new URL(f, d), 'utf8')); return r.centre ? { slug: f.slice(0, -5), name: r.name, at: r.centre } : null; } catch { return null; } }).filter(Boolean) : [];
  return SUBS;
}
export function nearestSuburb(at) {
  let best = null;
  for (const s of suburbs()) { const d = km(at, s.at); if (!best || d < best.d) best = { ...s, d }; }
  return best && best.d <= 15 ? best : null;
}

const KIND = { en: { landmark: 'Landmark', attraction: 'Things to do', restaurant: 'Place to eat', cafe: 'Café' }, zh: { landmark: '地标', attraction: '景点', restaurant: '餐厅', cafe: '咖啡' } };
const MONTH = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], zh: Array.from({ length: 12 }, (_, i) => `${i + 1}月`) };
const L = {
  en: {
    title: (n, k) => `${n}: what it is, where, and the official site · ${k}`,
    desc: (n, t) => `${n}. ${t}`.slice(0, 300),
    all: 'Where to go', cue: 'See the details', when: 'When', allYear: 'All year', months: (m) => m, where: 'Where', inSub: (s, d) => `${s}, ${d} km from the suburb centre`,
    subPage: (s) => `About living in ${s}`, map: 'Open in OpenStreetMap', site: 'Official site', basis: 'Why it’s listed', listed: (n) => `Listed by ${n}`, notesNone: 'No notes yet. Been here? Tell others what it was like and when is a good time to go.', notesLabel: { eat: 'Your note (when you went, what you had, how it was)', see: 'Your note (when you went, how it was, any tips)' }, mStyle: { restaurant: 'Food and style', other: 'What you’ll see' }, mBest: 'Best time to go', mHours: 'Opening hours', mTips: 'Good to know', pick: 'Our own pick: not on an official list',
    region: (n) => `When to visit ${n}`, check: 'Opening hours, prices and bookings change: check the official site before you go.',
    noRatings: 'We don’t copy ratings or reviews from other sites.', photo: 'Photo', sources: 'Sources', approx: 'approximate location',
  },
  zh: {
    title: (n, k) => `${n}：介绍、位置和官网 · ${k}`,
    desc: (n, t) => `${n}。${t}`.slice(0, 200),
    all: '去哪玩', cue: '往下看详情', when: '什么时候去', allYear: '全年', months: (m) => m, where: '在哪里', inSub: (s, d) => `${s}，离区中心 ${d} 公里`,
    subPage: (s) => `${s} 这个区怎么样`, map: '在 OpenStreetMap 上看', site: '官网', basis: '为什么收录', listed: (n) => `${n} 收录`, notesNone: '还没有留言。去过？告诉大家怎么样、什么时候去比较好。', notesLabel: { eat: '你的留言（什么时候去的，点了什么，感觉怎么样）', see: '你的留言（什么时候去的，感觉怎么样，有什么建议）' }, mStyle: { restaurant: '风味和特色', other: '看点' }, mBest: '什么时候去最好', mHours: '开放时间', mTips: '实用信息', pick: '站长推荐，不在官方榜单上',
    region: (n) => `什么时候去${n}`, check: '开放时间、价格和预订会变，出发前请看官网。',
    noRatings: '我们不搬运别的网站的评分和评价。', photo: '图片', sources: '资料来源', approx: '大概位置',
  },
};

export function spotPage(slug, lang, { site = '' } = {}) {
  const [id, h] = spots()[slug] || [];
  if (!h) throw new Error(`no spot ${slug}`);
  const zh = lang === 'zh', t = L[lang], base = zh ? '/zh' : '', name = h.name[lang] || h.name.en, text = h.text[lang] || h.text.en;
  const photo = read('spot-photos.json')[id] || null;
  const sub = h.at ? nearestSuburb(h.at) : null;
  const place = h.places?.[0] && existsSync(new URL(`${h.places[0]}.json`, dir)) ? read(`${h.places[0]}.json`) : null;
  const months = h.months?.length && h.months.length < 12 ? h.months.map((m) => MONTH[lang][m - 1]).join(zh ? '、' : ', ') : t.allYear;
  const path = `/see/${slug}/`;
  const type = h.kind === 'restaurant' ? 'Restaurant' : h.kind === 'cafe' ? 'CafeOrCoffeeShop' : h.kind === 'landmark' ? 'LandmarksOrHistoricalBuildings' : 'TouristAttraction';
  const jsonLd = { '@context': 'https://schema.org', '@graph': [
    { '@type': type, name: h.name.en, alternateName: h.name.zh, description: h.text.en, ...(h.source?.url ? { url: h.source.url } : {}), ...(photo ? { image: photo.thumb } : {}),
      ...(h.at ? { geo: { '@type': 'GeoCoordinates', latitude: h.at[0], longitude: h.at[1] } } : {}) },
    { '@type': 'WebPage', url: `${site}${base}${path}`, name: t.title(name, KIND[lang][h.kind]), inLanguage: zh ? 'zh-Hans' : 'en', isPartOf: { '@type': 'WebSite', name: 'SettleMap Australia', url: `${site}/` } }] };
  const srcs = [h.source, h.basis, h.basis2].filter((x) => x?.url);
  const body = `
    <div class="tv-wrap sp-wrap">
      <header class="tv-hero sp-hero${photo ? '' : ' sp-nophoto'}">${photo ? `<img src="${esc(photo.thumb)}" alt="${esc(name)}" width="1600" height="1067" fetchpriority="high">` : ''}
        <div class="tv-head"><p class="tv-eyebrow"><a href="${base}/travel/">${esc(t.all)}</a> · ${esc(KIND[lang][h.kind])}</p><h1>${esc(name)}</h1>${zh && h.name.en !== name ? `<p class="sp-alt">${esc(h.name.en)}</p>` : ''}<a class="tv-cue" href="#info">${esc(t.cue)}<span aria-hidden="true">↓</span></a></div>
        ${photo ? `<small class="tv-credit">${t.photo}: <a href="${esc(photo.page)}" target="_blank" rel="noopener">${esc(photo.author)}</a>, <a href="${esc(photo.licenceUrl)}" target="_blank" rel="noopener">${esc(photo.licence)}</a></small>` : ''}</header>
      <section class="tv-box sp-main" id="info">
        <p class="sp-text">${esc(text)}</p>
        <dl class="sp-facts">
          ${[[['restaurant', 'cafe'].includes(h.kind) ? t.mStyle.restaurant : t.mStyle.other, h.more?.style], [t.mBest, h.more?.best], [t.mHours, h.more?.hours], [t.mTips, h.more?.tips]].filter(([, v]) => v?.[lang === 'zh' ? 'zh' : 'en']).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v[zh ? 'zh' : 'en'])}</dd></div>`).join('')}
          ${months === t.allYear && h.more?.best ? '' : `<div><dt>${t.when}</dt><dd>${esc(months)}</dd></div>`}
          ${h.at ? `<div><dt>${t.where}</dt><dd>${sub ? `${esc(t.inSub(sub.name, Math.round(sub.d * 10) / 10))}${h.approx ? ` (${t.approx})` : ''}<br><a href="${base}/vic/${sub.slug}/">${esc(t.subPage(sub.name))} →</a>` : ''}
            <br><a href="https://www.openstreetmap.org/?mlat=${h.at[0]}&amp;mlon=${h.at[1]}#map=16/${h.at[0]}/${h.at[1]}" target="_blank" rel="noopener">${t.map} ↗</a></dd></div>` : ''}
          ${place ? `<div><dt>${esc(place.name[lang])}</dt><dd><a href="${base}/travel/${h.places[0]}/">${esc(t.region(place.name[lang]))} →</a></dd></div>` : ''}
        </dl>
        <p class="sp-cta">${h.source?.url ? `<a class="btn" href="${esc(h.source.url)}" target="_blank" rel="noopener">${t.site} ↗</a>` : ''}</p>
        <p class="mut fine">${t.check}</p>
        ${h.basis?.url ? `<p class="mut fine">${t.basis}: <a href="${esc(h.basis.url)}" target="_blank" rel="noopener">${esc(t.listed(h.basis.name))} ↗</a></p>` : h.pick ? `<p class="mut fine">${t.basis}: ${t.pick}</p>` : ''}
      </section>
      ${notesBox(`see/${slug}`, read('comments.json')[`see/${slug}`] || [], travelWords(lang), { commentsNone: t.notesNone, cmLabel: t.notesLabel[['restaurant', 'cafe'].includes(h.kind) ? 'eat' : 'see'] })}
      <section class="tv-src"><h2>${t.sources}</h2><ul>${srcs.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)} ↗</a></li>`).join('')}
        ${photo ? `<li>${t.photo}: <a href="${esc(photo.page)}" target="_blank" rel="noopener">${esc(photo.author)}, Wikimedia Commons</a> (${esc(photo.licence)})</li>` : ''}</ul></section>
    </div>`;
  return shell({ lang, title: t.title(name, KIND[lang][h.kind]), desc: t.desc(name, text), path, site, jsonLd, img: null, script: '/travel.js', body, bg: { tone: h.kind, density: .45 } });
}
