// Council pages: /vic/council/<slug>/ (and /zh/) for each of Victoria's councils, plus a list at /vic/council/.
// Built from the suburb records and the council-level files (poker machines, liquor licences, EPA priority sites),
// so every figure here is one the suburb pages already show, summed or set side by side.
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const num = (v, zh) => Number(v).toLocaleString(zh ? 'zh-CN' : 'en-AU');
const money = (v, zh) => `$${num(v, zh)}`;

function stats(c, zh, W, pk) {
  const out = [];
  if (c.pokies && pk) out.push([W.pkH, c.pokies.exp ? fill(W.pk, { a: money(c.pokies.perAdult, zh), s: money(pk.state.perAdult, zh), r: c.pokies.rank, n: pk.ranked, m: c.pokies.per1000 }) : W.pkNone, fill(W.pkSrc, { y: pk.fy })]);
  out.push([W.lqH, fill(W.lq, { b: num(c.liquor.bottle, zh), v: num(c.liquor.venue, zh), l: num(c.liquor.late, zh), f: num(c.liquor.food, zh) }), W.lqSrc]);
  out.push([W.psH, c.psr.length ? fill(c.psr.length === 1 ? W.ps1 : W.psN, { n: c.psr.length }) : W.ps0, W.psSrc]);
  return `<section class="tv-box"><h2>${esc(W.statsH)}</h2><ul class="co-stats">${out.map(([h, p, s]) => `<li><b>${esc(h)}</b><span>${esc(p)}</span><small>${esc(s)}</small></li>`).join('')}</ul>`
    + (c.psr.length ? `<details class="co-ps"><summary>${esc(W.psList)}</summary><ul>${c.psr.map((x) => `<li>${esc(x.what)} · ${esc(W.need[x.need])} · <span lang="en">${esc(x.addr)}</span></li>`).join('')}</ul></details>` : '')
    + '</section>';
}

function table(c, zh, W) {
  const b = zh ? '/zh' : '', dash = '<span class="mut">—</span>';
  const rows = c.suburbs.map((s) => `<tr><th scope="row"><a href="${b}/${esc(s.id)}/">${esc(s.name)}</a></th><td>${s.pop ? num(s.pop, zh) : dash}</td>`
    + `<td>${s.crimePct == null ? dash : `<span class="co-pct" style="--p:${s.crimePct}%">${esc(fill(W.pct, { p: s.crimePct }))}</span>`}</td>`
    + `<td>${s.rent ? money(s.rent, zh) : dash}</td><td>${s.house ? money(s.house, zh) : dash}</td></tr>`).join('');
  return `<section class="tv-box"><h2>${esc(fill(W.subH, { n: c.suburbs.length }))}</h2><p class="mut">${esc(W.subNote)}</p><div class="co-tw"><table class="co-t">`
    + `<thead><tr><th scope="col">${esc(W.cSub)}</th><th scope="col">${esc(W.cPop)}</th><th scope="col">${esc(W.cCrime)}</th><th scope="col">${esc(W.cRent)}</th><th scope="col">${esc(W.cHouse)}</th></tr></thead>`
    + `<tbody>${rows}</tbody></table></div><p class="src">${esc(W.subSrc)}</p></section>`;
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
    + `<div class="co-tw"><table class="co-t co-bins"><thead><tr><th scope="col">${esc(W.cSubB)}</th><th scope="col">${esc(W.cAreas)}</th></tr></thead><tbody>${rows}</tbody></table></div><p class="src">${esc(W.binSrcCasey)}</p></section>`;
}

export function councilPage(c, lang, { site = '', pokies = null } = {}) {
  const zh = lang === 'zh', L = T[zh ? 'zh-Hans' : 'en'], W = L.co, b = zh ? '/zh' : '';
  const intro = fill(W.intro, { n: c.suburbs.length, p: num(c.pop, zh), r: c.region });
  const body = `
    <div class="tv-wrap dr cpg co">
      <p class="mut fine co-up"><a href="${b}/vic/council/">← ${esc(W.all)}</a></p>
      <header class="dr-head"><h1>${esc(c.name)}</h1><p>${esc(intro)}</p></header>
      ${stats(c, zh, W, pokies)}
      ${bins(c, zh, W)}
      ${table(c, zh, W)}
      <section class="tv-box"><h2>${esc(W.moreH)}</h2><ul class="dr-common"><li><a href="https://www.vic.gov.au/know-your-council" target="_blank" rel="noopener">${esc(W.kyc)} ↗</a></li><li><a href="${b}/corrections/">${esc(W.wrong)} →</a></li></ul></section>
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
      <header class="dr-head"><h1>${esc(W.idxH)}</h1><p>${esc(intro)}</p></header>
      <section class="tv-box"><ul class="co-idx">${list.map((c) => `<li><a href="${b}/vic/council/${c.slug}/">${esc(c.name)}</a><small>${esc(fill(W.idxN, { n: c.suburbs.length }))}</small></li>`).join('')}</ul></section>
    </div>`;
  return shell({ lang, title: `${W.idxH} · ${L.title}`, desc: intro, path: '/vic/council/', site, nav: 'safety', script: '/travel.js', body,
    jsonLd: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: W.idxH, inLanguage: zh ? 'zh-Hans' : 'en' } });
}
