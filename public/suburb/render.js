// Shared rendering for the suburb pages. Pure: no DOM or window use, so the Node page generator
// imports the same functions as the browser and the static HTML always matches the upgraded page.
import { t } from './i18n.js';

export const BAND = ['', '#2e7d5b', '#8cbf7a', '#e9c46a', '#e8834a', '#c8443c']; // the site-wide crime-level scale, same as --b1..--b5
export const CLEAR = '#3ecf8e';
export const NEUTRAL = '#94a3b8';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const num = (n, d = 0) => (n == null || Number.isNaN(+n) ? '' : (+n).toLocaleString('en-AU', { maximumFractionDigits: d, minimumFractionDigits: 0 }));

/** Names filed in capitals ("METROPOLITAN 50 - CAMPBELLFIELD - BARRY RD") in title case; others as they are. */
export function unshout(n) {
  if (!n || /[a-z]/.test(n) || !/[A-Z]{3}/.test(n)) return n;
  return n.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/ - /g, ' – ');
}

// "2026-06" → "June 2026" / "2026 年 6 月".
export function period(ym, lang) {
  const m = /^(\d{4})-(\d{2})/.exec(ym || '');
  if (!m) return ym || '';
  if (lang === 'zh-Hans') return `${m[1]} 年 ${+m[2]} 月`;
  return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+m[2] - 1]} ${m[1]}`;
}

// Crime is "high" from band 4, "typical" at band 3, "low" at bands 1–2. Low suburbs quote the share above them.
export function crimeView(rec) {
  const c = rec?.answers?.crime;
  if (!c || c.status === 'nodata' || c.rate == null) return { kind: 'none', band: 0 };
  const kind = c.band >= 4 ? 'high' : c.band === 3 ? 'typical' : 'low';
  const p = kind === 'low' ? 100 - c.percentile : c.percentile;
  return { kind, band: c.band, p, c };
}

const crashCount = (cr) => (cr && cr.status !== 'nodata' ? (cr.fatal || 0) + (cr.serious || 0) : null);
const planIn = (rec) => (rec?.answers?.planning?.items || []).filter((i) => i.status === 'in');

// One dated, sourced sentence pair: the page lede, the meta description and the line AI assistants quote.
export function summary(rec, lang, sources = {}) {
  const v = crimeView(rec), n = rec.name;
  const per = period(v.c?.periodEnd, lang);
  const first = v.kind === 'none' ? t(lang, rec.answers?.crime?.noIncidents ? 'sumCrimeQuiet' : rec.answers?.crime?.small ? 'sumCrimeSmall' : 'sumCrimeNone', { name: n, n: num(rec.answers?.crime?.total), p: period(rec.answers?.crime?.periodEnd, lang) })
    : t(lang, v.kind === 'high' ? 'sumCrimeHigh' : v.kind === 'low' ? 'sumCrimeLow' : 'sumCrimeTypical',
      { name: n, period: per, rate: num(v.c.rate, 1), p: v.p, median: num(v.c.stateMedian, 1) });
  const fire = rec.answers?.bushfire?.status === 'in', flood = rec.answers?.flood?.status === 'in';
  const second = t(lang, fire && flood ? 'sumBoth' : fire ? 'sumBushfire' : flood ? 'sumFlood' : 'sumClear');
  const src = sources[v.c?.source || 'csa-vic']?.name;
  // Chinese sentences run on without a space between them.
  const sp = lang === 'zh-Hans' ? '' : ' ';
  return `${first}${sp}${second}${src && v.kind !== 'none' ? sp + t(lang, 'sumSource', { src }) : ''}`;
}

// The five verdicts as short pills for the hero.
export function pills(rec, lang) {
  const v = crimeView(rec), a = rec.answers || {}, out = [];
  out.push({ color: BAND[v.band] || NEUTRAL, html: t(lang, v.kind === 'none' ? (a.crime?.small ? 'pillCrimeSmall' : 'pillCrimeNone') : v.kind === 'high' ? 'pillCrimeHigh' : v.kind === 'low' ? 'pillCrimeLow' : 'pillCrimeTypical', { p: v.p, n: num(a.crime?.total) }) });
  // Rent sits beside crime: cost of living is the other thing people weigh first.
  const rt = rec.renting;
  if (rt?.median) {
    const ch = rt.change == null ? null : Math.round(rt.change * 100);
    out.push({ color: NEUTRAL, html: t(lang, 'pillRent', { n: num(rt.median), chg: ch == null ? '' : t(lang, 'pillRentChg', { s: ch > 0 ? '+' : ch < 0 ? '−' : '', p: Math.abs(ch) }) }) });
  }
  const cc = crashCount(a.crashes);
  if (cc != null) out.push({ color: NEUTRAL, html: t(lang, cc ? 'pillCrash' : 'pillCrashNone', { n: cc }) });
  if (a.bushfire && a.bushfire.status !== 'nodata') out.push({ color: a.bushfire.status === 'in' ? BAND[4] : CLEAR, html: t(lang, a.bushfire.status === 'in' ? 'pillFireIn' : 'pillFireOut') });
  if (a.flood && a.flood.status !== 'nodata') out.push({ color: a.flood.status === 'in' ? '#3b82f6' : CLEAR, html: t(lang, a.flood.status === 'in' ? 'pillFloodIn' : 'pillFloodOut') });
  const pin = planIn(rec);
  if (a.planning) out.push({ color: pin.length ? BAND[3] : CLEAR, html: t(lang, pin.length === 1 ? 'pillOtherIn1' : pin.length ? 'pillOtherIn' : 'pillOtherOut', { n: pin.length }) });
  return out;
}

// The same facts as pills(), as label / value / note rows for the dot-and-line list in the map preview.
export function facts(rec, lang) {
  const v = crimeView(rec), a = rec.answers || {}, out = [];
  const G = { fCrime: 'safe', fCrash: 'safe', fFire: 'land', fFlood: 'land', fOther: 'land', fRent: 'live' };
  const row = (color, label, value, sub = '') => out.push({ g: G[label], color, label: t(lang, label), value, sub, flag: color !== CLEAR && color !== NEUTRAL && color !== BAND[1] && color !== BAND[2] });
  row(BAND[v.band] || NEUTRAL, 'fCrime', t(lang, v.kind === 'none' ? (a.crime?.noIncidents ? 'fCrimeQuiet' : a.crime?.small ? 'fCrimeSmall' : 'fCrimeNone') : v.kind === 'high' ? 'fCrimeHigh' : v.kind === 'low' ? 'fCrimeLow' : 'fCrimeTypical', { p: v.p, n: num(a.crime?.total) }),
    v.c?.rate != null ? t(lang, 'fCrimeSub', { r: v.c.rate }) : '');
  if (v.c?.percentile != null) out[0].gauge = Math.max(0, Math.min(100, v.c.percentile));
  const rt = rec.renting;
  if (rt?.median) { const ch = rt.change == null ? null : Math.round(rt.change * 100);
    row(NEUTRAL, 'fRent', t(lang, 'fRentV', { n: num(rt.median) }), ch == null ? '' : t(lang, 'fRentSub', { s: ch > 0 ? '+' : ch < 0 ? '−' : '', p: Math.abs(ch) })); }
  const cc = crashCount(a.crashes);
  if (cc != null) row(cc ? BAND[4] : CLEAR, 'fCrash', cc ? String(cc) : t(lang, 'fNone'), t(lang, 'fCrashSub'));
  if (a.bushfire && a.bushfire.status !== 'nodata') row(a.bushfire.status === 'in' ? BAND[4] : CLEAR, 'fFire', t(lang, a.bushfire.status === 'in' ? 'fFireIn' : 'fFireOut'));
  if (a.flood && a.flood.status !== 'nodata') row(a.flood.status === 'in' ? '#3b82f6' : CLEAR, 'fFlood', t(lang, a.flood.status === 'in' ? 'fFloodIn' : 'fFloodOut'));
  const pin = planIn(rec);
  if (a.planning) row(pin.length ? BAND[3] : CLEAR, 'fOther', t(lang, pin.length === 1 ? 'fOtherIn1' : pin.length ? 'fOtherIn' : 'fOtherOut', { n: pin.length }));
  return out;
}

const tile = (cls, color, label, body) => `<article class="tile ${cls}"><h3><i style="background:${color}"></i>${esc(label)}</h3>${body}</article>`;
const verdict = (s) => `<div class="verdict">${esc(s)}</div>`;
const small = (s) => `<p class="src">${s}</p>`;
// How a check is worked out, one tap away on the tile itself (the same words as the sources list at the foot).
const rule = (lang, key, extra = '') => `<details class="rule"><summary>${esc(t(lang, 'howCalc'))}</summary><p>${esc(t(lang, key))}${extra ? `${lang === 'zh-Hans' ? '' : ' '}${esc(extra)}` : ''}</p></details>`;

// The crime caveat that applies to this suburb, if any.
export function crimeNote(rec, lang) {
  if (rec.flags?.smallPop) return t(lang, 'noteSmall');
  if (rec.flags?.commercialCentre) return t(lang, 'noteCentre', { name: rec.name });
  return t(lang, 'noteGeneric');
}

// Crashes by year as small stacked bars (fatal dark, serious red). The last dataset year is partial, so it is labelled "so far".
function crashYears(cr, lang) {
  const ys = cr?.byYear || [];
  if (ys.length < 2) return '';
  const max = Math.max(1, ...ys.map((y) => y.fatal + y.serious));
  const bars = ys.map((y, i) => {
    const part = i === ys.length - 1 && cr.partialLastYear !== false;
    const label = part ? t(lang, 'partYear', { y: y.year }) : String(y.year);
    return `<div class="cy${part ? ' part' : ''}" data-year="${y.year}" role="button" tabindex="0" title="${esc(label)}: ${y.fatal} / ${y.serious}"><b>${y.fatal + y.serious}</b>`
      + `<span class="stack"><i class="s" style="height:${(y.serious / max) * 100}%"></i><i class="f" style="height:${(y.fatal / max) * 100}%"></i></span><small>${esc(label)}</small></div>`;
  }).join('');
  return `<p class="cy-h">${esc(t(lang, 'crashYears'))}<button type="button" class="link-btn" data-crash-open>${esc(t(lang, 'crashOpen'))} →</button></p><div class="cys" role="img" aria-label="${esc(ys.map((y) => `${y.year}: ${y.fatal + y.serious}`).join(', '))}">${bars}</div>`;
}

export function checksHtml(rec, lang, sources = {}) {
  const v = crimeView(rec), a = rec.answers || {}, srcName = (k) => esc(sources[k]?.name || '');
  const c = v.c;
  const chg = c && c.prev ? Math.round((c.total / c.prev - 1) * 100) : null;
  const crime = v.kind === 'none'
    ? (a.crime?.noIncidents
      ? tile('crime', NEUTRAL, t(lang, 'crime'), verdict(t(lang, 'crimeQuiet')) + `<p>${esc(t(lang, a.crime.lastSeen ? 'crimeQuietSub' : 'crimeQuietSub0', { y: a.crime.lastSeen, p: period(a.crime.periodEnd, lang) }))}</p>` + '<div class="minibars" data-slot="minibars"></div>' + rule(lang, 'srcCrime'))
      : a.crime?.small
        ? tile('crime', NEUTRAL, t(lang, 'crime'), verdict(t(lang, 'crimeSmall', { n: num(a.crime.total) })) + `<p>${esc(t(lang, a.crime.prev != null ? 'crimeSmallSub' : 'crimeSmallSub0', { prev: num(a.crime.prev), p: period(a.crime.periodEnd, lang) }))}</p>` + '<div class="minibars" data-slot="minibars"></div>' + rule(lang, 'srcCrime'))
        : tile('crime', NEUTRAL, t(lang, 'crime'), verdict(t(lang, 'crimeNone')) + `<p>${esc(t(lang, 'crimeNoneSub'))}</p>`))
    : tile('crime', BAND[v.band], t(lang, 'crime'),
      `<div class="huge">${esc(t(lang, 'crimeBig', { p: c.percentile }))}<small>${esc(t(lang, 'crimeBigSub'))}</small></div>`
      + verdict(t(lang, v.kind === 'high' ? 'crimeVerdictHigh' : v.kind === 'low' ? 'crimeVerdictLow' : 'crimeVerdictTypical'))
      + `<p class="note">${esc(crimeNote(rec, lang))}</p>`
      + `<div class="strip" data-slot="strip"></div><div class="minibars" data-slot="minibars"></div>`
      + `<div class="kpis"><div><b>${num(c.rate, 1)}</b><span>${esc(t(lang, 'perK'))}</span></div>`
      + (c.stateMedian ? `<div><b>${num(c.rate / c.stateMedian, 1)}×</b><span>${esc(t(lang, 'xMedian'))}</span></div>` : '')
      + (chg == null ? '' : `<div><b>${chg > 0 ? '+' : ''}${chg}%</b><span>${esc(t(lang, 'onLastYear'))}</span></div>`) + '</div>'
      + rule(lang, 'srcCrime', c.periodEnd ? t(lang, 'ruleUpTo', { p: period(c.periodEnd, lang) }) : ''));

  const cr = a.crashes, cc = crashCount(cr);
  const crash = tile('crash', NEUTRAL, t(lang, 'crashes'), cc == null ? verdict(t(lang, 'crashNoData'))
    : `<div class="crash-row"><div>${verdict(t(lang, cc ? 'crashVerdict' : 'crashVerdictNone', { n: cc }))}`
      + small(esc(t(lang, 'crashSub', { f: cr.fatal || 0, s: cr.serious || 0, years: cr.years || '' })))
      + '</div></div>' // the crash points are on the page's one map, further down
      + crashYears(cr, lang)) .replace(/<\/article>$/, `${rule(lang, 'srcCrash')}</article>`);

  const fireIn = a.bushfire?.status === 'in';
  const fire = !a.bushfire || a.bushfire.status === 'nodata' ? tile('', NEUTRAL, t(lang, 'bushfire'), verdict(t(lang, 'noData')))
    : tile('', fireIn ? BAND[4] : CLEAR, t(lang, 'bushfire'), verdict(t(lang, fireIn ? 'fireIn' : 'fireOut')) + (fireIn ? `<p>${esc(t(lang, 'fireInSub'))}</p>` : '') + small(srcName('vic-bpa')) + rule(lang, 'ruleFire'));

  const floodIn = a.flood?.status === 'in';
  const flood = !a.flood || a.flood.status === 'nodata' ? tile('', NEUTRAL, t(lang, 'flood'), verdict(t(lang, 'noData')))
    : tile('', floodIn ? '#3b82f6' : CLEAR, t(lang, 'flood'), verdict(t(lang, floodIn ? 'floodIn' : 'floodOut')) + (floodIn ? `<p>${esc(t(lang, 'floodInSub', { codes: (a.flood.overlays || []).join(', ') }))}</p>` : '') + small(srcName('vicmap-planning')) + rule(lang, 'ruleFlood'));

  const pin = planIn(rec);
  const list = pin.map((i) => t(lang, `plan.${i.key}`) + (i.code ? ` (${i.code})` : '')).join(lang === 'zh-Hans' ? '、' : ', ');
  const other = !a.planning ? '' : tile('wide', pin.length ? BAND[3] : CLEAR, t(lang, 'other'), verdict(pin.length ? list : t(lang, 'otherOut')) + small(esc(t(lang, 'otherSub'))) + rule(lang, 'ruleOther'));

  return crime + crash + fire + flood + other;
}

// Wikimedia thumbnails come in fixed widths; offer the smaller ones so a phone doesn't download the 1920px photo.
// Only widths below the stored one, which is known to exist for this file.
function heroSrcset(url) {
  const m = /\/(\d+)px-[^/]+$/.exec(url || ''); if (!m) return '';
  const w = +m[1], ws = [960, 1280, w].filter((x, i, a) => x <= w && a.indexOf(x) === i);
  return ` srcset="${ws.map((x) => `${esc(url.replace(/\/\d+px-/, `/${x}px-`))} ${x}w`).join(', ')}"`;
}

// Static HTML for crawlers and no-JS visitors: hero, verdict pills and the five checks. page.js upgrades it in place.
export function ssr(rec, lang, sources = {}) {
  const ph = rec.photos?.hero;
  const where = t(lang, 'where', { postcode: rec.postcode || '' }) + (rec.pop?.value ? ` · ${t(lang, 'residents', { n: num(rec.pop.value) })}` : '');
  const hero = `<div class="hero${ph ? '' : ' no-photo'}" data-slot="hero">`
    + (ph ? `<img src="${esc(ph.thumb)}"${heroSrcset(ph.thumb)} sizes="100vw" alt="${esc(ph.title || rec.name)}" fetchpriority="high">` : '')
    + `<div class="wrap"><p class="where">${esc(where)}</p><h1>${esc(rec.name)}</h1>`
    + `<p class="lede">${esc(summary(rec, lang, sources))}</p>`
    + `<a class="cue" href="#checks">${esc(t(lang, 'scrollCue'))}<span aria-hidden="true">↓</span></a>`
    + '</div>' // the five checks below say what the pills used to; the hero keeps only the one-line summary
    + (ph ? `<span class="credit">${photoCredit(ph, lang)}</span>` : '') + '</div>';
  const checks = `<section id="checks" data-scene="checks" aria-labelledby="checks-h"><div class="wrap">`
    + `<div class="sec-head"><div><p class="eyebrow">${esc(t(lang, 'checksEyebrow'))}</p><h2 id="checks-h">${esc(t(lang, 'checksTitle', { name: rec.name }))}</h2></div><p>${esc(t(lang, 'checksNote'))}</p></div>`
    + `<div class="bento">${checksHtml(rec, lang, sources)}</div></div></section>`;
  return hero + checks;
}

// Attribution shown next to every photo (CC BY-SA needs author + licence link beside the image).
export function photoCredit(ph, lang) {
  const lic = ph.licenceUrl ? `<a href="${esc(ph.licenceUrl)}" rel="license noopener">${esc(ph.licence)}</a>` : esc(ph.licence);
  return t(lang, 'photoBy', { author: `<a href="${esc(ph.page)}" rel="noopener">${esc(ph.author || 'Wikimedia Commons')}</a>`, licence: lic });
}

// Where a rate sits among all rated suburbs: index of the first suburb at or above it.
export function rankIndex(rates, rate) {
  let lo = 0, hi = rates.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (rates[mid][0] < rate) lo = mid + 1; else hi = mid; }
  return lo;
}

// Minutes → "5 h 14 min".
export const hm = (min, lang) => (min == null ? '' : t(lang, 'hm', { h: Math.floor(min / 60), m: Math.round(min % 60) }));
