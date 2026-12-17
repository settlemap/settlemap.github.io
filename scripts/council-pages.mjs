// Council pages: /vic/council/<slug>/ (and /zh/) for each of Victoria's councils, plus a list at /vic/council/.
// Built from the suburb records and the council-level files (poker machines, liquor licences, EPA priority sites),
// so every figure here is one the suburb pages already show, summed or set side by side.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';
import { wasteView, fyShort, affLines } from '../public/lib/council-text.js';
import { zhPeriod } from '../public/lib/labels.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const num = (v, zh) => Number(v).toLocaleString(zh ? 'zh-CN' : 'en-AU');
const money = (v, zh) => `$${num(v, zh)}`;

function stats(c, zh, W, pk) {
  const out = [];
  if (c.pokies && pk) out.push([W.pkH, c.pokies.exp ? fill(W.pk, { a: money(c.pokies.perAdult, zh), s: money(pk.state.perAdult, zh), r: c.pokies.rank, n: pk.ranked, m: c.pokies.per1000 }) : W.pkNone, fill(W.pkSrc, { y: pk.fy })]);
  out.push([W.lqH, fill(W.lq, { b: num(c.liquor.bottle, zh), v: num(c.liquor.venue, zh), l: num(c.liquor.late, zh), f: num(c.liquor.food, zh) }), W.lqSrc]);
  out.push([W.psH, c.psr.length ? fill(c.psr.length === 1 ? W.ps1 : W.psN, { n: c.psr.length }) : W.ps0, W.psSrc]);
  return `<section class="tv-box" id="stats"><h2>${esc(W.statsH)}</h2><ul class="co-stats hl-l">${out.map(([h, p, s]) => `<li><b>${esc(h)}</b><span>${esc(p)}</span><p class="src">${esc(s)}</p></li>`).join('')}</ul>`
    + (c.psr.length ? `<details class="co-ps"><summary>${esc(W.psList)}</summary><ul>${c.psr.map((x) => `<li>${esc(x.what)} · ${esc(W.need[x.need])} · <span lang="en">${esc(x.addr)}</span></li>`).join('')}</ul></details>` : '')
    + '</section>';
}

function table(c, zh, W) {
  const b = zh ? '/zh' : '', dash = '<span class="mut">—</span>';
  const rows = c.suburbs.map((s) => `<tr data-v="${esc([s.name, s.pop ?? '', s.crimePct ?? '', s.rent ?? '', s.house ?? ''].join('|'))}"><th scope="row"><a href="${b}/${esc(s.id)}/">${esc(s.name)}</a></th><td>${s.pop ? num(s.pop, zh) : dash}</td>`
    + `<td>${s.crimePct == null ? dash : `<span class="co-pct" style="--p:${s.crimePct}%">${esc(fill(W.pct, { p: s.crimePct }))}</span>`}</td>`
    + `<td>${s.rent ? money(s.rent, zh) : dash}</td><td>${s.house ? money(s.house, zh) : dash}</td></tr>`).join('');
  const th = (k, i) => `<th scope="col" aria-sort="none"><button type="button" data-sort="${i}">${esc(W[k])}</button></th>`;
  return `<section class="tv-box" id="suburbs"><h2>${esc(fill(W.subH, { n: c.suburbs.length }))}</h2><p class="mut">${esc(W.subNote)}</p>`
    + `<div class="co-find"><label for="co-q">${esc(W.find)}</label><input id="co-q" type="search" placeholder="${esc(W.findPh)}" autocomplete="off"><span class="mut" aria-live="polite" data-count></span></div>`
    + `<div class="co-tw"><table class="co-t co-sub" data-more="${c.suburbs.length > 15 ? 15 : 0}">`
    + `<thead><tr>${['cSub', 'cPop', 'cCrime', 'cRent', 'cHouse'].map(th).join('')}</tr></thead>`
    + `<tbody>${rows}</tbody></table></div></details>${c.suburbs.length > 15 ? `<button type="button" class="co-more" data-show-all>${esc(fill(W.showAll, { n: c.suburbs.length }))}</button>` : ''}<p class="src">${esc(W.subSrc)}</p></section>`;
}

function bins(c, zh, W) {
  if (!c.bins) return '';
  if (c.bins.kind === 'lookup') return `<section class="tv-box" id="bins"><h2>${esc(W.binH)}</h2>`
    + `<form class="co-bin" data-bin-ballarat><label for="bin-q">${esc(W.binAsk)}</label><div><input id="bin-q" type="search" autocomplete="street-address" placeholder="${esc(W.binPh)}" required minlength="4"><button type="submit">${esc(W.binGo)}</button></div></form>`
    + `<div class="co-bin-out" aria-live="polite"></div>`
    + `<p class="src">${esc(W.binSrcBallarat)} <a href="https://www.ballarat.vic.gov.au/waste" target="_blank" rel="noopener">${esc(W.binOfficial)} ↗</a></p></section>`;
  const z = (x) => fill(W.zone, { d: W.days[x.day], r: x.recycle ?? '—', g: x.green ?? '—', l: x.glass ?? '—' });
  const rows = Object.entries(c.bins.suburbs).sort((a, b) => a[0].localeCompare(b[0])).map(([s, list]) => `<tr><th scope="row">${esc(s)}</th><td><ul>${list.map((x) => `<li>${esc(z(x))}</li>`).join('')}</ul></td></tr>`).join('');
  return `<section class="tv-box" id="bins"><h2>${esc(W.binH)}</h2><p class="mut">${esc(W.binNote)} ${esc(W.binWeekNote)}</p>`
    + `<p><a href="https://www.casey.vic.gov.au/find-your-bin-collection-day" target="_blank" rel="noopener">${esc(W.binCasey)} ↗</a></p>`
    + binCal([...new Set(Object.values(c.bins.suburbs).flat().map((x) => x.day))], zh, W)
    + `<details class="co-pl"><summary>${esc(W.cAreas)} · ${Object.keys(c.bins.suburbs).length}</summary><div class="co-tw"><table class="co-t co-bins"><thead><tr><th scope="col">${esc(W.cSubB)}</th><th scope="col">${esc(W.cAreas)}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="src">${esc(W.binSrcCasey)}</p></section>`;
}

// Links to the weekly bin-night calendars (calendar/bins-<day>.ics), one per collection day in the council.
export function binCal(days, zh, W) {
  const order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], list = order.filter((d) => days.includes(d));
  if (!list.length) return '';
  return `<p class="co-cal">${esc(W.binCal)} ${list.map((d) => `<a href="/calendar/${zh ? 'zh-' : ''}bins-${d.toLowerCase()}.ics" download>${esc(W.binCalDay.replace('{d}', W.days[d]))}</a>`).join(' · ')}</p>`;
}

function rents(c, zh, W) {
  const r = c.rent; if (!r?.all) return '';
  const af = c.aff && affLines(c.aff.v, c.aff.all, W, zh ? zhPeriod : undefined);
  const rows = ['f1', 'f2', 'f3', 'h2', 'h3', 'h4'].filter((t) => r[t]).map((t) => `<tr><th scope="row">${esc(W.rentT[t])}</th><td>${money(r[t].now, zh)}</td><td>${r[t].ago ? money(r[t].ago, zh) : '<span class="mut">—</span>'}</td><td>${num(r[t].count, zh)}</td></tr>`).join('');
  return `<section class="tv-box" id="rent"><h2>${esc(W.rentH)}</h2><div class="co-kpi"><div><b>${money(r.all.now, zh)}</b><small>${esc(fill(W.rent, { a: money(r.all.now, zh), s: r.state?.all ? money(r.state.all.now, zh) : '—', g: r.all.ago ? money(r.all.ago, zh) : '—' }))}</small></div>${af ? `<div><b>${esc((af[0].match(/[\d.]+%/) || [''])[0])}</b><small>${esc(af[0])}</small></div>` : ''}</div>`
    + (rows ? `<div class="co-tw"><table class="co-t"><thead><tr><th scope="col">${esc(W.cType)}</th><th scope="col">${esc(W.cMedian)}</th><th scope="col">${esc(W.cYear)}</th><th scope="col">${esc(W.cLeases)}</th></tr></thead><tbody>${rows}</tbody></table></div>` : '')
    + `<p class="src">${af ? `${esc(af[1])} ` : ''}${esc(fill(W.rentSrc, { p: zh ? zhPeriod(r.period || '') : r.period || '' }))}</p></section>`;
}

function binTable(v, W) {
  return (v.rows.length ? `<table class="co-t co-often"><thead><tr><th scope="col">${esc(W.cBin)}</th><th scope="col">${esc(W.cOften)}</th></tr></thead><tbody>${v.rows.map(([b, o]) => `<tr><th scope="row">${esc(b)}</th><td>${esc(o)}</td></tr>`).join('')}</tbody></table>` : '')
    + v.lines.map((l) => `<p>${esc(l)}</p>`).join('');
}

function waste(c, zh, W) {
  const w = c.waste; if (!w) return '';
  return `<section class="tv-box" id="waste"><h2>${esc(W.wasteH)}</h2>${binTable(wasteView(w, W), W)}<p class="src">${esc(fill(W.wasteSrc, { fy: fyShort(w.fy) }))}</p></section>`;
}

function placesBox(c, zh, W) {
  const p = c.places; if (!p) return '';
  const item = (x) => `<li><b>${esc(x.name)}</b>${x.suburb || x.addr ? ` · <span lang="en">${esc(x.suburb || x.addr)}</span>` : ''}${x.hours ? ` · <a href="${esc(x.hours)}" target="_blank" rel="noopener">${esc(W.plHours)} ↗</a>` : ''}</li>`;
  const groups = Object.entries(p).filter(([, v]) => v?.length).map(([k, v]) => {
    const list = [...v].sort((a, b) => (a.suburb || '').localeCompare(b.suburb || '') || a.name.localeCompare(b.name));
    return `<details class="co-pl"${list.length <= 12 ? ' open' : ''}><summary>${esc(W.pl[k] || k)} (${list.length})</summary><ul>${list.map(item).join('')}</ul></details>`;
  }).join('');
  return groups ? `<section class="tv-box" id="places"><h2>${esc(W.placesH)}</h2>${groups}<p class="src">${esc(W.plSrc[c.slug] || '')}</p></section>` : '';
}

function news(c, zh, W) {
  const n = c.news; if (!n?.items?.length) return '';
  const loc = zh ? 'zh-CN' : 'en-AU';
  const one = (x) => `<li><a href="${esc(x.link)}" target="_blank" rel="noopener" lang="en">${esc(x.title)}</a>${x.date ? `<small>${esc(new Date(x.date).toLocaleDateString(loc, { day: 'numeric', month: 'short', timeZone: 'Australia/Melbourne' }))}</small>` : ''}</li>`;
  const top = n.items.slice(0, 5).map(one).join(''), rest = n.items.slice(5, 15).map(one).join('');
  return `<section class="tv-box" id="news"><h2>${esc(W.newsH)}</h2><p class="mut">${esc(W.newsNote)}</p><ul class="co-news">${top}</ul>${rest ? `<details class="co-pl"><summary>${esc(W.olderNews)}</summary><ul class="co-news">${rest}</ul></details>` : ''}<p><a href="${esc(n.page)}" target="_blank" rel="noopener">${esc(W.newsAll)} ↗</a></p><p class="src">${esc(W.newsSrc)}</p></section>`;
}

// One row of links to the page's sections, only those this council has.
function jump(c, W) {
  const have = [['rent', c.rent?.all], ['bins', c.bins], ['waste', c.waste], ['suburbs', true], ['places', c.places], ['news', c.news?.items?.length], ['stats', true]].filter(([, v]) => v);
  return `<nav class="co-jump" aria-label="${esc(W.jumpL)}">${have.map(([k]) => `<a href="#${k}">${esc(W.jump[k])}</a>`).join('')}</nav>`;
}

export function councilPage(c, lang, { site = '', pokies = null } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.co, b = zh ? '/zh' : '';
  const intro = fill(W.intro, { n: c.suburbs.length, p: num(c.pop, zh), r: c.region });
  const body = `
    <div class="tv-wrap dr cpg co">
      <p class="mut fine co-up"><a href="${b}/vic/council/">← ${esc(W.all)}</a></p>
      <header class="dr-head"><h1>${esc(c.name)}</h1><p>${esc(intro)}</p></header>
      ${jump(c, W)}
      ${rents(c, zh, W)}
      ${bins(c, zh, W)}
      ${waste(c, zh, W)}
      ${table(c, zh, W)}
      ${placesBox(c, zh, W)}
      ${news(c, zh, W)}
      ${stats(c, zh, W, pokies)}
      <section class="tv-box"><h2>${esc(W.moreH)}</h2><ul class="dr-common"><li><a href="https://www.vic.gov.au/know-your-council" target="_blank" rel="noopener">${esc(W.kyc)} ↗</a></li><li><a href="${b}/vic/council/${c.slug}/feed.xml" type="application/rss+xml">${esc(W.feed)}</a></li><li><a href="${b}/corrections/">${esc(W.wrong)} →</a></li></ul></section>
    </div>`;
  const title = fill(W.title, { c: c.name });
  return shell({ lang, title: `${title} · ${L.title}`, desc: intro, path: `/vic/council/${c.slug}/`, site, nav: 'safety', script: '/council.js', body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: title, inLanguage: zh ? 'zh-Hans' : 'en' } });
}

export function councilIndex(list, lang, { site = '' } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.co, b = zh ? '/zh' : '';
  const intro = fill(W.idxIntro, { n: list.length });
  const body = `
    <div class="tv-wrap dr cpg co">
      <header class="dr-head"><h1>${esc(W.idxH)}</h1><p>${esc(intro)}</p><p><a href="${b}/vic/records/">${esc(L.rc.title)} →</a></p></header>
      <section class="tv-box"><ul class="co-idx">${list.map((c) => `<li><a href="${b}/vic/council/${c.slug}/">${esc(c.name)}</a><small>${esc(fill(W.idxN, { n: c.suburbs.length }))}</small></li>`).join('')}</ul></section>
    </div>`;
  return shell({ lang, title: `${W.idxH} · ${L.title}`, desc: intro, path: '/vic/council/', site, nav: 'safety', script: '/travel.js', body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: W.idxH, inLanguage: zh ? 'zh-Hans' : 'en' } });
}
