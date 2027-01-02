// Suburb page runtime: upgrades the static hero and checks, renders the rest of the page,
// and drives the living background map. All strings come from i18n.js, all numbers from the record.
import { chipStyle } from '../lib/line-colour.js';
import { cover } from './cover.js';
import { spotUrl, spotAnswers, nearest, walkMin } from '../lib/spot.js';
import { liveNear, ago } from '../lib/live-near.js';
import { nearCounts } from '../lib/road-history.js';
import { startMosaic, redrawMosaic } from '../lib/mosaic.js';
import { nearby, typesIn, where, nameOf } from '../lib/fuel.js';
import { startPreview } from '../lib/preview.js';
import { timeline, setTimeline } from '../lib/timeline.js';
import { t } from './i18n.js';
import { T as MAIN } from '../i18n.js';
import { HUBS, HUB_SOURCE, HUB_SOURCE_REGIONAL, isHub } from '../lib/hubs.js';
import { areaKm2, BIG_KM2 } from '../lib/compare.js';
import { pickPlace } from '../lib/place-pick.js';
import { nearestCell, decode, geocode } from '../lib/commute-at.js';
import { plain, sparse } from '../lib/transit-plain.js';
import { zhKind, zhStatus, zhPeriod } from '../lib/labels.js';
import { lineNotices } from '../lib/disrupt-view.js';
import { ready } from '../lib/ontime-ready.js';
import { riskRows } from '../lib/risk-list.js';
import { monthUrl, monthsFrom, peakMonths, nameMatch, mediaHtml } from '../lib/wildlife-q.js';
import { lifeItems, noiseLine } from '../lib/res-summary.js';
import { beachRating, daysAgo } from '../lib/beach-rating.js';
import { councilKey } from '../lib/council-key.js';
import { inOutline } from '../lib/in-outline.js';
import { wasteView, binDays, affLines } from '../lib/council-text.js';
import { mountBinLookup } from '../lib/bin-lookup.js';
// The residents' answers Worker (ops/feedback). Empty until it is set up: the questions then say "coming soon".
const FEEDBACK = 'https://settlemap-feedback.settlemap.workers.dev';
import { BAND, NEUTRAL, esc, num, period, crimeView, checksHtml, summary, pills, photoCredit, rankIndex, hm, unshout } from './render.js';

const lang = document.documentElement.dataset.lang === 'zh-Hans' ? 'zh-Hans' : 'en';
const rec = JSON.parse(document.getElementById('rec').textContent);
const T = (k, v) => t(lang, k, v);
// ABS language names, shown in Chinese on zh pages (names not listed stay as published).
const LANG_ZH = { Italian: '意大利语', Mandarin: '普通话', Greek: '希腊语', Punjabi: '旁遮普语', German: '德语', Cantonese: '粤语', Vietnamese: '越南语', Arabic: '阿拉伯语', Spanish: '西班牙语', Hindi: '印地语', French: '法语', Tagalog: '他加禄语', Filipino: '菲律宾语', Russian: '俄语', Sinhalese: '僧伽罗语', Macedonian: '马其顿语', Croatian: '克罗地亚语', Thai: '泰语', Turkish: '土耳其语', Afrikaans: '南非荷兰语', Japanese: '日语', Malayalam: '马拉雅拉姆语', Serbian: '塞尔维亚语', Polish: '波兰语', Khmer: '高棉语', Urdu: '乌尔都语', Nepali: '尼泊尔语', Indonesian: '印尼语', Tamil: '泰米尔语', Samoan: '萨摩亚语', Korean: '韩语', Portuguese: '葡萄牙语', 'Australian Indigenous languages': '澳洲原住民语言', Bengali: '孟加拉语', Persian: '波斯语', Gujarati: '古吉拉特语' };
const langName = (n) => (lang === 'zh-Hans' && LANG_ZH[n]) || n;
// Chinese sentences run on without a space between them.
const SP = lang === 'zh-Hans' ? '' : ' ';
// Data periods arrive in English ("Jun 2026").
const zhP = (p) => (lang === 'zh-Hans' ? zhPeriod(p) : p);
// Agency status words ("Hazard · No Blockage") in Chinese where the shared translations know them; else as sent.
const zhSub = (t) => (lang === 'zh-Hans' && t ? t.split(/\s+·\s+/).map((p) => zhKind(p) || zhStatus(p) || p).join(' · ') : t);
const $ = (s) => document.querySelector(s);
const base = lang === 'zh-Hans' ? '/zh' : '';
// A name that links to its own school or hospital page when the record carries one.
const named = (x, text) => (x?.path ? `<a href="${esc(base + x.path)}">${text}</a>` : text);
// Suburb ids already carry the state ("vic/coburg").
const pageUrl = (id) => `${base}/${id}/`;

const getJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);

// Top bar: the same floating glass bar as the home and travel pages (brand, Suburbs / Where to go, sources,
// about, language), plus this page's map link and share button.
const M0 = (k) => MAIN[lang]?.[k] || MAIN.en[k] || '';
$('#brand').href = `${base}/`; $('#brand-t').textContent = M0('title'); $('#brand-s').textContent = M0('tagline');
$('#secnav').innerHTML = `<a href="${base}/" class="on" aria-current="page">${esc(M0('modeSafe'))}</a><a href="${base}/travel/">${esc(M0('tvGo'))}</a>`;
$('#nav').innerHTML = `<a class="toplink" href="${base}/safety/?area=${encodeURIComponent(rec.name)}&amp;ast=VIC">${esc(T('navMap'))}</a><button type="button" class="toplink nav-share" data-share>${esc(T('navShare'))}</button>`
  + `<a class="toplink tl-tool" href="${base}/me/">${esc(M0('navMe'))}</a><a class="toplink tl-tool" href="${base}/disruptions/">${esc(M0('navPt'))}</a><a class="toplink tl-tool" href="${base}/commute/">${esc(M0('navCommute'))}</a><a class="toplink tl-tool" href="${base}/compare/">${esc(M0('navCompare'))}</a><a class="toplink tl-tool" href="${base}/fuel/">${esc(M0('navFu'))}</a><a class="toplink" href="${base}/sources/">${esc(M0('navSources'))}</a><a class="toplink" href="${base}/about/">${esc(M0('navAbout'))}</a>`
  + `<div class="lang" id="lang"><a href="/${rec.id}/" hreflang="en"${lang === 'en' ? ' class="on" aria-current="true"' : ''}>EN</a><a href="/zh/${rec.id}/" hreflang="zh-Hans"${lang === 'zh-Hans' ? ' class="on" aria-current="true"' : ''}>中文</a></div>`;
document.querySelector('header')?.insertAdjacentHTML('afterend', `<nav class="mnav" aria-label="${esc(M0('mnavLab'))}">${[['me', 'me'], ['disruptions', 'pt'], ['commute', 'commute'], ['compare', 'compare'], ['fuel', 'fuel']].map(([k, n]) => `<a href="${base}/${k}/">${esc(M0('mnav')[n])}</a>`).join('')}</nav>`);

// Back to the map: when we came from it, step back in history so the map returns exactly as it was (zoom,
// list, open panel) from the browser's page cache, instead of loading again.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href*="/safety/"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  let from = null; try { from = new URL(document.referrer); } catch {}
  if (from && from.origin === location.origin && /\/safety\//.test(from.pathname) && history.length > 1) { e.preventDefault(); history.back(); }
});

const sec = (scene, id, eyebrow, title, note, body, attr = "") => `<section id="${id}" data-scene="${scene}" aria-labelledby="${id}-h"${attr ? ` ${attr}` : ""}><div class="wrap">`
  + `<div class="sec-head"><div><p class="eyebrow">${esc(eyebrow)}</p><h2 id="${id}-h">${esc(title)}</h2></div>${note ? `<p>${esc(note)}</p>` : ''}</div>${body}</div></section>`;

// Signature: every rated Victorian suburb as one line, lowest rate on the left.
function strip(rates, c) {
  const w = 1000, n = rates.length, s = w / n, below = rankIndex(rates, c.rate);
  const p = Math.round((below / n) * 100);
  return `<svg viewBox="0 0 ${w} 46" preserveAspectRatio="none" role="img" aria-label="${esc(T('stripAria', { name: rec.name, p, n: num(n) }))}">`
    + rates.map((r, i) => `<rect x="${(i * s).toFixed(2)}" y="8" width="${Math.max(s * 0.7, 0.6).toFixed(2)}" height="30" fill="${BAND[r[1]]}" opacity=".5"/>`).join('')
    + `<rect x="${(below * s - 2).toFixed(1)}" y="0" width="4" height="46" rx="2" fill="#0f1720"/></svg>`
    + `<div class="axis"><span>${esc(T('stripLow'))}</span><span>${esc(T('stripN', { n: num(n) }))}</span><span>${esc(T('stripHigh'))}</span></div>`;
}

function minibars(c) {
  const max = Math.max(1, ...c.trend);
  return c.trend.map((v, i) => `<i style="height:${((v / max) * 100).toFixed(0)}%" class="${i === c.trend.length - 1 ? 'last' : ''}" title="${c.trendYears[i]}: ${num(v)}"></i>`).join('')
    + `</div><div class="axis"><span>${c.trendYears[0]}</span><span>${esc(T('yearsAxis'))}</span><span>${c.trendYears.at(-1)}</span>`;
}

// Recorded offences over the years: all offences, or one type at a time.
function crimeTrends(c) {
  const all = c.trend.map((v, i) => ({ y: c.trendYears[i], v }));
  const kinds = [['all', T('crAll'), all], ...(c.byType || []).filter((x) => x.history?.length > 1).map((x) => [x.key, T(`types.${x.key}`), x.history.map((h) => ({ y: h.year, v: h.count }))])];
  if (kinds.length === 1) return trend('crime-tr', all, (v) => num(v), '');
  return `<div class="tr-kinds"><div class="seg" role="group">${kinds.map(([k, l], i) => `<button type="button" data-trk="${k}" aria-pressed="${!i}">${esc(l)}</button>`).join('')}</div>`
    + kinds.map(([k, , h], i) => `<div data-trv="${k}"${i ? ' hidden' : ''}>${trend(`crime-tr-${k}`, h, (v) => num(v), '')}</div>`).join('') + '</div>';
}
function history(c) {
  if (!c?.trend?.length) return '';
  const max = Math.max(...c.trend), first = c.trend[0], last = c.trend.at(-1);
  const d = Math.round((last / first - 1) * 100);
  const chg = Math.abs(d) < 3 ? T('same') : T(d > 0 ? 'more' : 'less', { p: Math.abs(d) });
  const _bars = c.trend.map((v, i) => `<div class="${i === c.trend.length - 1 ? 'last' : ''}"><span class="v">${num(v)}</span><i style="height:${((v / max) * 80).toFixed(1)}%"></i><span class="y">'${String(c.trendYears[i]).slice(2)}</span></div>`).join('');
  const tmax = Math.max(...(c.byType || []).map((x) => x.rate), 1);
  const types = [...(c.byType || [])].sort((a, b) => b.rate - a.rate)
    .map((x) => `<div class="type"><span>${esc(T(`types.${x.key}`))}</span><b>${num(x.rate, 1)}</b><div class="bar"><i style="width:${(x.rate / tmax) * 100}%;background:${BAND[x.band] || NEUTRAL}"></i></div></div>`).join('');
  return sec('suburb', 'hist', T('histEyebrow'), T('histTitle'), T('histSub', { n: num(last), period: period(c.periodEnd, lang), chg, first: c.trendYears[0] }),
    `<div class="hist"><div class="chart">${crimeTrends(c)}<p class="src">${esc(T('histNote'))}</p></div>`
    + `<div class="chart"><h3>${esc(T('typesTitle'))}</h3><div class="types">${types}</div><p class="src">${esc(T('typesNote'))}</p></div></div>`);
}

// Ratings are one tap per question (yes / sort of / no), every question optional. The store opens later, so the chips are shown but disabled.
// Six yes/no questions for residents. Results only once 10 people have answered, per question too; until then every
// question shows an empty track. The answer form is not live yet, so the button says so instead of faking a form.
const RQ_KEYS = ['nightWalk', 'quiet', 'noHooning', 'noFlooding', 'transit', 'parking'];
function questions() {
  const r = rec.residents, n = r?.n || 0, min = r?.min || 10, enough = n >= min;
  const item = (k) => r?.items?.find((x) => x.key === k);
  // Before results open: a checklist of the six questions (dot + line, like the rest of the page) and one progress
  // bar towards the 10 answers needed. No empty bars pretending to be results.
  const rows = RQ_KEYS.map((k, i) => { const it = item(k), ok = enough && it && it.n >= min, pct = ok ? Math.round((it.yes / it.n) * 100) : null;
    return `<li class="rq-row${ok ? ' ok' : ''}"><span class="q">${esc(T('rqQs')[i])}</span>`
      + (ok ? `<span class="rq-track" role="img" aria-label="${esc(T('rqAria', { pct, n: it.n }))}"><i style="width:${pct}%"></i></span><span class="rq-v">${esc(T('rqPct', { pct }))}</span>`
        : (enough ? `<span class="rq-v wait">${esc(T('rqLow'))}</span>` : '')) + '</li>'; }).join('');
  const prog = enough ? `<p class="src">${esc(T('rqN', { n }))}</p>`
    : `<div class="rq-prog"><div class="rq-prog-n"><b>${n}</b> / ${min}</div><div><p>${esc(T('rqProg', { name: rec.name, k: min - n }))}</p><span class="rq-bar"><i style="width:${(n / min) * 100}%"></i></span></div></div>`;
  return `<div class="card rq"><h3>${esc(T('rqTitle'))}</h3>${prog}<ol class="rq-list">${rows}</ol>`
    + `<div class="rq-acts"><button type="button" class="btn" data-rq>${esc(T('rqBtn'))}</button><details><summary>${esc(T('rqHow'))}</summary><p>${esc(T('rqHowText'))}</p></details></div>`
    + `<p class="rq-soon" hidden role="status">${esc(T('rqSoon'))}</p></div>`;
}
// The six questions plus aircraft noise, as one form of fixed choices. Nothing typed, nothing about the person
// beyond how long they have lived here; one set of answers per person per suburb (the Worker keeps the latest).
function rqForm() {
  const R = T('rqF'), yn = (name) => ['yes', 'no', 'unsure'].map((v) => `<label><input type="radio" name="${name}" value="${v}">${esc(R.yn[v])}</label>`).join('');
  const pick = (name, opts) => opts.map((v) => `<label><input type="radio" name="${name}" value="${v}">${esc(R[name][v])}</label>`).join('');
  return `<form class="rq-form" novalidate><fieldset><legend>${esc(R.yearsQ)}</legend>${pick('years', ['lt1', '1to5', 'gt5'])}</fieldset>`
    + RQ_KEYS.map((k, i) => `<fieldset><legend>${esc(T('rqQs')[i])}</legend>${yn(k)}</fieldset>`).join('')
    + `<fieldset class="rq-noise"><legend>${esc(R.noiseQ)}</legend><p class="src">${esc(R.noiseHint)}</p>${pick('level', ['more', 'same', 'less'])}</fieldset>`
    + `<div class="rq-noise-more" hidden><fieldset><legend>${esc(R.oftenQ)}</legend>${pick('often', ['daily', 'weekly', 'rarely'])}</fieldset><fieldset><legend>${esc(R.nightQ)}</legend>${pick('night', ['yes', 'no'])}</fieldset></div>`
    + `<input type="text" name="hp" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">`
    + `<p class="rq-err" role="alert" hidden></p><button type="submit" class="btn">${esc(R.send)}</button></form>`;
}
const rqOpened = Date.now();
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rq]'); if (!b) return;
  const card = b.closest('.rq');
  if (!FEEDBACK) { card.querySelector('.rq-soon').hidden = false; return; }
  if (localStorage.getItem(`rq:${rec.id}`)) { const s = card.querySelector('.rq-soon'); s.textContent = T('rqF').done; s.hidden = false; return; }
  if (!card.querySelector('.rq-form')) { b.closest('.rq-acts').outerHTML = rqForm(); card.querySelector('.rq-form input')?.focus(); }
});
document.addEventListener('change', (e) => { const f = e.target.closest('.rq-form'); if (f) f.querySelector('.rq-err').hidden = true; if (e.target.name === 'level') e.target.closest('form').querySelector('.rq-noise-more').hidden = false; });
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('.rq-form'); if (!f) return; e.preventDefault();
  const R = T('rqF'), v = (n) => f.querySelector(`[name="${n}"]:checked`)?.value, err = f.querySelector('.rq-err');
  const life = Object.fromEntries(RQ_KEYS.map((k) => [k, v(k)]));
  if (!v('years') || RQ_KEYS.some((k) => !life[k])) { err.textContent = R.missing; err.hidden = false; return; }
  if (v('level') && (!v('often') || !v('night'))) { err.textContent = R.missingNoise; err.hidden = false; return; }
  // The Worker answers 429 when this person has reached the day's limit; that is not a network fault.
  let limited = false;
  const send = (topic, answers) => fetch(`${FEEDBACK}/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ suburb: rec.id, topic, answers, years: v('years'), hp: f.hp.value, ms: Date.now() - rqOpened }) }).then((r) => { if (r.status === 429) limited = true; return r.ok; });
  f.querySelector('button').disabled = true;
  const ok = (await send('life', life).catch(() => false)) && (!v('level') || await send('noise', { level: v('level'), often: v('often'), night: v('night') }).catch(() => false));
  if (!ok) { err.textContent = limited ? R.limit : R.fail; err.hidden = false; f.querySelector('button').disabled = limited; return; }
  localStorage.setItem(`rq:${rec.id}`, '1');
  f.outerHTML = `<p class="rq-thanks" role="status">${esc(R.thanks)}</p>`;
  resFill(true);
});
// Answers so far, from the Worker: redraws the six questions and adds the aircraft noise line once there are enough.
async function resFill(fresh = false) {
  if (!FEEDBACK) return;
  const d = await fetch(`${FEEDBACK}/summary?suburb=${encodeURIComponent(rec.id)}`, fresh ? { cache: 'reload' } : {}).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!d) return;
  rec.residents = lifeItems(d.topics?.life);
  const card = $('.rq'); if (!card) return;
  const open = card.querySelector('.rq-form, .rq-thanks');
  const html = questions();
  // Keep an open form or the thank-you in place of the button row.
  card.outerHTML = open ? html.replace(/<div class="rq-acts">[\s\S]*?<\/details><\/div>/, open.outerHTML) : html;
  const nz = noiseLine(d.topics?.noise);
  if (nz) $('.rq h3')?.insertAdjacentHTML('afterend', `<p class="rq-nz">${esc(T('rqF').noiseSum.replace('{m}', nz.more).replace('{n}', nz.n).replace('{k}', nz.night))}</p>`);
}
// Cold start: what public discussions often say about the suburb, summarised by hand in our own words. Never quotes.
function said() {
  const d = rec.said; if (!d || !(d.good?.length || d.bad?.length)) return '';
  const list = (h, xs, cls) => xs?.length ? `<div class="said-col ${cls}"><h4>${esc(h)}</h4><ul>${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  return `<div class="card said"><h3>${esc(T('saidTitle'))}</h3><div class="said-cols">${list(T('saidGood'), d.good, 'good')}${list(T('saidBad'), d.bad, 'bad')}</div>`
    + `<p class="src">${esc(T('saidBasis', { date: d.asOf || '' }))}</p></div>`;
}
function residents() {
  return sec('streets', 'res', T('resEyebrow'), T('resTitle'), T('resNote'),
    said() + `<div class="res">${questions()}`
    + `<div class="card"><h3>${esc(T('photosTitle'))}</h3><p>${esc(T('photosAsk'))}</p>`
    + composer() + `<p class="rules">${esc(T('rules'))}</p></div></div>`
    + shareCard());
}

// Comments: a few starting points that match what neighbours actually ask, so posts come from experience,
// not a blank box. Tapping one fills the box with its words. The store opens later, so posting is disabled.
function composer() {
  return `<div class="composer"><div class="c-prompts">${T('cPrompts').map((q) => `<button type="button" data-prompt>${esc(q)}</button>`).join('')}</div>`
    + `<textarea rows="3" placeholder="${esc(T('cPlaceholder'))}" aria-label="${esc(T('askLocals', { name: rec.name }))}"></textarea>`
    + `<div class="c-row"><input type="text" placeholder="${esc(T('cWhere', { name: rec.name }))}"><button type="button" class="btn" disabled>${esc(T('cPost'))}</button></div></div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-prompt]'); if (!b) return;
  const box = b.closest('.composer').querySelector('textarea');
  box.value = b.textContent + (/[?？]$/.test(b.textContent) ? ' ' : ': '); box.focus();
});

// A card that reads well on its own, so a link pasted into a chat shows the same three facts.
function shareCard() {
  const v = crimeView(rec), r = rec.renting, cc = rec.answers?.crashes;
  const fact = (big, small) => `<div><b>${big}</b><span>${esc(small)}</span></div>`;
  return `<div class="share"><div class="share-card" aria-hidden="true"><p class="where">${esc(T('where', { postcode: rec.postcode || '' }))}</p><h3>${esc(rec.name)}</h3><div class="facts">`
    + (v.kind === 'none' ? '' : fact(`${v.c.percentile}%`, T('crimeBigSub')))
    + (r?.median ? fact(`$${num(r.median)}`, T('aWeek')) : '')
    + (cc && cc.status !== 'nodata' ? fact(String((cc.fatal || 0) + (cc.serious || 0)), T('crashes')) : '')
    + `</div><p class="brand">SettleMap</p></div>`
    + `<div><h3>${esc(T('shareTitle', { name: rec.name }))}</h3><p>${esc(T('shareNote', { name: rec.name }))}</p>`
    + `<p class="share-btns"><button type="button" class="btn" data-share>${esc(T('shareBtn'))}</button> <button type="button" class="btn ghost" data-copy>${esc(T('copyBtn'))}</button></p></div></div>`;
}

async function share(copyOnly) {
  const url = location.origin + location.pathname;
  const text = T('shareText', { name: rec.name, line: summary(rec, lang).split('. ')[0] });
  if (!copyOnly && navigator.share) { try { await navigator.share({ title: document.title, text, url }); return; } catch { return; } }
  try { await navigator.clipboard.writeText(url); toast(T('copied')); } catch { prompt('', url); }
}
function toast(msg) {
  const s = $('#scene'); s.textContent = msg; s.classList.add('on'); setTimeout(() => s.classList.remove('on'), 1800);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-share],[data-copy]');
  if (b) share(b.hasAttribute('data-copy'));
});

const kv = (k, v) => (v == null || v === '' ? '' : `<div class="kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>`);
const pct = (x) => (x == null ? null : `${Math.round(x * 100)}%`);

// Living here, spelled out: every figure on its own row with a bar or meter, not folded into a sentence.
const meter = (label, val, frac, note = '') => `<div class="mt"><div class="mt-top"><span>${esc(label)}</span><b>${val}</b></div>`
  + (frac != null ? `<span class="mt-bar"><i style="width:${Math.max(2, Math.min(100, frac * 100))}%"></i></span>` : '') + (note ? `<small>${esc(note)}</small>` : '') + '</div>';
// Rent over the years, as bars, once the record carries a history ([{ period, median }], oldest first).
// Past years as a line plus the drag-along timeline under it: drag to a year and its number shows above the line.
// pts = [{y, v}] (one per year, oldest first). '' on the timeline means "now" (the latest year).
function trend(id, pts, fmt, label) {
  if (!pts || pts.length < 2) return '';
  // Quarterly or long series: the dots get small and only every fifth year is labelled.
  const W = 600, H = 120, mx = Math.max(...pts.map((p) => p.v)), mn = Math.min(0, ...pts.map((p) => p.v));
  const xy = pts.map((p, i) => [(i / (pts.length - 1)) * W, H - ((p.v - mn) / (mx - mn || 1)) * (H - 16) - 6]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const last = pts[pts.length - 1];
  return `<div class="tr" id="${id}" data-pts="${esc(JSON.stringify(pts.map((p, i) => [p.y, fmt(p.v), xy[i][0] / W * 100, xy[i][1] / H * 100])))}">`
    + (label ? `<p class="lv-h">${esc(label)}</p>` : '') + `<div class="tr-read"><b>${esc(fmt(last.v))}</b> <span>${esc(String(last.y))}</span></div>`
    + `<div class="tr-plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${line}L${W},${H}L${xy[0][0]},${H}Z" class="tr-area"/><path d="${line}" class="tr-line" vector-effect="non-scaling-stroke"/></svg><i class="tr-pin" style="display:block;left:100%;top:${(xy[xy.length - 1][1] / H * 100).toFixed(1)}%"></i></div>`
    + timeline(`${id}-tl`, pts.map((p) => p.y)) + '</div>';
}
document.addEventListener('tl', (e) => {
  const py = e.target.closest?.('.ppl-y');
  if (py) { py.querySelectorAll('[data-py]').forEach((d) => { d.hidden = d.dataset.py !== String(e.detail); }); return; }
  const tr = e.target.closest?.('.tr'); if (!tr) return;
  const pts = JSON.parse(tr.dataset.pts), q = e.detail ? pts.find((p) => String(p[0]) === String(e.detail)) : null;
  const shown = q || pts[pts.length - 1];
  tr.querySelector('.tr-read').innerHTML = `<b>${esc(shown[1])}</b> <span>${esc(String(shown[0]))}</span>`;
  const pin = tr.querySelector('.tr-pin'); pin.style.display = 'block'; pin.style.left = `${shown[2]}%`; pin.style.top = `${shown[3]}%`;
});
// Rent history comes quarterly; keep the last quarter of each year so the timeline has one stop per year.
function yearly(hist, key = 'median') {
  const by = new Map(); for (const h of hist || []) if (h[key] != null) by.set(String(h.period || h.year).slice(0, 4), h[key]);
  return [...by].map(([y, v]) => ({ y, v }));
}
function rentHistory(r) {
  const fmt = (v) => `$${num(v)}`, hb = r.historyByType || {};
  const kinds = [['all', T('lvAll'), r.history], ['1br', T('r1'), hb['1br']], ['2br', T('r2'), hb['2br']], ['3house', T('r3'), hb['3house']]]
    .filter(([, , h]) => yearly(h).length > 1);
  if (!kinds.length) return '';
  if (kinds.length === 1) return trend('rent-tr', yearly(kinds[0][2]), fmt, T('lvHist'));
  return `<div class="tr-kinds"><p class="lv-h">${esc(T('lvHist'))}</p><div class="seg" role="group">${kinds.map(([k, l], i) => `<button type="button" data-trk="${k}" aria-pressed="${!i}">${esc(l)}</button>`).join('')}</div>`
    + kinds.map(([k, , h], i) => `<div data-trv="${k}"${i ? ' hidden' : ''}>${trend(`rent-tr-${k}`, yearly(h), fmt, '')}</div>`).join('') + '</div>';
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-trk]'); if (!b) return; const box = b.closest('.tr-kinds');
  box.querySelectorAll('[data-trk]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  box.querySelectorAll('[data-trv]').forEach((x) => { x.hidden = x.dataset.trv !== b.dataset.trk; }); });
// Sale prices (Valuer-General Victoria), house and unit, each with its own trend. Renders only when the data exists.
function salesCard() {
  const sv = rec.sales; if (!sv || !(sv.house?.median || sv.unit?.median)) return '';
  const one = (k, l) => (sv[k]?.median ? `<div><p class="lv-h">${esc(l)}</p>${trend(`sale-tr-${k}`, yearly(sv[k].history), (v) => `$${num(v)}`, '')}</div>` : '');
  return `<div class="card lv sales"><h3>${esc(T('salesTitle'))}</h3><div class="sales-two">${one('house', T('salesHouse'))}${one('unit', T('salesUnit'))}</div>`
    + `<p class="src">${esc(T('salesNote', { date: lang === 'zh-Hans' && /^\d{4}$/.test(sv.asOf || '') ? `${sv.asOf} 年` : zhP(sv.asOf || '') }))}${sv.source?.url ? ` <a href="${esc(sv.source.url)}" target="_blank" rel="noopener">${esc(sv.source.name || '')}</a>` : ''}</p></div>`;
}
// What a Victorian rental provider must tell you before you sign: the same summary the map shows, from the main strings.
function vicRenterRules() {
  const v = MAIN[lang]?.vr || MAIN.en?.vr; if (!v?.items) return '';
  return `<details class="lv-rules"><summary>${esc(v.title)}</summary><p class="lv-sub">${esc(v.sub)}</p><ul>${v.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="src">${esc(v.note)}</p></details>`;
}
// "Who lives here" tags: each one is a plain rule against the typical Victorian suburb (_baseline.json, Census 2021),
// and the rule is shown with it. Only clear differences become tags.
// Known restaurants near the suburb: venues featured by Visit Melbourne or on the Victorian Heritage Register
// (travel.json spots), within 3 km of the centre. Each says why it is listed. Never ratings or prices.
// Landmarks, attractions and well-known restaurants within 10 km, from the travel data; each links to its own page.
// The cheapest stations near the suburb centre. The price file covers the whole state, so it loads only once the
// section is about to be seen (its tab opened); with no prices yet the section goes away.
let fuelType = 'U91', fuelData = null;
function fuelLazy() {
  const host = document.getElementById('fuel-near'); if (!host) return;
  if (!rec.centre) { host.closest('section').remove(); return; }
  const io = new IntersectionObserver(async (es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect(); fuelData = (await getJson('/fuel-vic.json'))?.stations;
    if (!fuelData?.length) { host.closest('section').remove(); return; }
    try { const f = JSON.parse(localStorage.getItem('fu-type')); if (typesIn(fuelData).includes(f)) fuelType = f; } catch { /* private mode */ }
    fuelDraw();
  }, { rootMargin: '600px' });
  io.observe(host);
  host.addEventListener('click', (e) => { const b = e.target.closest('[data-fuel]'); if (!b) return; fuelType = b.dataset.fuel; try { localStorage.setItem('fu-type', JSON.stringify(fuelType)); } catch { /* private mode */ } fuelDraw(); });
}
function fuelDraw() {
  const F = MAIN[lang].fu, { rows, within } = nearby(fuelData, rec.centre, fuelType), slug = rec.id.split('/').pop();
  const near = typesIn(fuelData.filter((s) => s.at), 20);
  document.getElementById('fuel-near').innerHTML = `<div class="fu-seg" role="group" aria-label="${esc(F.typeLab)}">${near.map((t) => `<button type="button" data-fuel="${t}"${t === fuelType ? ' class="on"' : ''} aria-pressed="${t === fuelType}">${esc(F.types[t])}</button>`).join('')}</div>`
    + (rows.length ? `<p class="fu-nt">${esc(F.nearNote.replace('{n}', within))}</p><ol class="fu-nl">${rows.slice(0, 5).map((r) => `<li><span><b>${esc(nameOf(r, document.documentElement.lang.startsWith('zh')))}</b><small>${esc(F.kmAway.replace('{km}', num(r.km, 1)))} · ${esc(where(r))}</small></span><strong>${r.price.toFixed(1)}<small>${esc(F.unit)}</small></strong></li>`).join('')}</ol>` : `<p class="fu-nt">${esc(F.nearNone)}</p>`)
    + `<p class="fu-nt"><a href="${base}/fuel/?s=${esc(slug)}${fuelType === 'U91' ? '' : `&f=${fuelType}`}">${esc(F.allNear)} →</a></p><p class="fu-legal">${esc(F.notice)}</p>`;
}
async function spotsNear() {
  const host = document.getElementById('spots-near'); if (!host || !rec.centre) return;
  const d = await getJson('/travel.json'); if (!d) { if (host.closest('section')?.hasAttribute('data-empty')) host.closest('section').remove(); return; }
  const R = 6371, rad = (x) => (x * Math.PI) / 180, dist = (a, b) => 2 * R * Math.asin(Math.sqrt(Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2));
  const seen = new Set();
  const list = [...(d.spots || []), ...(d.places || []).flatMap((pl) => pl.see || [])]
    .filter((x) => ['landmark', 'attraction', 'restaurant'].includes(x.kind) && x.at && x.id && !seen.has(x.id) && seen.add(x.id))
    .map((x) => ({ ...x, km: dist(rec.centre, x.at) })).filter((x) => x.km <= 10).sort((a, b) => a.km - b.km);
  if (!list.length) { if (host.closest('section')?.hasAttribute('data-empty')) host.closest('section').remove(); return; }
  const nm = (o) => (lang === 'zh-Hans' ? o?.zh || o?.en : o?.en) || '';
  const slug = (id) => id.replace(/^(see|eat)-/, '');
  const card = (x, i) => `<li class="ff-c${i >= 6 ? ' more-x' : ''}" data-k="${x.kind === 'restaurant' ? 'eat' : 'see'}">${x.photo ? `<img src="${esc(x.photo.src)}" alt="" loading="lazy">` : ''}<div class="ff-b"><span class="sp-k k-${esc(x.kind)}">${esc(T(`spK_${x.kind}`))}</span><h4><a href="${base}/see/${esc(slug(x.id))}/">${esc(nm(x.name))}</a></h4><p>${esc(nm(x.text))}</p><p class="ff-m">${num(x.km, 1)} km · ${esc(T('famousWhy', { by: x.basis?.name || '' }))}</p><p class="ff-l"><a href="${base}/see/${esc(slug(x.id))}/">${esc(T('spMore'))} →</a>${x.src ? `<a href="${esc(x.src)}" target="_blank" rel="noopener">${esc(T('ffSite'))} ↗</a>` : ''}</p></div></li>`;
  const nSee = list.filter((x) => x.kind !== 'restaurant').length, nEat = list.length - nSee;
  host.innerHTML = `<div class="card ff sp"><div class="sp-head"><h3>${esc(T('spTitle'))}</h3>${nSee && nEat ? `<div class="seg sp-seg" role="group"><button type="button" class="on" data-spf="">${esc(T('spAll'))} ${list.length}</button><button type="button" data-spf="see">${esc(T('spSee'))} ${nSee}</button><button type="button" data-spf="eat">${esc(T('spEat'))} ${nEat}</button></div>` : ''}</div><ul class="ff-grid">${list.map(card).join('')}</ul>${list.length > 6 ? `<button type="button" class="link-btn" data-more-x>${esc(T('famousMore', { n: list.length - 6 }))}</button>` : ''}</div>`;
  host.querySelector('[data-more-x]')?.addEventListener('click', (e) => { host.querySelectorAll('.more-x').forEach((li) => li.classList.remove('more-x')); e.target.remove(); });
  host.querySelectorAll('[data-spf]').forEach((b) => b.addEventListener('click', () => {
    host.querySelectorAll('[data-spf]').forEach((x) => x.classList.toggle('on', x === b));
    host.querySelector('[data-more-x]')?.click();
    host.querySelectorAll('.ff-c').forEach((li) => { li.hidden = !!b.dataset.spf && li.dataset.k !== b.dataset.spf; });
  }));
}
async function pplTags() {
  const box = document.querySelector('[data-ppl-tags]'), p = rec.people; if (!box || !p) return;
  const b = await fetch('/suburbs/vic/_baseline.json').then((r) => (r.ok ? r.json() : null)).catch(() => null); if (!b) return;
  // Each headline figure against the typical Victorian suburb: a short bar, with the typical one as a tick.
  const st = document.querySelectorAll('[data-py="2021"] .pp-st, .ppl-y > .pp-stats .pp-st');
  const vs = [null, [p.medianAge, b.medianAge, (v) => num(v)], [p.weeklyIncome, b.weeklyIncome, (v) => `$${num(v)}`], [p.rentedShare, b.rentedShare, (v) => pct(v)]];
  st.forEach((el, i) => {
    const c = vs[i % 4]; if (!c || c[0] == null || c[1] == null || el.querySelector('.pp-cmp')) return;
    const max = Math.max(c[0], c[1]) * 1.25;
    el.insertAdjacentHTML('beforeend', `<span class="pp-cmp" aria-hidden="true"><i style="width:${(100 * c[0] / max).toFixed(1)}%"></i><em style="left:${(100 * c[1] / max).toFixed(1)}%"></em></span><small class="pp-vs">${esc(T('ppVs', { v: c[2](c[1]) }))}</small>`);
  });
  const tags = [];
  if (p.medianAge != null && p.medianAge <= b.medianAge - 5) tags.push([T('tgYoung'), T('tgAgeRule', { a: p.medianAge, b: b.medianAge })]);
  if (p.medianAge != null && p.medianAge >= b.medianAge + 7) tags.push([T('tgOlder'), T('tgAgeRule', { a: p.medianAge, b: b.medianAge })]);
  if (p.hhSize != null && p.hhSize >= b.hhSize + 0.3) tags.push([T('tgFamilies'), T('tgHhRule', { a: p.hhSize, b: b.hhSize })]);
  if (p.hhSize != null && p.hhSize <= b.hhSize - 0.5) tags.push([T('tgSmallHh'), T('tgHhRule', { a: p.hhSize, b: b.hhSize })]);
  if (p.rentedShare != null && p.rentedShare >= 0.5) tags.push([T('tgRenters'), T('tgRentRule', { a: pct(p.rentedShare), b: pct(b.rentedShare) })]);
  if (p.apartments != null && p.apartments >= 0.3) tags.push([T('tgFlats'), T('tgFlatRule', { a: pct(p.apartments) })]);
  if (p.weeklyIncome && p.weeklyIncome >= b.weeklyIncome * 1.3) tags.push([T('tgHighInc'), T('tgIncRule', { a: num(p.weeklyIncome), b: num(b.weeklyIncome) })]);
  if (p.weeklyIncome && p.weeklyIncome <= b.weeklyIncome * 0.75) tags.push([T('tgLowInc'), T('tgIncRule', { a: num(p.weeklyIncome), b: num(b.weeklyIncome) })]);
  const L = p.languages || [], share = (n) => L.filter((x) => n.includes(x.name)).reduce((a, x) => a + x.share, 0);
  const zh = share(['Mandarin', 'Cantonese', 'Chinese, nfd', 'Hokkien', 'Hakka']);
  if (zh >= 0.15) tags.push([T('tgChinese'), T('tgLangRule', { a: pct(zh) })]);
  for (const x of L) if (!['Mandarin', 'Cantonese', 'Chinese, nfd'].includes(x.name) && x.share >= 0.1) tags.push([T('tgLang', { l: langName(x.name) }), T('tgLangRule', { a: pct(x.share) })]);
  if (!tags.length) return;
  box.innerHTML = tags.map(([l, r]) => `<span class="ppl-tag" title="${esc(r)}">${esc(l)}<small>${esc(r)}</small></span>`).join('') + `<p class="src">${esc(T('tgNote'))}</p>`;
}
function living() {
  const r = rec.renting, s = rec.schools, h = rec.health?.nearestEd, p = rec.people;
  let rent = `<div class="card lv"><h3>${esc(T('rentTitle'))}</h3>`;
  if (r?.median) {
    const ch = Math.round((r.change || 0) * 100), types = [['r1', '1br'], ['r2', '2br'], ['r3', '3house']].filter(([, k]) => r.byType?.[k]);
    const mx = Math.max(...types.map(([, k]) => r.byType[k]), r.median);
    rent += `<div class="stat">$${num(r.median)}<small> ${esc(T('aWeek'))}</small></div>`
      + `<p class="lv-sub">${esc(T('lvMonth', { n: num(Math.round((r.median * 52) / 12 / 10) * 10) }))} · <span class="${ch > 0 ? 'up' : ch < 0 ? 'down' : ''}">${ch > 0 ? '▲' : ch < 0 ? '▼' : ''} ${esc(ch ? T(ch > 0 ? 'rentUp' : 'rentDown', { p: Math.abs(ch) }) : T('rentFlat'))}</span>${T('onYear') ? ` ${esc(T('onYear'))}` : ''}</p>`
      + rentHistory(r)
      + `<p class="lv-h">${esc(T('lvByType'))}</p>` + types.map(([l, k]) => meter(T(l), `$${num(r.byType[k])}`, r.byType[k] / mx)).join('')
      + meter(T('lvLeases'), num(r.n), null)
      + `<p class="src">${esc(T('rentNote', { n: num(r.n), period: zhP(r.period || '') }))}</p>`
      + vicRenterRules();
  } else rent += `<p>${esc(T('rentNone'))}</p>`;
  rent += '</div>';
  // Schools: the zoned pair first, then every school within 3 km by sector, then enrolments over the years.
  const SECT = { gov: 'schGov', cath: 'schCath', ind: 'schInd' };
  const near = s?.near || [];
  const enr = (x) => (x?.history?.length > 1 ? trend(`enr-${x.id || x.name}`.replace(/\W/g, ''), x.history.map((h) => ({ y: h.year, v: h.n })), (v) => T('schStudents', { n: num(v) }), T('schEnrol', { name: x.name })) : '');
  const zone = (lab, z) => (z?.name ? `<div class="sv-zone"><span>${esc(lab)}</span><b>${named(z, esc(z.name))}</b></div>` : '');
  const TYPES = [['primary', 'schT_primary'], ['secondary', 'schT_secondary'], ['p12', 'schT_p12'], ['special', 'schT_special'], ['language', 'schT_language']];
  const grp = TYPES.map(([t, l]) => [l, near.filter((x) => x.type === t)]).filter(([, v]) => v.length);
  const sch = `<div class="card lv sv"><h3>${esc(T('schOnly'))}</h3>`
    + ((s?.primary?.name || s?.secondary?.name) ? `<p class="lv-h">${esc(T('schZones'))}</p><div class="sv-zones">${zone(T('primary'), s?.primary)}${zone(T('secondary'), s?.secondary)}</div><p class="sv-small"><a href="https://www.findmyschool.vic.gov.au/" target="_blank" rel="noopener">${esc(T('lvFindSchool'))}</a></p>` : '')
    + (near.length ? `<p class="lv-h has-act">${esc(T('schNear', { n: near.length }))}${onMap('schools')}</p><div class="sv-legend">${['gov', 'cath', 'ind'].map((k) => `<span><i class="sec-${k}"></i>${esc(T(SECT[k]))}</span>`).join('')}</div>`
      + grp.map(([l, v]) => `<div class="sv-g"><span>${esc(T(l))}</span><ul>${v.map((x) => `<li><i class="sec-${esc(x.sector || 'other')}" title="${esc(T(SECT[x.sector] || 'schOther'))}"></i><b>${named(x, esc(x.name))}</b><em>${num(x.km, 1)} km${x.enrolled ? ` · ${esc(T('schStudents', { n: num(x.enrolled) }))}` : ''}</em></li>`).join('')}</ul></div>`).join('') : '')
    + enr(s?.primary) + enr(s?.secondary)
    + `<p class="src">${esc(T('schoolNote'))}${s?.source?.name ? ` ${esc(s.source.name)}` : ''}</p></div>`;
  const eds = [h, ...(rec.health?.otherEds || [])].filter(Boolean), ucc = rec.health?.urgentCare || [];
  const edHist = h?.history?.length > 1 ? trend('ed-tr', h.history.map((x) => ({ y: x.year, v: x.medianStayMin })), (v) => hm(v, lang), T('edHist')) : '';
  const edRow = (x, tag = '') => `<tr><td><b>${named(x, esc(x.name.replace(/\s*\[.*\]$/, '')))}</b>${tag ? ` <span class="sv-tag">${esc(tag)}</span>` : ''}<small>${esc((x.name.match(/\[(.*)\]$/) || [])[1] || '')}</small></td><td>${num(x.km, 1)} km</td><td>${x.medianStayMin ? esc(hm(x.medianStayMin, lang)) : '–'}</td></tr>`;
  const others = [...eds.slice(1).map((x) => edRow(x)), rec.health?.childrensEd ? edRow(rec.health.childrensEd, T('edKidsTag')) : ''].join('');
  const hlth = h ? `<div class="card lv sv"><h3>${esc(T('nearestEd'))}</h3><p class="lv-h has-act">${esc(T('nearestEd'))}${onMap('hosp')}</p>`
      + `<div class="sv-ed"><b>${named(h, esc(h.name.replace(/\s*\[.*\]$/, '')))}</b><small>${esc([(h.name.match(/\[(.*)\]$/) || [])[1], T('lvEdKm', { n: num(h.km, 1) })].filter(Boolean).join(' · '))}</small></div>`
      + `<div class="sv-big"><div><b>${esc(hm(h.medianStayMin, lang))}</b><span>${esc(T('lvStay'))}</span></div>${h.within4h != null ? `<div><b>${Math.round(h.within4h * 100)}%</b><span>${esc(T('lvWithin4'))}</span></div>` : ''}</div>`
      + edHist
      + (others ? `<p class="lv-h">${esc(T('edOthers'))}</p><table class="sv-t"><thead><tr><th></th><th>${esc(T('edDist'))}</th><th>${esc(T('edHalf'))}</th></tr></thead><tbody>${others}</tbody></table>` : '')
      + (ucc.length ? `<p class="lv-h">${esc(T('uccTitle'))}</p><p class="lv-sub">${esc(T('uccWhat'))}</p><ul class="wx-list">${ucc.map((x) => `<li><b>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)} ↗</a>` : esc(x.name)}</b><small>${esc(T('lvEdKm', { n: num(x.km, 1) }))}</small></li>`).join('')}</ul>` : '')
      + `<p class="src">${esc(T('edNote'))}</p></div>` : '';
  let ppl = '';
  if (p) {
    // Census years: 2021 is the record itself; earlier censuses come from people.history with shares in percent.
    const frac = (v) => (v == null ? v : v / 100);
    const old = (p.history || []).filter((h) => h.year < 2021).map((h) => ({ ...h, englishOnly: frac(h.englishOnly), rentedShare: frac(h.rentedShare), apartments: frac(h.apartments),
      languages: (h.languages || []).map((x) => ({ ...x, share: frac(x.share) })), seifa: null }));
    const years = [...old.sort((x, y) => x.year - y.year), { ...p, year: 2021 }];
    const prev = years.length > 1 ? years[years.length - 2] : null;
    const was = (k, f = (v) => v) => (prev && prev[k] != null ? T('pplWas', { y: prev.year, v: f(prev[k]) }) : '');
    const body = (q, latest) => {
      const L = (q.languages || []).slice(0, 3), other = Math.max(0, 1 - L.reduce((a2, x) => a2 + x.share, 0) - (q.englishOnly || 0));
      const langs = [[T('englishOnly'), q.englishOnly], ...L.map((x) => [langName(x.name), x.share]), [T('otherLang'), other]].filter(([, v]) => v != null);
      const w = (k, f) => (latest ? was(k, f) : '');
      const stat = (v, label, k, f = (x) => x) => (v == null || v === '' ? '' : `<div class="pp-st"><b>${v}</b><span>${esc(label)}</span>${w(k, f) ? `<small>${esc(w(k, f))}</small>` : ''}</div>`);
      const LC = ['#1f6f68', '#4f9d93', '#8cc3bb', '#c9a86a', '#d9d3c7'];
      const chg = [];
      if (latest && prev) {
        if (prev.people && q.people) { const d = Math.round((q.people / prev.people - 1) * 100); chg.push(T('ppChPeople', { d: (d > 0 ? '+' : '') + d })); }
        if (prev.medianAge != null && q.medianAge != null && prev.medianAge !== q.medianAge) chg.push(T('ppChAge', { a: prev.medianAge, b: q.medianAge }));
        if (prev.rentedShare != null && q.rentedShare != null) { const d = Math.round((q.rentedShare - prev.rentedShare) * 100); if (d) chg.push(T('ppChRent', { d: (d > 0 ? '+' : '') + d })); }
        if (prev.weeklyIncome && q.weeklyIncome) { const d = Math.round((q.weeklyIncome / prev.weeklyIncome - 1) * 100); chg.push(T('ppChInc', { d: (d > 0 ? '+' : '') + d })); }
      }
      return (chg.length ? `<p class="pp-ch"><b>${esc(T('ppChTitle', { y: prev.year }))}</b>${SP}${esc(chg.join(T('ppChSep')))}</p>` : '') + `<div class="pp-stats">${stat(q.people ? num(q.people) : null, T('pplCount'), 'people', num)}${stat(q.medianAge, T('medianAge'), 'medianAge')}${stat(q.weeklyIncome ? `$${num(q.weeklyIncome)}` : null, T('ppWeekInc'), 'weeklyIncome', (v) => `$${num(v)}`)}${stat(q.rentedShare != null ? pct(q.rentedShare) : null, T('renting'), 'rentedShare', pct)}</div>`
        + (latest ? '<div class="ppl-tags" data-ppl-tags></div>' : '')
        + '<div class="pp-cols"><div>'
        + `<p class="lv-h">${esc(T('ppHome'))}</p>`
        + (q.hhSize != null ? meter(T('lvHh'), String(q.hhSize), null, w('hhSize')) : '')
        + (q.apartments != null ? meter(T('apartments'), pct(q.apartments), q.apartments, w('apartments', pct)) : '')
        + (q.weeklyIncome ? meter(T('ppYearInc'), `$${num(q.weeklyIncome * 52)}`, null) : '')
        + (q.seifa ? meter(T('lvSeifa'), esc(T('lvSeifaV', { n: q.seifa })), q.seifa / 10, T('lvSeifaNote')) : '')
        + '</div><div>'
        + `<p class="lv-h">${esc(T('lvLangs'))}</p>`
        + `<div class="pp-bar">${langs.map(([, v], i) => `<i style="flex:${v};background:${LC[Math.min(i, 4)]}"></i>`).join('')}</div>`
        + `<ul class="pp-leg">${langs.map(([n, v], i) => `<li><i style="background:${LC[Math.min(i, 4)]}"></i><span>${esc(n)}</span><b>${pct(v)}</b></li>`).join('')}</ul>`
        + '</div></div>'
        + `<p class="src">${esc(q.year === 2021 ? T('peopleNote') : T('pplOldNote', { y: q.year }))}</p>`;
    };
    ppl = `<div class="card pp ppl-y">`
      + (years.length > 1 ? `<div class="pp-yr"><span>${esc(T('ppYears'))}</span>${timeline('ppl-tl', years.map((q) => q.year))}</div>` : '')
      + years.map((q, i) => `<div data-py="${q.year}"${i < years.length - 1 ? ' hidden' : ''}>${body(q, i === years.length - 1)}</div>`).join('') + '</div>';
  }
  // One section per topic, each with the room to say it properly.
  return {
    rent: !rec.renting?.median && !salesCard() ? '' : sec('services', 'live', T('liveEyebrow'), T('rentTitle'), '', `<div class="lv-one">${rent}</div>${salesCard() ? `<div class="lv-one lv-gap">${salesCard()}</div>` : ''}`),
    svc: sec('services', 'svc', T('svcEyebrow'), T('svcTitle'), '', `<div class="lv-two lv-svc">${sch}${hlth}</div>`),
    ppl: ppl ? sec('services', 'ppl', T('pplEyebrow'), T('peopleTitle'), '', `<div class="lv-one">${ppl}</div>`) : '',
  };
}

// Compare: this suburb and its neighbours, sorted by crime, in three views (Safety / Living / People) so each
// table stays readable. A one-line takeaway sits on top. Neighbour records load after the page.
let nbAll = [], nbRecs = [], nbView = 'safe';
function neighbours(c) {
  const list = (rec.neighbours || []).filter((n) => n.rate != null);
  if (!list.length || !c) return '';
  nbAll = [{ id: rec.id, name: rec.name, rate: c.rate, crimeBand: c.band, me: true }, ...list].sort((a, b) => b.rate - a.rate);
  const k = nbAll.findIndex((n) => n.me) + 1, V = T('nbViews');
  return sec('around', 'nb', T('nbEyebrow'), T('nbTitle', { name: rec.name }), T('nbNote'),
    `<div class="nb-bar"><p class="nb-sum" data-nbsum>${esc(T('nbSumRank', { name: rec.name, k, n: nbAll.length }))}</p>`
    + `<div class="nb-seg" role="tablist">${Object.keys(V).map((v) => `<button type="button" role="tab" data-nbv="${v}" aria-selected="${v === nbView}">${esc(V[v])}</button>`).join('')}</div></div>`
    + `<div class="card nb nb-t" data-nbt>${nbTable()}</div>`);
}
function nbTable() {
  const max = nbAll[0]?.rate || 1, pct = (v) => (v == null ? '–' : `${Math.round(v * 100)}%`), dash = '–';
  const recOf = (i) => nbRecs[i] || (nbAll[i].me ? rec : null);
  const name = (n) => `<span class="nb-n"><b>${esc(n.name)}</b><small>${n.me ? esc(T('nbHere')) : esc(T('nbKm', { n: num(n.km, 1) }))}</small></span>`;
  const cells = {
    safe: (n, x) => { const c = x?.answers?.crime, ch = c?.prev && !c.small ? Math.round(((c.total - c.prev) / c.prev) * 100) : null; // small places: too few to compare year on year
      const top = c?.byType?.length ? [...c.byType].sort((a, b) => b.count - a.count)[0].key : null, cr = x?.answers?.crashes;
      const fire = x?.answers?.bushfire?.status === 'in', flood = x?.answers?.flood?.status === 'in';
      return [`<span class="nb-c"><span class="bar"><i style="width:${(n.rate / max) * 100}%;background:${BAND[n.crimeBand] || NEUTRAL}"></i></span><b>${num(n.rate, 1)}</b></span>`,
        ch == null ? dash : `<span class="${ch > 0 ? 'up' : ch < 0 ? 'down' : ''}">${ch > 0 ? '+' : ch < 0 ? '−' : ''}${Math.abs(ch)}%</span>`,
        top ? esc(T('types')[top] || top) : dash,
        cr && cr.status !== 'nodata' ? String((cr.fatal || 0) + (cr.serious || 0)) : dash,
        x ? `<span class="${fire || flood ? 'warn' : ''}">${esc([fire && T('nbFireIn'), flood && T('nbFlood')].filter(Boolean).join(' · ') || T('nbFireOut'))}</span>` : dash]; },
    live: (n, x) => [x?.renting?.median ? `<b>$${num(x.renting.median)}</b>` : dash, pct(x?.people?.rentedShare), pct(x?.people?.apartments), x?.people?.weeklyIncome ? `$${num(x.people.weeklyIncome)}` : dash],
    people: (n, x) => [x?.people?.people ? num(x.people.people) : dash, x?.people?.medianAge ?? dash, pct(x?.people?.englishOnly), x?.people?.languages?.[0]?.name ? `${esc(langName(x.people.languages[0].name))} <small>${pct(x.people.languages[0].share)}</small>` : dash],
  };
  const cols = T({ safe: 'nbColsSafe', live: 'nbColsLive', people: 'nbColsPeople' }[nbView]);
  return `<div class="nb-r nb-h v-${nbView}">${cols.map((x) => `<span>${esc(x)}</span>`).join('')}</div>`
    + nbAll.map((n, i) => `<${n.me ? 'div' : `a href="${pageUrl(n.id)}"`} class="nb-r v-${nbView}${n.me ? ' me' : ''}">${name(n)}${cells[nbView](n, recOf(i)).map((v) => `<span class="nb-v">${v}</span>`).join('')}</${n.me ? 'div' : 'a'}>`).join('');
}
function nbSummary() {
  const el = document.querySelector('[data-nbsum]'); if (!el) return;
  const k = nbAll.findIndex((n) => n.me) + 1, others = nbRecs.filter((x) => x && x !== rec);
  if (nbView === 'safe') { const mine = rec.renting?.median, rs = others.map((x) => x.renting?.median).filter(Boolean).sort((a, b) => a - b);
    let t = T('nbSumRank', { name: rec.name, k, n: nbAll.length });
    if (mine && rs.length) { const d = Math.round(mine - rs[Math.floor(rs.length / 2)]); t += SP + (Math.abs(d) < 10 ? T('nbSumRentEq') : T(d < 0 ? 'nbSumRentLo' : 'nbSumRentHi', { d: num(Math.abs(d)) })); }
    el.textContent = t; return; }
  const get = nbView === 'live' ? (x) => x.renting?.median : (x) => x.people?.medianAge;
  const vs = others.map(get).filter((v) => v != null).sort((a, b) => a - b), mine = get(rec);
  el.textContent = mine != null && vs.length ? T(nbView === 'live' ? 'nbSumLive' : 'nbSumPeople', { r: num(mine), a: mine, lo: num(vs[0]), hi: num(vs[vs.length - 1]) }) : '';
}
async function fillNeighbours() {
  if (!nbAll.length) return;
  nbRecs = await Promise.all(nbAll.map((n) => (n.me ? rec : getJson(`/suburbs/${n.id}.json`))));
  const t = document.querySelector('[data-nbt]'); if (t) t.innerHTML = nbTable(); nbSummary();
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-nbv]'); if (!b) return;
  nbView = b.dataset.nbv; document.querySelectorAll('[data-nbv]').forEach((x) => x.setAttribute('aria-selected', x === b));
  const t = document.querySelector('[data-nbt]'); if (t) t.innerHTML = nbTable(); nbSummary(); });

// Get to know it: who runs the suburb (council and members of parliament), what is nearby, and local tips.
// Each card shows only when its data exists; the section hides when none does.
// Straight-line distance from the suburb centre to Melbourne GPO (Bourke St), haversine. Our own geometry, no source needed.
function cbdKm(c) {
  if (!c || c.length < 2) return null; const R = 6371, d = (x) => (x * Math.PI) / 180, [la, lo] = c, la2 = -37.8136, lo2 = 144.9631;
  const a = Math.sin(d(la2 - la) / 2) ** 2 + Math.cos(d(la)) * Math.cos(d(la2)) * Math.sin(d(lo2 - lo) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
// Weather and hazards over the years: fires near the suburb (one stop per year, the fires of that year listed under it)
// and extreme-weather day counts (hot, heavy rain, frost). Each part renders only when its data exists.
function weather() {
  const F = rec.fires, fires = F?.items || [], cl = rec.climate, hs = rec.healthSeasons || [];
  let fireCard = '';
  if (F && !fires.length) fireCard = `<div class="card lv wx-fire"><h3>${esc(T('fireTitle'))}</h3><p class="lv-sub">${esc(T('fireNone', { km: (F.radiusM || 5000) / 1000 }))}</p><p class="src">${esc(T('fireNote'))}</p></div>`;
  if (fires.length) {
    const ys = [...new Set(fires.map((f) => String(f.year)))].sort();
    const by = (y) => fires.filter((f) => String(f.year) === y);
    fireCard = `<div class="card lv wx-fire"><h3>${esc(T('fireTitle'))}</h3><div class="lv-pair"><div><b>${num(F.bigCount || 0)}</b><small>${esc(T('fireBig', { ha: F.bigHa || 100 }))}</small></div><div><b>${num(F.count || fires.length)}</b><small>${esc(T('fireAll', { km: (F.radiusM || 5000) / 1000 }))}</small></div></div><p class="lv-sub">${esc(T('fireDrag'))}</p>`
      + timeline('fire-tl', ys, { counts: ys.map((y) => by(y).length), countLabel: (n) => T(n === 1 ? 'fireCount1' : 'fireCount', { n }), at: ys[ys.length - 1] })
      + '<div class="fy-stack">' + ys.map((y, i) => `<ul class="wx-list" data-fy="${y}"${i < ys.length - 1 ? ' aria-hidden="true" inert' : ''}>${by(y).map((f) => `<li${f.ha >= (F.bigHa || 100) ? ' class="big"' : ''}><b>${esc(unshout(f.name) || T('fireUnnamed'))}</b><small>${esc([f.ha >= 1 ? T('fireHaN', { ha: num(Math.round(f.ha)) }) : T('fireHaS'), f.date ? f.date : '', f.km != null ? T('fireKm', { km: num(f.km, 1) }) : ''].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>`).join('') + '</div>'
      + `<p class="src">${esc(T('fireNote'))}</p></div>`;
  }
  let clCard = '';
  if (cl && (cl.hot?.length || cl.rain?.length || cl.frost?.length)) {
    const one = (k, key, lab) => (cl[k]?.length > 1 ? `<div>${trend(`cl-${k}`, cl[k].map((x) => ({ y: x.year, v: x[key] })), (v) => T('clDays', { n: num(v) }), lab)}</div>` : '');
    clCard = `<div class="card lv"><h3>${esc(T('clTitle'))}</h3><div class="lv-two">${one('hot', 'days35', T('clHot'))}${one('rain', 'days25mm', T('clRain'))}${one('frost', 'days0', T('clFrost'))}</div>`
      + `<p class="src">${esc(T('clNote', { src: cl.from || '', lic: cl.licence || '' }))}</p></div>`;
  }
  const mo = new Date().getMonth() + 1;
  const hsCard = hs.length ? `<div class="card lv hs"><h3>${esc(T('hsTitle'))}</h3><ul class="wx-list">${hs.map((x) => `<li class="${x.months?.includes(mo) ? 'now' : ''}"><b>${esc(lang === 'zh-Hans' ? x.name?.zh : x.name?.en)}${x.months?.includes(mo) ? ` <em>${esc(T('hsNow'))}</em>` : ''}</b><small>${esc(lang === 'zh-Hans' ? x.text?.zh : x.text?.en)}</small><small class="hs-l">${(x.links || []).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name)} ↗</a>`).join('')}${x.source?.url ? `<a href="${esc(x.source.url)}" target="_blank" rel="noopener">${esc(x.source.name || '')} ↗</a>` : ''}</small></li>`).join('')}</ul></div>` : '';
  if (!fireCard && !clCard && !hsCard) return '';
  return sec('suburb', 'wx', T('wxEyebrow'), T(clCard ? 'wxTitle' : 'wxTitle2'), '', `<div class="lv-one">${fireCard}</div>${clCard ? `<div class="lv-one lv-gap">${clCard}</div>` : ''}${hsCard ? `<div class="lv-one lv-gap">${hsCard}</div>` : ''}`);
}
document.addEventListener('tl', (e) => { const c = e.target.closest?.('.wx-fire'); if (!c) return;
  c.querySelectorAll('[data-fy]').forEach((u) => { const off = u.dataset.fy !== String(e.detail); u.toggleAttribute('inert', off); u.setAttribute('aria-hidden', String(off)); }); });
// Three things about health that the state publishes by place: liquor licences in the suburb, poker machine
// losses in its council, and EPA priority sites (polluted land under notice) within 2 km.
async function healthFill() {
  const host = $('#know .wrap'); if (!host) return;
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [lq, pk, ps] = await Promise.all([get('/liquor-vic.json'), get('/pokies-vic.json'), get('/psr-vic.json')]);
  const H = T('hl'), loc = lang === 'zh-Hans' ? 'zh-CN' : 'en-AU', rows = [], src = [];
  // The postcode only tells apart suburbs that share a name (their page address ends in it); elsewhere a suburb
  // can span postcodes, so the name alone counts every licence in it.
  const nm = rec.name.toUpperCase(), twin = rec.postcode && rec.id.endsWith(`-${rec.postcode}`), q = lq?.suburbs?.[twin ? `${nm}|${rec.postcode}` : nm];
  if (lq) {
    rows.push(`<li><b>${esc(H.lqH)}</b><span>${esc(q ? fill2(H.lq, { b: q.bottle, v: q.venue, l: q.late, f: q.food }) : H.lqNone)}</span><p class="src">${esc(fill2(H.lqSrc, { d: lq.asOf ? new Date(`${lq.asOf}T12:00:00`).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }) : '' }))} Liquor Control Victoria.</p></li>`);
    src.push('Liquor Control Victoria');
  }
  const c = pk?.councils?.[councilKey(rec.civic?.council)];
  if (c) {
    const money = (v) => `$${num(v)}`;
    rows.push(`<li><b>${esc(fill2(H.pkH, { c: rec.civic.council }))}</b><span>${esc(c.exp ? fill2(H.pk, { a: money(c.perAdult), s: money(pk.state.perAdult), m: c.per1000, r: c.rank, n: pk.ranked }) : H.pkNone)}</span><p class="src">${esc(fill2(H.pkSrc, { y: pk.fy }))} VGCCC.</p></li>`);
    src.push('VGCCC');
  }
  let near = null;
  if (ps?.sites && rec.centre) {
    const R = 6371, rad = (x) => (x * Math.PI) / 180, km = (b) => 2 * R * Math.asin(Math.sqrt(Math.sin(rad(b[0] - rec.centre[0]) / 2) ** 2 + Math.cos(rad(rec.centre[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - rec.centre[1]) / 2) ** 2));
    near = ps.sites.map((x) => ({ ...x, km: km(x.at) })).filter((x) => x.km <= 2).sort((a, b) => a.km - b.km);
    rows.push(`<li><b>${esc(H.psH)}</b><span>${esc(near.length ? fill2(near.length === 1 ? H.ps1 : H.psN, { n: near.length }) : H.ps0)}</span>`
      + (near.length ? `<ul class="hl-ps">${near.slice(0, 5).map((x, i) => `<li><i class="hl-n">${i + 1}</i>${esc(x.what)} · ${esc(H.need[x.need])} · <span lang="en">${esc(x.addr)}</span> · ${esc(fill2(H.km, { km: num(x.km, 1) }))}</li>`).join('')}</ul>` : '')
      + `<p class="src">${esc(H.psSrc)} EPA Victoria.</p></li>`);
    src.push('EPA Victoria');
  }
  if (!rows.length) return;
  const ml = window.maplibregl, showMap = ml && rec.centre && (rec.outline || near?.length);
  host.insertAdjacentHTML('beforeend', `<div class="card hl"><h3>${esc(H.title)}</h3>${showMap ? `<div class="hl-map" id="hl-map" role="img" aria-label="${esc(H.mapNote)}"></div><p class="hl-cap">${esc(H.mapNote)}</p>` : ''}<ul class="hl-l">${rows.join('')}</ul></div>`);
  if (showMap) healthMap(ml, near || []);
}
// A still map for the health card: the suburb outline (licences are counted inside it), the 2 km circle and
// the numbered EPA sites, so the reader sees what each count covers.
function healthMap(ml, sites) {
  const [la, ln] = rec.centre, ring = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * 2 * Math.PI; ring.push([ln + (2 / (111.32 * Math.cos((la * Math.PI) / 180))) * Math.cos(a), la + (2 / 110.57) * Math.sin(a)]); }
  const m = new ml.Map({ container: 'hl-map', style: 'https://tiles.openfreemap.org/styles/positron', center: [ln, la], zoom: 12, interactive: false, attributionControl: { compact: true } });
  m.on('load', () => {
    document.querySelector('#hl-map .maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    if (rec.outline) { m.addSource('o', { type: 'geojson', data: { type: 'Feature', geometry: rec.outline } }); m.addLayer({ id: 'o', type: 'line', source: 'o', paint: { 'line-color': '#0f1720', 'line-width': 2 } }); }
    m.addSource('r', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] } } });
    m.addLayer({ id: 'r', type: 'line', source: 'r', paint: { 'line-color': '#1f6f68', 'line-width': 1.5, 'line-dasharray': [2, 2] } });
    sites.slice(0, 5).forEach((x, i) => { const el = document.createElement('i'); el.className = 'hl-n'; el.textContent = i + 1; new ml.Marker({ element: el }).setLngLat([x.at[1], x.at[0]]).addTo(m); });
    const b = new ml.LngLatBounds(); ring.forEach((p) => b.extend(p));
    if (rec.outline) (rec.outline.type === 'MultiPolygon' ? rec.outline.coordinates.flat(2) : rec.outline.coordinates.flat(1)).forEach((p) => b.extend(p));
    m.fitBounds(b, { padding: 16, duration: 0 });
  });
}
// Council-level services for the suburb's council: bin frequencies (and Casey's bin day for this suburb),
// council rents, council places within 2 km and the council's latest headlines, each from the council file
// that the council page also uses.
async function councilFill() {
  const host = $('#know .wrap'), name = rec.civic?.council; if (!host || !name) return;
  const key = councilKey(name), slug = key.replace(/\s+/g, '-');
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [ws, rl, pl, nw, cb] = await Promise.all(['/waste-vic.json', '/rents-lga-vic.json', '/places-council.json', '/news-council.json', slug === 'casey' ? '/bins-casey.json' : null].map((u) => u && get(u)));
  const S = T('cs'), W = MAIN[lang]?.co || MAIN.en.co, loc = lang === 'zh-Hans' ? 'zh-CN' : 'en-AU', rows = [], src = [];
  const money = (v) => `$${num(v)}`, fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
  const w = ws?.councils?.[key];
  const zones = cb?.suburbs?.[Object.keys(cb.suburbs).find((k) => k.toLowerCase() === rec.name.toLowerCase())];
  if (w || zones || slug === 'ballarat') {
    const v = w ? wasteView({ ...w, fy: ws.fy, back: ws.back, state: ws.state }, W) : { rows: [], lines: [] };
    const days = binDays(zones).map((d) => W.days[d]);
    const day = days.length ? `<p class="cs-day">${esc(fill(W.daysCasey, { d: days.join(lang === 'zh-Hans' ? '、' : ', ') }))}${SP}<a href="${base}/vic/council/${slug}/#bins">${esc(W.cycle)} →</a></p>`
      + `<p class="co-cal">${esc(W.binCal)} ${binDays(zones).map((d) => `<a href="/calendar/${lang === 'zh-Hans' ? 'zh-' : ''}bins-${d.toLowerCase()}.ics" download>${esc(fill(W.binCalDay, { d: W.days[d] }))}</a>`).join(' · ')}</p>`
      : slug === 'ballarat' ? `<p>${esc(W.dayAsk)}</p><form class="co-bin" data-bin-here><label class="sr" for="bin-here">${esc(W.binAsk)}</label><div><input id="bin-here" type="search" autocomplete="street-address" placeholder="${esc(W.binPh)}" required minlength="4"><button type="submit">${esc(W.binGo)}</button></div></form><div class="co-bin-out" aria-live="polite"></div>`
      : `<p class="mut">${esc(fill(W.dayNone, { c: name }))}</p>`;
    rows.push(`<li><b>${esc(S.bins)}</b>`
      + (v.rows.length ? `<table class="cs-often"><tbody>${v.rows.map(([k, o]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(o)}</td></tr>`).join('')}</tbody></table>` : '')
      + `<div class="cs-dayh"><b>${esc(W.dayH)}</b>${day}</div>`
      + v.lines.map((l) => `<span class="hl-sub">${esc(l)}</span>`).join('') + `<p class="src">${esc([w ? 'EPA Victoria' : '', zones ? 'City of Casey' : '', slug === 'ballarat' ? 'City of Ballarat' : ''].filter(Boolean).join(', '))}</p></li>`);
    if (w) src.push('EPA Victoria');
    if (zones) src.push('City of Casey');
    if (slug === 'ballarat') src.push('City of Ballarat');
  }
  const r = rl?.councils?.[key];
  const af = affLines(rl?.affordable?.councils?.[key], rl?.affordable, W, zhP);
  if (r?.all) { rows.push(`<li><b>${esc(S.rentH)}</b><span>${esc(fill(W.rent, { a: money(r.all.now), s: rl.state?.all ? money(rl.state.all.now) : '—', g: r.all.ago ? money(r.all.ago) : '—' }))}</span>${af ? `<span class="hl-sub">${esc(af[0])}</span>` : ''}<p class="src">${af ? `${esc(af[1])} ` : ''}${esc(fill(W.rentSrc, { p: zhP(rl.period || '') }))}</p></li>`); src.push('Homes Victoria'); }
  const p = pl?.[slug];
  if (p && rec.centre) {
    const R = 6371, rad = (x) => (x * Math.PI) / 180, km = (b) => 2 * R * Math.asin(Math.sqrt(Math.sin(rad(b[0] - rec.centre[0]) / 2) ** 2 + Math.cos(rad(rec.centre[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - rec.centre[1]) / 2) ** 2));
    const near = Object.entries(p).map(([k, v]) => [k, v.map((x) => ({ ...x, km: km(x.at) })).filter((x) => x.km <= 2).sort((a, b) => a.km - b.km)]).filter(([, v]) => v.length);
    if (near.length) {
      rows.push(`<li><b>${esc(S.placesH)}</b>${near.map(([k, v]) => `<span>${esc(W.pl[k] || k)}${esc(W.sep || ': ')}${v.slice(0, 4).map((x) => `<span lang="en">${esc(x.name)}</span> (${esc(num(x.km, 1))} km)`).join(', ')}${v.length > 4 ? ` +${v.length - 4}` : ''}</span>`).join('')}<p class="src">${esc(W.plSrc[slug] || '')}</p></li>`);
      src.push(slug === 'casey' ? 'City of Casey' : 'City of Ballarat');
    }
  }
  const n = nw?.councils?.[slug];
  if (n?.items?.length) {
    rows.push(`<li><b>${esc(S.newsH)}</b><ul class="hl-ps">${n.items.slice(0, 3).map((x) => `<li><a href="${esc(x.link)}" target="_blank" rel="noopener" lang="en">${esc(x.title)}</a>${x.date ? ` · ${esc(new Date(x.date).toLocaleDateString(loc, { day: 'numeric', month: 'short', timeZone: 'Australia/Melbourne' }))}` : ''}</li>`).join('')}</ul></li>`);
    src.push(name);
  }
  if (!rows.length) return;
  host.insertAdjacentHTML('beforeend', `<div class="card hl cs"><h3>${esc(fill(S.title, { c: name }))}</h3><ul class="hl-l">${rows.join('')}</ul>`
    + `<p class="hl-more"><a href="${base}/vic/council/${slug}/">${esc(S.more)} →</a></p></div>`);
  mountBinLookup(host.querySelector('[data-bin-here]'), W, loc);
}
// PM2.5 at the nearest EPA air site within 15 km, against the 1-day standard, and how many days were over it
// in our own daily record (EPA's API keeps no past).
async function airFill() {
  const host = $('#wx .wrap'); if (!host || !rec.centre) return;
  const d = await fetch('/air-epa-vic.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const R = 6371, rad = (x) => (x * Math.PI) / 180, km = (b) => 2 * R * Math.asin(Math.sqrt(Math.sin(rad(b[0] - rec.centre[0]) / 2) ** 2 + Math.cos(rad(rec.centre[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - rec.centre[1]) / 2) ** 2));
  const s = d?.sites?.filter((x) => Number.isFinite(x.pm24h) && x.until && Date.now() - Date.parse(x.until) < 6 * 36e5).map((x) => ({ ...x, km: km(x.at) })).filter((x) => x.km <= 15).sort((p, q) => p.km - q.km)[0];
  if (!s) return;
  const A = T('air'), loc = lang === 'zh-Hans' ? 'zh-CN' : 'en-AU', h = d.days?.sites?.[s.id], since = d.days?.since && new Date(d.days.since).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' });
  const over = s.pm24h > 25;
  host.insertAdjacentHTML('afterbegin', `<div class="lv-one"><div class="card lv bch air ${over ? 'bch-over' : 'bch-ok'}"><h3>${esc(fill2(A.title, { s: s.name, km: num(s.km, 1) }))}</h3>`
    + `<p class="bch-v"><b>${esc(over ? A.over : A.ok)}</b> · ${esc(fill2(A.now, { v: num(s.pm24h, 1) }))}</p>`
    // A full year from EPA's own yearly figures where we have them; our daily record takes over once it covers a year.
    + `<p class="lv-sub">${esc(h?.n >= 365 ? fill2(h.over ? A.daysN : A.days0, { d: since, n: h.n, o: h.over }) : rec.air?.pm25?.daysOver != null ? fill2(A.year, { y: rec.air.year, n: rec.air.pm25.daysOver, s: rec.air.name }) : h?.n ? fill2(h.over ? A.daysN : A.days0, { d: since, n: h.n, o: h.over }) : fill2(A.start, { d: since || '' }))}</p>`
    + `<p class="src">${esc(A.how)}</p><p class="src">${esc(A.src)}</p></div></div>`);
}
// The nearest bay beach EPA samples, within 3 km: its latest lab results against the swimming standard.
// Results are days old by the time they are published, so the card links to Beach Report for today's forecast.
async function beachFill() {
  const host = $('#wx .wrap'); if (!host || !rec.centre) return;
  const d = await fetch('/beaches-vic.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const R = 6371, rad = (x) => (x * Math.PI) / 180, km = (b) => 2 * R * Math.asin(Math.sqrt(Math.sin(rad(b[0] - rec.centre[0]) / 2) ** 2 + Math.cos(rad(rec.centre[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - rec.centre[1]) / 2) ** 2));
  const b = d?.sites?.map((x) => ({ ...x, km: km(x.at) })).filter((x) => x.km <= 3).sort((p, q) => p.km - q.km)[0];
  if (!b) return;
  const B = T('bch'), r = beachRating(b.s), last = b.s[0], age = daysAgo(last.at), loc = lang === 'zh-Hans' ? 'zh-CN' : 'en-AU';
  const when = (iso) => new Date(`${iso}:00`).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' });
  const val = (x) => `${x.q === '<' ? (lang === 'zh-Hans' ? '低于 ' : 'under ') : x.q === '>' ? (lang === 'zh-Hans' ? '高于 ' : 'over ') : ''}${num(x.v)}`;
  host.insertAdjacentHTML('beforeend', `<div class="lv-one lv-gap"><div class="card lv bch bch-${r}"><h3>${esc(fill2(B.title, { b: b.name }))}</h3>`
    + `<p class="bch-v"><b>${esc(B.r[r])}</b> · ${esc(fill2(B.last, { d: when(last.at), v: val(last) }))}</p>`
    + (age > 14 ? `<p class="lv-sub">${esc(fill2(B.old, { n: age }))}</p>` : '')
    + `<ol class="bch-s">${b.s.slice(0, 6).reverse().map((x) => `<li title="${esc(`${when(x.at)} · ${val(x)}`)}"><i style="height:${Math.min(100, Math.round((x.v / 500) * 100))}%" class="${x.v > 500 ? 'over' : x.v > 200 ? 'high' : ''}"></i><span>${esc(new Date(`${x.at}:00`).toLocaleDateString(loc, { day: 'numeric', month: 'short' }))}</span></li>`).join('')}</ol>`
    + `<p class="src">${esc(B.how)}${SP}<a href="https://www.epa.vic.gov.au/check-air-and-water-quality" target="_blank" rel="noopener">${esc(B.today)} ↗</a></p>`
    + `<p class="src">${esc(fill2(B.src, { km: num(b.km, 1) }))}</p></div></div>`);
}
// Animals people recorded within 3 km since 2021 (GBIF: Victorian Biodiversity Atlas, iNaturalist CC0/CC BY,
// museums, Reef Life Survey). Threatened species are left out on purpose. One tab per group, busiest first.
// Animals seen around here: group tabs and a name search over the list; tapping a species opens its months
// around this suburb, asked of GBIF once (same filters as the list) and kept for the visit.
async function wildFill() {
  const d = await fetch(`/wildlife/${rec.id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!d?.a?.length) return;
  const W = T('wl'), zh = lang === 'zh-Hans', loc = zh ? 'zh-CN' : 'en-AU';
  const groups = [...new Set(d.a.map((r) => r[3]))];
  const en = (r) => (/^[A-Z]{2,6}$/.test(r[1] || '') ? '' : r[1]);
  const name = (r) => (zh && r[2]) || en(r) || r[0];
  const sub = (r) => [zh && r[2] && en(r) ? en(r) : '', r[0]].filter(Boolean);
  const mon = (i) => new Date(2026, i, 1).toLocaleDateString(loc, { month: zh ? 'numeric' : 'narrow' }).replace('月', '');
  const monLong = (i) => new Date(2026, i, 1).toLocaleDateString(loc, { month: 'long' });
  const bars = (m) => { const top = Math.max(...m), pk = peakMonths(m); return `<ol>${m.map((v, i) => `<li class="${pk.includes(i) ? 'pk' : ''}" title="${esc(monLong(i))}: ${esc(fill2(W.rec, { n: num(v) }))}"><i style="height:${top && v ? Math.max(4, Math.round((v / top) * 100)) : 0}%"></i><span>${esc(mon(i))}</span></li>`).join('')}</ol>`; };
  const busy = peakMonths(d.m).sort((a, b) => a - b).map(monLong);
  const row = (r) => `<li data-wl-k="${r[5]}"><button type="button" class="wl-r" aria-expanded="false"><span class="wl-th" aria-hidden="true"></span><span class="wl-n"><b>${esc(name(r))}</b><span>${sub(r).map((x, i, all) => i === all.length - 1 ? `<i>${esc(x)}</i>` : esc(x)).join(' · ')}</span></span><em>${esc(fill2(W.rec, { n: num(r[4]) }))}</em><s aria-hidden="true"></s></button><div class="wl-d" hidden></div></li>`;
  const many = d.a.length > 12;
  const body = `<div class="card wl">${many ? `<label class="wl-q"><span class="vh">${esc(W.find)}</span><input type="search" placeholder="${esc(W.find)}" autocomplete="off" enterkeyhint="search"></label>` : ''}<div class="wl-tabs" role="tablist">${groups.map((g, i) => `<button role="tab" aria-selected="${i === 0}" data-wl="${g}">${esc(W.g[g])} <small>${d.a.filter((r) => r[3] === g).length}</small></button>`).join('')}</div><p class="wl-tip">${esc(W.tap)}</p>`
    + groups.map((g, i) => { const rs = d.a.filter((r) => r[3] === g); return `<div data-wl-p="${g}"${i ? ' hidden' : ''}><ul class="wl-list${rs.length > 10 ? ' is-cut' : ''}">${rs.map(row).join('')}</ul>${rs.length > 10 ? `<button type="button" class="wl-more">${esc(fill2(W.more, { n: rs.length }))}</button>` : ''}</div>`; }).join('')
    + '<p class="wl-none" hidden></p>'
    + `<div class="wl-m"><p>${esc(busy.length ? fill2(W.busy, { m: busy.join(zh ? '、' : ', ') }) : '')}</p>${bars(d.m)}</div>`
    + `<p class="src">${esc(fill2(W.how, { km: d.radiusKm, n: num(d.n) }))}${SP}<a href="${base}/wildlife/">${esc(W.map)} →</a> ${esc(W.src)}</p></div>`;
  const html = sec('around', 'wl', W.eyebrow, fill2(W.title, { name: rec.name }), W.note, body);
  const gal = $('#gal'); if (gal) gal.insertAdjacentHTML('beforebegin', html); else $('main').insertAdjacentHTML('beforeend', html);
  const card = $('#wl .wl'), byKey = new Map(d.a.map((r) => [String(r[5]), r]));
  const centre = rec.checks?.centre || rec.centre;
  let tab = groups[0];
  const show = (g) => { tab = g; card.querySelectorAll('[data-wl]').forEach((x) => x.setAttribute('aria-selected', x.dataset.wl === g)); card.querySelectorAll('[data-wl-p]').forEach((u) => { u.hidden = u.dataset.wlP !== g; }); thumbs(card.querySelector(`[data-wl-p="${g}"]`)); };
  // Search: hide rows that don't match, recount each tab, and move to the first group with a match.
  const search = (q) => {
    const hits = {};
    for (const li of card.querySelectorAll('[data-wl-k]')) { const r = byKey.get(li.dataset.wlK), ok = nameMatch([r[0], r[1], r[2]], q); li.hidden = !ok; if (ok) hits[r[3]] = (hits[r[3]] || 0) + 1; }
    for (const b of card.querySelectorAll('[data-wl]')) { const n = hits[b.dataset.wl] || 0; b.querySelector('small').textContent = n; b.disabled = !n; }
    const none = card.querySelector('.wl-none'), any = Object.keys(hits).length;
    none.hidden = !!any; none.textContent = any ? '' : fill2(W.noMatch, { q: q.trim() });
    card.querySelectorAll('[data-wl-p]').forEach((u) => { if (!any) u.hidden = true; });
    if (any) show(hits[tab] ? tab : groups.find((g) => hits[g]));
  };
  let ds = null;
  const datasets = async () => (ds ||= fetch('/wildlife/datasets.json').then((r) => (r.ok ? r.json() : { keys: [] })).then((x) => x.keys || []).catch(() => []));
  const months = async (k) => {
    const key = `wlm:${rec.id}:${k}`;
    try { const c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c) return c; } catch {}
    const res = await fetch(monthUrl({ taxonKey: k, lat: centre[0], lon: centre[1], km: d.radiusKm || 3, datasets: await datasets() }), { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(String(res.status));
    const m = monthsFrom(await res.json());
    try { sessionStorage.setItem(key, JSON.stringify(m)); } catch {}
    return m;
  };
  const mediaCache = new Map();
  const media = (k) => { if (!mediaCache.has(k)) mediaCache.set(k, fetch(`/wildlife/sp/${k}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null)); return mediaCache.get(k); };
  // Small photos on the rows people can see; credit is in the title and in full when the row opens.
  const thumbs = (scope) => scope.querySelectorAll('li:not([hidden]) .wl-th:empty').forEach((el) => {
    if (el.closest('.is-cut') && [...el.closest('ul').children].indexOf(el.closest('li')) >= 10) return;
    media(el.closest('[data-wl-k]').dataset.wlK).then((m) => { if (m?.img && !el.childElementCount) el.innerHTML = `<img src="${esc(m.img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" title="${esc(`${W.photo}: ${String(m.by || '').replace(/\s*\(?\s*https?:\S*\s*\)?/g, '')} · ${m.lic}`)}">`; });
  });
  const detail = async (li) => {
    const k = li.dataset.wlK, r = byKey.get(k), box = li.querySelector('.wl-d');
    const links = `<p class="wl-links"><a href="${base}/wildlife/?sp=${k}">${esc(W.onMap)} →</a><a href="https://www.gbif.org/species/${k}" target="_blank" rel="noopener">${esc(W.gbif)} ↗</a></p>`;
    box.innerHTML = `<div class="wl-dc"><div class="wl-media"></div><div class="wl-dr"><div class="wl-m wl-m-sp is-loading"><p>${esc(W.loadingM)}</p>${bars(Array(12).fill(0))}</div>${links}</div></div>`;
    media(k).then((m) => {
      const h = mediaHtml(m, { zh, name: name(r), size: 'small' }); if (!h) return;
      const t = document.createElement('div'); t.innerHTML = h;
      box.querySelector('.wl-media').append(...t.querySelectorAll('.wm-fig'));
      const intro = t.querySelector('.wm-intro'); if (intro) box.querySelector('.wl-dr').prepend(intro);
    });
    if (!centre) { box.querySelector('.wl-m').remove(); return; }
    try {
      const m = await months(k), total = m.reduce((a, b) => a + b, 0), pk = peakMonths(m).sort((a, b) => a - b).map(monLong);
      const head = !total ? W.noMonths : fill2(W.spBusy, { name: rec.name, m: pk.join(zh ? '、' : ', ') });
      box.querySelector('.wl-m').outerHTML = `<div class="wl-m wl-m-sp"><p>${esc(head)}</p>${bars(m)}${total && total < 6 ? `<small>${esc(W.few)}</small>` : ''}</div>`;
    } catch {
      box.querySelector('.wl-m').outerHTML = `<div class="wl-m wl-m-sp"><p class="mut">${esc(W.failM)} <button type="button" class="wl-retry">${esc(W.retry)}</button></p></div>`;
    }
    void r;
  };
  card.addEventListener('click', (e) => {
    const t = e.target.closest('[data-wl]'); if (t) { show(t.dataset.wl); return; }
    const mo = e.target.closest('.wl-more'); if (mo) { mo.previousElementSibling.classList.remove('is-cut'); thumbs(mo.parentElement); mo.remove(); return; }
    if (e.target.closest('.wl-retry')) { detail(e.target.closest('[data-wl-k]')); return; }
    const b = e.target.closest('.wl-r'); if (!b) return;
    const li = b.closest('[data-wl-k]'), open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', open); li.classList.toggle('open', open); li.querySelector('.wl-d').hidden = !open;
    if (open && !li.querySelector('.wl-d').childElementCount) detail(li);
  });
  card.querySelector('.wl-q input')?.addEventListener('input', (e) => { card.querySelectorAll('.is-cut').forEach((u) => u.classList.remove('is-cut')); card.querySelectorAll('.wl-more').forEach((b) => b.remove()); search(e.target.value); thumbs(card); });
  // Coming from the map with a group or a species chosen: open that tab, or that animal's row.
  const qs = new URLSearchParams(location.search), wg = qs.get('wg'), wsp = qs.get('wsp');
  if (wg && groups.includes(wg)) show(wg); else show(tab);
  const li = wsp && card.querySelector(`[data-wl-k="${CSS.escape(wsp)}"]`);
  if (li) { show(byKey.get(wsp)[3]); li.closest('.is-cut')?.classList.remove('is-cut'); li.closest('[data-wl-p]').querySelector('.wl-more')?.remove(); li.querySelector('.wl-r').click(); }
}
// Right now nearby: the site's live feeds within 5 km of the centre (updated every 15 minutes on the server).
function liveShell() {
  return sec('suburb', 'nearnow', T('lvEyebrow'), T('lvTitle', { name: rec.name }), T('lvNote'), '<div class="card lv-card" id="lv-list"><p class="mut">' + esc(T('lvLoading')) + '</p></div>');
}
// PTV notices on the lines that serve this suburb, from the 15-minute file: on now or coming up, one line each,
// linking to that line on the Trains and trams page.
async function dzFill() {
  const el = document.getElementById('kn-dz'), keys = Object.keys(rec.transport?.routes || {}).map((k) => k.split('|')[0]).filter((k) => k.startsWith('train:') || k.startsWith('tram:'));
  if (!el || !keys.length) return;
  const [dz, lv] = await Promise.all([getJson('/disruptions-vic.json'), getJson('/lines-vic.json')]);
  if (!dz?.items) return;
  const D = MAIN[lang]?.dz || MAIN.en.dz, loc = lang === 'zh-Hans' ? 'zh-CN' : 'en-AU', now = new Date();
  const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
  const hm = (m) => new Date(2000, 0, 1, Math.floor(m / 60) % 24, m % 60).toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' });
  const rows = [...new Set(keys)].map((k) => ({ k, l: lineNotices(dz.items, k, lv?.lines, now) })).filter((r) => r.l.length);
  if (!rows.length) return;
  el.innerHTML = `<div class="kn-dz"><h4>${esc(D.nearH)}</h4>` + rows.map(({ k, l }) => {
    const { x, s, from, to } = l[0];
    const when = s.state === 'now' ? D.nowTag : x.hours && s.tonight ? fill(D.tonight, { t: hm(x.hours.from) }) : x.start ? fill(D.soon, { t: new Date(x.start).toLocaleString(loc, { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }) }) : '';
    const where = from ? (from === to ? fill(D.at, { a: from }) : fill(D.stretch, { a: from, b: to })) : '';
    const name = k.startsWith('train:') ? k.slice(6) : k.slice(5);
    return `<a class="kn-dz-i ${s.state}" href="${base}/disruptions/?l=${encodeURIComponent(k)}"><span class="rt-chip"${chipStyle(rec.transport.routes[Object.keys(rec.transport.routes).find((r) => r.split('|')[0] === k)]?.[0]?.c)}>${esc(name)}</span><span><b>${esc(when)}</b> ${esc(D.kinds[x.kind] || '')}${where ? ` · ${esc(where)}` : ''}${l.length > 1 ? ` · ${esc(fill(D.moreN, { n: l.length - 1 }))}` : ''} ›</span></a>`;
  }).join('') + '</div>';
}
const fill2 = (str, o) => str.replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m));
// Print: a plain page with just the place, its summary and the checklist, which prints cleanly on any printer.
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-rk-print]')) return;
  const w = open('', '_blank'); if (!w) return;
  const card = $('.rk').cloneNode(true); card.querySelector('.rk-print')?.remove();
  w.document.write(`<!DOCTYPE html><html lang="${document.documentElement.lang}"><meta charset="utf-8"><title>${esc(rec.name)} · ${esc(document.title)}</title>`
    + '<style>body{font:15px/1.5 system-ui,-apple-system,"PingFang SC",sans-serif;color:#111;margin:32px;max-width:760px}h1{margin:0 0 6px;font-size:30px}ul{list-style:none;padding:0}li{display:grid;grid-template-columns:1fr auto;gap:2px 16px;padding:9px 0;border-top:1px solid #ddd}small{grid-column:1/-1;color:#555;font-size:12px}.rk-s{font-weight:700}.rk-in .rk-s{color:#a3180f}h3{font-size:18px;margin:22px 0 4px}.src{color:#555;font-size:12px}footer{margin-top:24px;color:#555;font-size:12px}</style>'
    + `<h1>${esc(rec.name)}</h1><p>${esc($('.hero .lede')?.textContent || '')}</p>${card.innerHTML}<footer>${esc(location.href)}</footer>`);
  w.document.close(); w.focus(); w.print();
});
// Each route's on-time share from our own count, once there is enough of it, beside its frequency.
async function onTimeFill() {
  const rows = document.querySelectorAll('.rt-li[data-route]');
  if (!rows.length) return;
  const pq = (await getJson('/punctuality-lines-vic.json'))?.lines;
  if (!pq) return;
  for (const b of rows) {
    const q = pq[b.dataset.route.split('|')[0]];
    if (!ready(q) || b.querySelector('.rt-on')) continue;
    // Inside the row's text, not a link: the row is already a button.
    b.querySelector('.rt-w')?.insertAdjacentHTML('beforeend', `<span class="rt-on${q.on < 80 ? ' low' : ''}">${esc(T('rtOnTime', { p: q.on }))}</span>`);
  }
}
// What VicTraffic has posted near here since our record began: flooded roads, fallen trees, landslips.
function rhLine(c) {
  if (!c) return '';
  const d = new Date(`${c.since}T12:00:00`).toLocaleDateString(lang === 'zh-Hans' ? 'zh-CN' : 'en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
  const parts = ['flood', 'hazard', 'slip', 'fire', 'emerg'].filter((k) => c[k]).map((k) => T(`rhK_${k}`, { n: c[k] }));
  return `<p class="lvn-hist">${esc(parts.length ? T('rhSome', { d, list: parts.join(T('rhJoin')) }) : T('rhNone', { d }))}</p>`;
}
async function liveFill() {
  const box = document.getElementById('lv-list'); if (!box || !rec.centre) return;
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [news, roads, incidents, rh] = await Promise.all([get('/news.json'), get('/roads.json'), get('/incidents.json'), get('/road-history-vic.json')]);
  const items = liveNear({ news, roads, incidents }, rec.centre, { r: 5, n: 8 }), now = Date.now();
  const words = { min: T('lvMin'), h: T('lvH'), d: T('lvD') };
  const upd = [news?.updated, roads?.updated].filter(Boolean).sort().pop();
  box.innerHTML = (items.length ? `<ul class="lvn">${items.map((x) => `<li class="lvn-${x.kind}"><span class="lvn-tag">${esc(T(`lvK_${x.kind}`))}</span><div><b>${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)} ↗</a>` : esc(x.title)}</b>`
    + `<small>${esc([zhSub(x.sub), T('spKm', { km: num(x.km, 1) }), x.date ? ago(x.date, now, words) : ''].filter(Boolean).join(' · '))}</small></div></li>`).join('')}</ul>`
    : `<p class="lvn-none">${esc(T('lvNone'))}</p>`)
    + rhLine(nearCounts(rh, rec.centre))
    + `<p class="src">${esc(T('lvSrc', { t: upd ? new Date(upd).toLocaleString(lang === 'zh-Hans' ? 'zh-CN' : 'en-AU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Australia/Melbourne' }) : '–' }))}</p>`;
}

// Commute check: to a common destination by 9 am on a weekday, from the timetable (scripts/commute-to.mjs). The
// choice is kept in the browser and shared with the compare page.
const CM_KEY = 'cm-dest';
// 'at' is the reader's own place (an address or a map spot, kept as cm-at): its trip comes from the grid files.
const cmSpot = () => { try { return JSON.parse(localStorage.getItem('cm-at')); } catch { return null; } };
const cmDest = () => { try { return localStorage.getItem(CM_KEY) || (cmSpot()?.at ? 'at' : 'cbd'); } catch { return 'cbd'; } };
let cmMine = null; // { key, trip } for the saved spot
async function cmLoadSpot() {
  const sp = cmSpot(); if (!sp?.at) return;
  const key = sp.at.join(','); if (cmMine?.key === key) return;
  const idx = await fetch('/commute-at/index.json').then((r) => r.json()).catch(() => null);
  const c = idx && nearestCell(idx.cells, sp.at, 0.9);
  const trip = c ? decode(await fetch(`/commute-at/${c.i}.json`).then((r) => r.json()), idx).get(rec.id.split('/')[1]) || null : null;
  cmMine = { key, trip, outside: !c };
}
const zhUI = () => lang === 'zh-Hans';
function cmHow(x) {
  if (x.kind === 'walk') return T('cmWalk');
  const ride = x.kind === 'train' ? T('rtLineN', { r: x.route }) : T(x.kind === 'tram' ? 'rtTramN' : 'rtBusN', { r: x.route });
  return x.legs > 1 ? T('cmFirst', { r: ride, n: x.legs - 1 }) : T('cmDirect', { r: ride });
}
function commuteCard() {
  const c = rec.commute; if (!c?.to?.length) return '';
  const sp = cmSpot(), P = MAIN[lang].pp, mine = cmDest() === 'at' && sp?.at && cmMine ? { id: 'at', en: sp.name || P.spot, zh: sp.name || P.spot, min: cmMine.trip?.min ?? null, ...(cmMine.trip || {}) } : null;
  const pick = mine || c.to.find((x) => x.id === cmDest()) || c.to[0];
  const name = (x) => (zhUI() ? x.zh : x.en);
  const max = Math.max(...c.to.map((x) => x.min || 0), 1);
  const main = pick.min != null
    ? `<div class="cm-main"><b>${esc(T('cmMin', { n: pick.min }))}</b><span>${esc(T('cmLeave', { t: pick.leave }))}</span><span class="cm-how">${esc(cmHow(pick))}</span></div>`
    : `<div class="cm-main"><b>${esc(pick.id === 'at' && cmMine?.outside ? P.outside : T('cmNone'))}</b></div>`;
  const rows = [...c.to].sort((a, b) => (a.min ?? 999) - (b.min ?? 999)).map((x) => `<li><button type="button" data-cm="${esc(x.id)}" aria-pressed="${x.id === pick.id}"><span>${esc(name(x))}</span>`
    + (x.min != null ? `<i style="--w:${Math.max(4, (x.min / max) * 100).toFixed(0)}%"></i><em>${esc(T('cmShort', { n: x.min }))}</em>` : `<i></i><em>${esc(T('cmNoShort'))}</em>`) + '</button></li>').join('');
  return `<div class="card cm" id="cm-card"><h3>${esc(T('cmTitle'))}</h3><label class="cm-sel"><span>${esc(T('cmTo'))}</span><select data-cm-sel>${c.to.map((x) => `<option value="${esc(x.id)}"${x.id === pick.id ? ' selected' : ''}>${esc(name(x))}</option>`).join('')}${sp?.at ? `<option value="at"${pick.id === 'at' ? ' selected' : ''}>${esc(sp.name || P.spot)}</option>` : ''}<option value="pick">${esc(P.other)}</option></select></label>`
    + main + `<details class="cm-all"><summary>${esc(T('cmAll'))}</summary><ul>${rows}</ul></details>`
    + `<a class="cm-map" href="${base}/commute/?${pick.id === 'at' ? `at=${sp.at.map((v) => v.toFixed(5)).join(',')}&n=${encodeURIComponent(sp.name || '')}` : `to=${esc(pick.id)}`}&in=45">${esc(T('cmMapLink', { to: name(pick) }))} →</a>`
    + `<p class="src">${esc(T('cmNote', { d: c.day ? `${c.day.slice(6, 8)}/${c.day.slice(4, 6)}/${c.day.slice(0, 4)}` : '' }))}</p></div>`;
}
async function setCm(id) {
  if (id === 'pick') {
    const got = await pickPlace(MAIN[lang].pp, { lang: zhUI() ? 'zh' : 'en', start: rec.centre });
    if (!got) { setCm(cmDest()); return; }
    try { localStorage.setItem('cm-at', JSON.stringify(got)); } catch { /* private mode */ }
    id = 'at';
  }
  if (id === 'at') { await cmLoadSpot(); try { localStorage.removeItem(CM_KEY); } catch { /* private mode */ } }
  else try { localStorage.setItem(CM_KEY, id); } catch { /* private mode */ }
  const old = document.getElementById('cm-card'), open = old?.querySelector('details')?.open;
  if (!old) return;
  old.outerHTML = commuteCard();
  if (open) document.querySelector('#cm-card details').open = true;
}
document.addEventListener('change', (e) => { if (e.target.matches('[data-cm-sel]')) { setCm(e.target.value); document.querySelector('[data-cm-sel]')?.focus(); } });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-cm]'); if (b) setCm(b.dataset.cm); });

// The spot-check popup: planning answers (null while loading), then what is nearest.
function spotHtml(at, a, done) {
  const tp = rec.transport || {}, h = rec.health || {};
  const yn = (v, yes, no) => (v == null ? `<em>${esc(T(done ? 'spNoData' : 'spLoading'))}</em>` : esc(T(v ? yes : no)));
  const row = (lab, val, bad) => `<div class="sp-r${bad ? ' bad' : ''}"><span>${esc(lab)}</span><b>${val}</b></div>`;
  const stop = (kind, lab) => { const x = nearest((tp[kind]?.all || []).map((s) => ({ name: s[0], at: [s[1], s[2]], rs: s[4] || [] })), at)[0];
    if (!x || x.km > 1.5) return '';
    const best = x.rs.map((r) => tp.routes?.[`${kind}:${r}`]?.[0]).filter((v) => v?.every).sort((p, q) => p.every - q.every)[0];
    return row(lab, `${esc(x.name)}<small>${esc(T('spWalk', { n: walkMin(x.km) }))}${best ? ` · ${esc(T('spEvery', { n: best.every }))}` : ''}</small>`); };
  // Stops and stations are stored for the whole suburb and 1 km round its centre: outside both, a nearer stop may
  // exist that the page does not have, so say so instead.
  const far = rec.centre && nearest([{ at: rec.centre }], at)[0].km > 0.8 && !inOutline(rec.outline, at);
  const st = far ? null : nearest((tp.train || []).map((x) => ({ name: x.name, at: x.at })), at)[0];
  const sc = nearest(rec.schools?.near || [], at)[0];
  const ed = nearest([h.nearestEd, ...(h.otherEds || [])].filter(Boolean), at)[0];
  const zone = a?.kind ? T(`spZone_${a.kind}`) + (a.zone ? ` (${a.zone})` : '') : null;
  return `<div class="spot"><b class="spot-h">${esc(T('spTitle'))}</b>`
    + row(T('spFlood'), a ? yn(a.flood ? a.flood.length > 0 : null, 'spYesFlood', 'spNo') : yn(null), a?.flood?.length)
    + row(T('spFire'), a ? yn(a.bushfire, 'spYesFire', 'spNo') : yn(null), a?.bushfire)
    + (a?.landslip ? row(T('spSlip'), esc(T('spYes')), true) : '') + (a?.airport ? row(T('spAir'), esc(T('spYes')), true) : '')
    + (a?.heritage ? row(T('spHeritage'), esc(T('spYes'))) : '')
    + (a ? row(T('spZone'), zone ? esc(zone) : yn(null)) : '')
    + (st ? row(T('spStation'), `${esc(st.name.replace(/ Station$/, ''))}<small>${esc(T('spKm', { km: num(st.km, 1) }))}</small>`) : '')
    + (far ? row(T('spBus'), `<em>${esc(T('spFar'))}</em>`) : stop('tram', T('spTram')) + stop('bus', T('spBus')))
    + (sc ? row(T('spSchool'), `${esc(sc.name)}<small>${esc(T('spKm', { km: num(sc.km, 1) }))}</small>`) : '')
    + (ed ? row(T('spEd'), `${esc(ed.name)}<small>${esc(T('spKm', { km: num(ed.km, 1) }))}</small>`) : '')
    + `<p class="spot-src">${esc(T('spSrc'))}</p></div>`;
}

// Routes: every train line, tram and bus route at the stops near the centre, as buttons. Each opens a window with
// where it runs, how often on a weekday, its first and last service, and the nearby stops it calls at.
const byNum = (a, b) => a.localeCompare(b, 'en', { numeric: true });
const rNum = (r) => r.split('|')[0];
// A stop's routes as rows: number, where it runs, how often. Tapping one opens the route, as the chips do.
function routeRows(kind, list) {
  const info = rec.transport?.routes || {}, uniq = [...new Set(list || [])].sort(byNum);
  if (!uniq.length) return '';
  return `<span class="rt-prows">${uniq.map((r) => { const x = info[`${kind}:${r}`]?.[0], to = (x?.name || '').replace(/ via .*$/i, '').replace(/ - /g, ' → ');
    return `<button type="button" class="rt-prow" data-route="${kind}:${esc(r)}"><span class="rt-chip rt-${kind}"${chipStyle(x?.c)}>${esc(rNum(r))}</span><span>${esc(to)}${x ? `<small>${esc(x.every ? everyShort(x.every) : T('rtFewShort'))}</small>` : ''}</span></button>`; }).join('')}</span>`;
}
function routesOf(tp) {
  const set = (kind) => [...new Set((tp[kind]?.all || []).flatMap((x) => x[4] || []))].sort(byNum);
  return { train: [...new Set((tp.train || []).flatMap((x) => x.lines || []))].sort(byNum), tram: set('tram'), bus: set('bus') };
}
// One row per route, most frequent first: number, where it runs, how often, first and last. Everything a
// reader would otherwise open route by route on the operator's site.
function routeList(tp) {
  const R = routesOf(tp), info = tp.routes || {};
  return ['train', 'tram', 'bus'].flatMap((kind) => R[kind].map((r) => ({ kind, r, x: info[`${kind}:${r}`]?.[0] || null })))
    .sort((a, b) => (a.x?.every ?? 999) - (b.x?.every ?? 999) || byNum(rNum(a.r), rNum(b.r)));
}
function routeRowHtml({ kind, r, x }) {
  const where = x?.name ? x.name.replace(/ - /g, ' → ') : T(kind === 'train' ? 'rtLineN' : kind === 'tram' ? 'rtTramN' : 'rtBusN', { r: rNum(r) });
  // Daytime frequency, and the weekday morning peak when it runs more often then (most train lines do).
  const freq = x ? (x.every ? everyShort(x.every) : T('rtFewShort')) + (x.pk && (!x.every || x.pk < x.every) ? ` · ${T('rtPeakShort', { n: x.pk })}` : '') : '';
  const cls = !x?.every ? 'rare' : x.every <= 15 ? 'often' : x.every <= 30 ? 'mid' : 'rare';
  return `<li><button type="button" class="rt-li" data-route="${kind}:${esc(r)}"><span class="rt-chip rt-${kind}"${chipStyle(x?.c)}>${esc(rNum(r))}</span><span class="rt-w">${esc(where)}${x ? `<small>${esc(T('rtSpan', { a: x.first, b: x.last }))}</small>` : ''}</span>${freq ? `<b class="rt-f ${cls}">${esc(freq)}</b>` : ''}</button></li>`;
}
// The transport card in a few plain lines, before any numbers or lists.
// "Every 16 min", or "only 2 trips 10 am–3 pm" when trips are an hour or more apart.
function everyShort(n) { return sparse(n) ? T('rtTripsDay', { n: sparse(n) }) : T('rtEveryShort', { n }); }
function everyLong(n) { return sparse(n) ? T('rtTripsDay', { n: sparse(n) }) : T('tpEvery', { n }); }
function plainTransit(tp) {
  const p = plain(tp, routeList(tp)), li = [], sep = lang === 'zh-Hans' ? '、' : ', ';
  const pk = (x) => (x.peak && x.peak < x.every ? T('tpPeak', { n: x.peak }) : '');
  if (p.stations.inside.length) li.push(T(p.stations.inside.length > 1 ? 'tpStInN' : 'tpStIn1', { s: p.stations.inside.join(sep) }));
  else if (p.stations.nearest) li.push(T('tpStNear', { s: p.stations.nearest.name, km: num(p.stations.nearest.km, 1) }));
  // More than five lines (the city): the four most frequent here, the rest in the route list below.
  const lines = p.lines.filter((x) => x.every), shown = lines.length > 5 ? lines.slice(0, 4) : lines;
  for (const l of shown) li.push(T('tpLineSvc', { line: l.line, freq: everyLong(l.every), pk: pk(l), last: l.last || '—', sun: l.sun === 0 ? T('tpSunNo') : l.sun ? (sparse(l.sun) ? T('rtTripsN', { n: sparse(l.sun) }) : T('tpSunN', { n: l.sun })) : '—' }));
  if (shown.length < lines.length) li.push(T('tpMoreLines', { n: lines.length - shown.length }));
  if (p.ride) li.push(T('tpPlainRide', { mode: T(p.ride.kind === 'tram' ? 'tpModeTram' : 'tpModeBus'), r: rNum(p.ride.r), freq: everyLong(p.ride.every) }) + pk(p.ride) + (p.ride.name ? T('tpPlainTo', { to: p.ride.name }) : '') + (p.ride.sun === 0 ? T('tpRideSun') : ''));
  if (p.city) li.push(p.city.from ? T('tpCityFrom', { n: p.city.minutes, st: p.city.from }) : T('tpPlainCity', { n: p.city.minutes }));
  if (tp.tram?.stops && tp.tram.level != null) li.push(T(tp.tram.level ? 'tpLevel' : 'tpLevel0', { n: tp.tram.level, t: tp.tram.stops }));
  const home = (tp.train?.length || tp.tram?.all?.length || tp.bus?.all?.length)
    ? `<form class="tp-home" data-tp-home><label for="tp-home-q">${esc(T('tpHomeH'))}</label><div><input id="tp-home-q" type="search" autocomplete="street-address" placeholder="${esc(T('tpHomePh'))}" required minlength="4"><button type="submit">${esc(T('tpHomeGo'))}</button></div><div class="tp-home-out" aria-live="polite"></div><small>${esc(T('tpHomeNote'))}</small></form>` : '';
  return `<div class="tp-plain ease-${p.ease}"><b>${esc(T(`tpEase_${p.ease}`))}</b>${li.length ? `<ul>${li.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<small>${esc(T('tpPlainWhen'))}</small></div>${home}`;
}
// "How far is it from your place?": the address goes from the browser to Nominatim; walking times to the nearest
// station and stops are worked out here from the stops the page already has.
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-tp-home]'); if (!f) return; e.preventDefault();
  const out = f.querySelector('.tp-home-out'), q = f.querySelector('input').value.trim(), tp = rec.transport || {};
  if (q.length < 4) return;
  out.textContent = '…';
  let hit;
  try { hit = (await geocode(/vic|victoria|\d{4}/i.test(q) ? q : `${q}, ${rec.name}`))[0]; } catch { out.innerHTML = `<p>${esc(T('tpHomeFail'))}</p>`; return; }
  if (!hit) { out.innerHTML = `<p>${esc(T('tpHomeNone'))}</p>`; return; }
  const at = hit.at, R = 6371, rad = (x) => (x * Math.PI) / 180;
  const km = (b) => 2 * R * Math.asin(Math.sqrt(Math.sin(rad(b[0] - at[0]) / 2) ** 2 + Math.cos(rad(at[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - at[1]) / 2) ** 2));
  const lines = [];
  const st = (tp.train || []).map((x) => ({ ...x, d: km(x.at) })).sort((a, b) => a.d - b.d)[0];
  if (st) lines.push(T('tpHomeSt', { w: walkMin(st.d), s: st.name.replace(/ (Railway )?Station$/, ''), l: (st.lines || []).join(', ') }));
  for (const k of ['tram', 'bus']) {
    const s0 = (tp[k]?.all || []).map((x) => ({ name: x[0], routes: [...new Set((x[4] || []).map((r) => rNum(String(r).split('|')[0])))], d: km([x[1], x[2]]) })).sort((a, b) => a.d - b.d)[0];
    if (s0 && s0.d <= 1.5) lines.push(T('tpHomeStop', { w: walkMin(s0.d), m: T(k === 'tram' ? 'tpModeTram' : 'tpModeBus'), s: s0.name, r: s0.routes.join(', ') || '—' }));
  }
  out.innerHTML = `<p class="tp-home-at" lang="en">${esc(hit.name)}</p>`
    + (rec.outline && !inOutline(rec.outline, at) ? `<p class="mut">${esc(T('tpHomeOut', { sub: rec.name }))}</p>` : '')
    + (lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '');
});
function routesRow(tp) {
  const all = routeList(tp);
  if (!all.length) return '';
  const SHOW = 6;
  return `<div class="rt-row"><h4>${esc(T(rec.outline ? 'rtTitle' : 'rtTitle1k', { n: all.length }))}</h4><p class="rt-hint">${esc(T('rtHint'))}</p><ul class="rt-list">${all.slice(0, SHOW).map(routeRowHtml).join('')}</ul>`
    + (all.length > SHOW ? `<button type="button" class="rt-btn ghost rt-more" data-rt-list>${esc(T('rtAll', { n: all.length }))}</button>` : '') + '</div>';
}
// Every route in one window, filterable by mode.
function allRoutesDialog() {
  const all = routeList(rec.transport || {});
  const d = dlg();
  const tabs = ['all', 'train', 'tram', 'bus'].filter((k) => k === 'all' || all.some((x) => x.kind === k));
  d.innerHTML = `<div class="rt-in"><header><h3 id="rt-h">${esc(T(rec.outline ? 'rtTitle' : 'rtTitle1k', { n: all.length }))}</h3><button type="button" class="rt-x" data-rt-close aria-label="${esc(T('rtClose'))}">✕</button></header>`
    + `<div class="rt-tabs" role="group">${tabs.map((k, i) => `<button type="button" data-rt-tab="${k}" aria-pressed="${i === 0}">${esc(T(k === 'all' ? 'rtAllTab' : k === 'train' ? 'rtTrain' : k === 'tram' ? 'rtTram' : 'rtBus'))}</button>`).join('')}</div>`
    + `<ul class="rt-list full">${all.map((x) => routeRowHtml(x).replace('<li>', `<li data-k="${x.kind}">`)).join('')}</ul><p class="src">${esc(srcLine())}</p></div>`;
  if (!d.open) d.showModal();
}
function dlg() {
  let d = document.getElementById('rt-dlg');
  if (!d) { document.body.insertAdjacentHTML('beforeend', '<dialog id="rt-dlg" class="rt-dlg" aria-labelledby="rt-h"></dialog>'); d = document.getElementById('rt-dlg');
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-rt-close]')) d.close();
      const t = e.target.closest('[data-rt-tab]'); if (t) { d.querySelectorAll('[data-rt-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b === t))); d.querySelectorAll('.rt-list li[data-k]').forEach((li) => { li.hidden = t.dataset.rtTab !== 'all' && li.dataset.k !== t.dataset.rtTab; }); } }); }
  return d;
}
function srcLine() { const dd = rec.transport?.routesDay; return T('rtSrc', { d: dd ? `${dd.slice(6, 8)}/${dd.slice(4, 6)}/${dd.slice(0, 4)}` : '' }); }
// How often it runs across the week: weekday peak, daytime and evening, then Saturday and Sunday with their hours.
// Older data files have none of this; then the table is left out.
function weekTable(x) {
  if (!('pk' in x)) return '';
  // Each row's window in hours (peak 7–9, day 10–3, evening 7–10), for routes that run only a few times.
  const gap = (n, h = 5) => esc(!n ? T('rtGapFew') : sparse(n, h) ? T('rtTripsN', { n: sparse(n, h) }) : T('rtGapN', { n }));
  const wk = (v) => (v ? `${gap(v.every)}<small>${esc(T('rtHours', { a: v.first, b: v.last }))}</small>` : esc(T('rtNoRun')));
  const rows = [[T('rtPk'), gap(x.pk, 2)], [T('rtDay'), gap(x.every)], [T('rtEv'), gap(x.ev, 3)], [T('rtSat'), wk(x.sat)], [T('rtSun'), wk(x.sun)]];
  return `<table class="rt-week"><caption>${esc(T('rtWeekH'))}</caption>${rows.map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${b}</td></tr>`).join('')}</table>`;
}
function routeDialog(key) {
  const [kind, r] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)], tp = rec.transport || {};
  const info = tp.routes?.[key] || [];
  const stops = kind === 'train' ? (tp.train || []).filter((x) => x.lines?.includes(r)).map((x) => [x.name, x.km])
    // Stops on both sides of a road share a name: list each name once, at its nearest.
    : [...new Map((tp[kind]?.all || []).filter((x) => x[4]?.includes(r)).map((x) => [x[0], x[3]]).reverse()).entries()].sort((a, b) => a[1] - b[1]);
  const lab = T(kind === 'train' ? 'rtLineN' : kind === 'tram' ? 'rtTramN' : 'rtBusN', { r: rNum(r) });
  const body = (info.length ? info : [null]).map((x) => (x ? `<div class="rt-v"><p class="rt-name">${esc(x.name.replace(/ - /g, ' → '))}</p><dl>`
    // The week table has the daytime gap in it; older files show it here instead.
    + ('pk' in x ? '' : `<div><dt>${esc(T('rtEvery'))}</dt><dd>${x.every ? esc(T('rtEveryN', { n: x.every })) : esc(T('rtFew'))}</dd></div>`)
    + `<div><dt>${esc(T('rtFirst'))}</dt><dd>${esc(x.first)}</dd></div><div><dt>${esc(T('rtLast'))}</dt><dd>${esc(x.last)}</dd></div></dl>${weekTable(x)}</div>`
    : `<p class="mut">${esc(T('rtNoInfo'))}</p>`)).join('');
  const d = dlg();
  d.innerHTML = `<div class="rt-in"><header><span class="rt-chip rt-${kind} big"${chipStyle(info[0]?.c)}>${esc(rNum(r))}</span><h3 id="rt-h">${esc(lab)}</h3><button type="button" class="rt-x" data-rt-close aria-label="${esc(T('rtClose'))}">✕</button></header>${body}`
    + (stops.length ? `<h4>${esc(T('rtStops', { n: stops.length }))}</h4><ul class="rt-stops">${stops.slice(0, 12).map(([n]) => `<li>${esc(n)}</li>`).join('')}</ul>` : '')
    + `<div class="rt-acts">${kind !== 'train' && stops.length ? `<button type="button" class="rt-btn" data-rt-map="${esc(key)}">${esc(T('rtOnMap'))}</button>` : ''}<a class="rt-btn ghost" href="https://www.ptv.vic.gov.au/journey" target="_blank" rel="noopener">${esc(T('tpPlan'))} ↗</a></div>`
    + `<p class="src">${esc(srcLine())}</p></div>`;
  if (!d.open) d.showModal();
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-rt-list]')) { allRoutesDialog(); return; }
  const b = e.target.closest('[data-route]'); if (b) { e.preventDefault(); routeDialog(b.dataset.route); return; }
  const m = e.target.closest('[data-rt-map]'); if (m) { const [kind, r] = [m.dataset.rtMap.split(':')[0], m.dataset.rtMap.slice(m.dataset.rtMap.indexOf(':') + 1)];
    document.getElementById('rt-dlg')?.close(); showLayer(kind === 'tram' ? 'pt-trams' : 'pt-buses'); routeFilter = [kind, r]; mapApi?.route(kind, r); mapApi?.list(); showRouteBar(); }
  if (e.target.closest('[data-rt-all]')) { const [kind] = routeFilter || []; routeFilter = null; if (kind) mapApi?.route(kind, ''); mapApi?.list(); showRouteBar(); }
});
// While the map shows one route's stops, a bar over the map says which and offers to show every stop again.
let routeFilter = null;
function showRouteBar() {
  const host = document.getElementById('map-sec'); if (!host) return;
  let bar = host.querySelector('.rt-bar');
  if (!routeFilter) { bar?.remove(); return; }
  if (!bar) { host.querySelector('.ly-head')?.insertAdjacentHTML('afterend', '<div class="rt-bar" role="status"></div>'); bar = host.querySelector('.rt-bar'); }
  if (!bar) return;
  const [kind, r] = routeFilter;
  bar.innerHTML = `<span class="rt-chip rt-${kind}"${chipStyle(rec.transport?.routes?.[`${kind}:${r}`]?.[0]?.c)}>${esc(rNum(r))}</span> ${esc(T('rtShowing', { r: T(kind === 'tram' ? 'rtTramN' : 'rtBusN', { r: rNum(r) }) }))} <button type="button" class="link-btn" data-rt-all>${esc(T('rtShowAll'))}</button>`;
}

// Big suburbs: distances, counts within 1 km and the point checks are measured from the suburb's centre,
// which can be several kilometres from a given street. Say so where those figures are.
function bigNote() {
  const a = areaKm2(rec.outline);
  return a > BIG_KM2 ? `<p class="big-note">${esc(T('bigNote', { a: num(a, 0) }))}</p>` : '';
}
function know() {
  const cv = rec.civic, nb = rec.nearby, tips = rec.tips || [];
  const link = (u, txt) => (u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(txt)} ↗</a>` : esc(txt));
  const mp = (lab, x) => (x?.member ? `<div class="kv"><span>${esc(lab)}</span><b>${link(x.url, x.member)}<small>${esc([x.party, x.name].filter(Boolean).join(' · '))}</small></b></div>` : '');
  const kv = (lab, v, sub = '') => (v ? `<div class="kv"><span>${esc(lab)}</span><b>${esc(v)}${sub ? `<small>${esc(sub)}</small>` : ''}</b></div>` : '');
  const civ = cv?.council ? `<div class="card know-c"><h3>${esc(T('civTitle'))}</h3>`
    + kv(T('civCouncil'), cv.council) + kv(T('civWard'), cv.ward, cv.boundaries?.ward ? T('civBound', { y: cv.boundaries.ward }) : '')
    + kv(T('civDistrict'), cv.stateDistrict, cv.boundaries?.state ? T('civBound', { y: cv.boundaries.state }) : '') + kv(T('civRegion'), cv.stateRegion)
    + `<div class="know-links"><a href="https://www.parliament.vic.gov.au/members/find-your-mp" target="_blank" rel="noopener">${esc(T('civFindMp'))} ↗</a></div>`
    + `<p class="src">Vicmap Admin (CC BY 4.0)</p></div>` : '';
  const tp = rec.transport;
  const tcol = (lab, big, sub) => `<div class="tp-c"><span>${esc(lab)}</span>${big}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
  const trn = tp && (tp.train?.length || tp.tram?.stops || tp.bus?.stops) ? `<div class="card kn-tp"><h3 class="has-act">${esc(T('tpTitle'))}${onMap('trains', 'pt-trains,pt-trams,pt-buses')}</h3>${plainTransit(tp)}<div id="kn-dz"></div>`
    + `${routesRow(tp)}<p class="src"><a href="https://www.ptv.vic.gov.au/journey" target="_blank" rel="noopener">${esc(T('tpPlan'))} ↗</a> · ${esc(T('tpNote'))}</p></div>` : '';
  const groups = [['shops', 'nearMalls'], ['libraries', 'nearLib'], ['pools', 'nearPools'], ['parks', 'nearParks'], ['playgrounds', 'nearPlay'], ['police', 'nearPolice'], ['fire', 'nearFire'], ['ambulance', 'nearAmb'], ['hospitals', 'nearHosp'], ['stations', 'nearStations']];
  const nbSrc = typeof nb?.source === 'string' ? { name: 'Vicmap Features of Interest', licence: 'CC BY 4.0' } : nb?.source;
  const near = nb && groups.some(([k]) => nb[k]?.length) ? `<div class="card kn-near"><h3 class="has-act">${esc(T('nearTitle'))}${onMap('places')}</h3><div class="nr-rows">`
    + groups.filter(([k]) => nb[k]?.length).map(([k, l]) => `<div class="nr-r"><span>${esc(T(l))}</span><ul>${nb[k].slice(0, 3).map((x) => `<li>${esc(x.name)}${x.km != null ? `<em>${num(x.km, 1)} km</em>` : ''}</li>`).join('')}</ul></div>`).join('')
    + `</div><p class="src">${esc(T('nearNote'))} ${esc(nbSrc?.name || '')}${nbSrc?.licence ? ` (${esc(nbSrc.licence)})` : ''}</p></div>` : '';
  const tip = tips.length ? `<div class="card know-c know-tips"><h3>${esc(T('tipsTitle'))}</h3><ul>${tips.map((x) => `<li><span class="tip-k ${x.kind === 'fact' ? 'fact' : 'local'}">${esc(T(x.kind === 'fact' ? 'tipFact' : 'tipLocal'))}</span>${esc(lang === 'zh-Hans' ? x.text_zh || x.text_en : x.text_en)}${x.source?.url ? ` ${link(x.source.url, x.source.name || '')}` : ''}</li>`).join('')}</ul></div>` : '';
  const km = cbdKm(rec.centre);
  const where = km != null ? `<div class="card know-c"><h3>${esc(T('whereTitle'))}</h3><div class="kv"><span>${esc(T('whereCbd'))}</span><b>${num(km, km < 10 ? 1 : 0)} km<small>${esc(T('whereLine'))}</small></b></div>`
    + (rec.postcode ? `<div class="kv"><span>${esc(T('wherePost'))}</span><b>${esc(String(rec.postcode))}</b></div>` : '')
    + (!cv?.council?.name && rec.council ? `<div class="kv"><span>${esc(T('civCouncil'))}</span><b>${esc(rec.council)}</b></div>` : '') + '</div>' : '';
  const fact = (lab, v, sub = '') => (v ? `<div class="kn-f"><span>${esc(lab)}</span><b>${esc(v)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>` : '');
  const facts = [
    km != null ? fact(T('whereCbd'), `${num(km, km < 10 ? 1 : 0)} km`, T('whereLine')) : '',
    rec.postcode ? fact(T('wherePost'), String(rec.postcode)) : '',
    // The council links to its own page, where its suburbs sit side by side.
    cv?.council ? `<div class="kn-f"><span>${esc(T('civCouncil'))}</span><b><a href="${base}/vic/council/${councilKey(cv.council).replace(/\s+/g, '-')}/">${esc(cv.council)}</a></b></div>` : fact(T('civCouncil'), rec.council || ''),
    fact(T('civWard'), cv?.ward || '', cv?.boundaries?.ward ? T('civBound', { y: cv.boundaries.ward }) : ''),
    fact(T('civDistrict'), cv?.stateDistrict || '', cv?.boundaries?.state ? T('civBound', { y: cv.boundaries.state }) : ''),
    fact(T('civRegion'), cv?.stateRegion || ''),
  ].join('');
  const strip = facts ? `<div class="card kn-strip"><div class="kn-facts">${facts}</div>${cv?.council ? `<p class="src"><a href="https://www.parliament.vic.gov.au/members/find-your-mp" target="_blank" rel="noopener">${esc(T('civFindMp'))} ↗</a> · Vicmap Admin (CC BY 4.0)</p>` : ''}</div>` : '';
  const air = rec.air, gr = rec.green, nz = rec.noise;
  const env = air || gr?.openSpaceShare != null || nz ? `<div class="card kn-env"><h3>${esc(T('envTitle'))}</h3><div class="tp-cols">`
    + (gr?.openSpaceShare != null ? tcol(T('envOpenT'), `<b class="tp-n">${pct(gr.openSpaceShare)}</b>`, T('envOpenSub')) : '')
    + (nz ? tcol(T('envNoise', { m: nz.metres || 200 }), `<b class="tp-n">${pct(Math.max(nz.freewayShare || 0, nz.mainRoadShare || 0))}</b>`,
      [T('envNoiseRoad'), nz.railShare ? T('envNoiseRail', { p: pct(nz.railShare) }) : '', nz.nearestFreeway?.name ? T('envFwy', { name: nz.nearestFreeway.name, km: num(nz.nearestFreeway.km, 1) }) : ''].filter(Boolean).join(SP)) : '')
    + (air ? tcol(T('envAir'), air.pm25 ? `<b class="tp-n">${num(air.pm25.mean, 1)}<small class="tp-u"> µg/m³</small></b>` : `<b class="tp-air">${esc(air.name)}</b>`,
      [air.pm25 ? T('envPm', { y: air.year, n: air.pm25.daysOver, lim: air.limit || 25 }) : '', T('envAirSite', { name: air.name, km: num(air.km, 1) })].filter(Boolean).join(SP)).replace(/<\/div>$/, air.url ? `<a class="tp-al" href="${esc(air.url)}" target="_blank" rel="noopener">${esc(T('envAirLive'))} ↗</a></div>` : '</div>') : '')
    + `</div><p class="src">${esc([gr?.openSpaceShare != null ? T('envSrcGreen') : '', nz ? 'Vicmap Transport (CC BY 4.0)' : '', air ? T('envSrcAir') : ''].filter(Boolean).join(' · '))}</p></div>` : '';
  const rest = [tip].filter(Boolean).join('');
  return {
    trn: trn || rec.commute ? sec('services', 'go', T('tpEyebrow'), T('tpSecTitle', { name: rec.name }), '', commuteCard() + trn) : '',
    food: sec('services', 'eat', T('fdEyebrow'), T('fdSecTitle'), '', '<div id="spots-near"></div>', 'data-empty')
      + sec('services', 'fuel', MAIN[lang].fu.nav, MAIN[lang].fu.nearH, '', '<div id="fuel-near" class="card"><p class="src">…</p></div>', 'data-empty'),
    know: strip || near || env || rest ? sec('services', 'know', T('knowEyebrow'), T(cv?.council ? 'knowTitle' : 'knowTitle2', { name: rec.name }), '', `${strip}${near}${env}${rest ? `<div class="grid3 know">${rest}</div>` : ''}`) : '',
  };
}

function gallery() {
  const g = rec.photos?.gallery || [];
  if (!g.length) return '';
  return sec('suburb', 'gal', T('galEyebrow', { name: rec.name }), T('galTitle'), T('galNote'),
    `<div class="gallery" data-gal tabindex="0" aria-roledescription="carousel">${g.map((ph) => `<figure><img loading="lazy" src="${esc(ph.thumb)}" alt="${esc(ph.title || rec.name)}"><figcaption>${esc(ph.title || '')}. ${photoCredit(ph, lang)}</figcaption></figure>`).join('')}</div>`
    + (g.length > 1 ? `<div class="gal-dots">${g.map((_, i) => `<button type="button" data-gi="${i}" aria-label="${i + 1} / ${g.length}"></button>`).join('')}</div>` : ''));
}
// The landmark photos play as a slow slideshow: one large photo at a time, every 5 s, paused on hover or focus,
// swipeable, never moving for readers who ask for reduced motion.
function slideshow() {
  const g = document.querySelector('[data-gal]'); if (!g || g.children.length < 2) return;
  const dots = [...document.querySelectorAll('[data-gi]')];
  const at = () => Math.round(g.scrollLeft / g.clientWidth);
  const go = (i) => g.scrollTo({ left: i * g.clientWidth, behavior: 'smooth' });
  const mark = () => dots.forEach((d, i) => d.setAttribute('aria-current', i === at()));
  g.addEventListener('scroll', () => requestAnimationFrame(mark), { passive: true }); mark();
  dots.forEach((d) => d.addEventListener('click', () => go(+d.dataset.gi)));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let hold = false;
  for (const [ev, v] of [['mouseenter', true], ['mouseleave', false], ['focusin', true], ['focusout', false], ['touchstart', true]]) g.addEventListener(ev, () => { hold = v; }, { passive: true });
  setInterval(() => { if (!hold && !document.hidden && g.getBoundingClientRect().top < innerHeight) go((at() + 1) % g.children.length); }, 5000);
}

// Addresses from the page's own cards, drawn as map layers: each point is [lat, lng] in the record.
function pointSets() {
  // Each point carries a short popup body built from the same facts the cards show.
  const pt = (x, lines) => (x?.at ? { name: x.name, at: x.at, path: x.path || '', h: lines.filter(Boolean).map((l) => `<span>${esc(l)}</span>`).join('') } : null);
  const kmL = (x) => (x.km != null ? T('popKm', { km: num(x.km, 1) }) : '');
  const h = rec.health || {}, sc = rec.schools?.near || [], nb = rec.nearby || {}, tp = rec.transport || {};
  const zoneOf = (x) => (rec.schools?.primary?.name === x.name ? T('popZoneP') : rec.schools?.secondary?.name === x.name ? T('popZoneS') : '');
  const ed = (x, kids) => pt(x, [kids ? T('edKids') : T('popEd'), kmL(x), x.medianStayMin ? `${T('lvStay')}: ${hm(x.medianStayMin, lang)}` : '', x.within4h != null ? `${T('lvWithin4')}: ${Math.round(x.within4h * 100)}%` : '']);
  const sets = {
    schools: sc.map((x) => pt(x, [[T({ gov: 'schGov', cath: 'schCath', ind: 'schInd' }[x.sector] || 'schOther'), T(`schT_${x.type}`) || ''].filter(Boolean).join(' · '), zoneOf(x), kmL(x)])),
    hosp: [h.nearestEd && ed(h.nearestEd), ...(h.otherEds || []).map((x) => ed(x)), h.childrensEd && ed(h.childrensEd, true)],
    trains: (tp.train || []).map((x) => pt(x, [T('layerTrainSub'), x.lines?.length ? x.lines.map((l) => T('tpLine', { l })).join(' · ') : '', kmL(x), tp.commute?.from === x.name ? T('tpCommuteMin', { n: tp.commute.minutes }) : ''])),
    places: ['shops', 'libraries', 'pools', 'parks', 'playgrounds', 'police', 'fire', 'ambulance'].flatMap((k) => (nb[k] || []).map((x) => pt(x, [T({ shops: 'nearMalls', libraries: 'nearLib', pools: 'nearPools', parks: 'nearParks', playgrounds: 'nearPlay', police: 'nearPolice', fire: 'nearFire', ambulance: 'nearAmb' }[k]), kmL(x)]))),
    food: [...(rec.food?.eat || []), ...(rec.food?.fun || [])].map((x) => pt(x, [[T(`osm_${x.kind}`), x.cuisine ? x.cuisine.split(';')[0].replace(/_/g, ' ') : ''].filter(Boolean).join(' · '), kmL(x)])),
  };
  // Every tram and bus stop within 1 km; each popup lists its routes as buttons that open the route's details.
  const stopPt = (kind, x) => ({ name: x[0], at: [x[1], x[2]], path: '', rs: `~${[...new Set(x[4] || [])].join('~')}~`,
    h: `<span>${esc(T(kind === 'tram' ? 'popTramStop' : 'popBusStop'))} · ${esc(T('popKm', { km: num(x[3], 1) }))}${x[5] ? ` · ${esc(T('popLevel'))}` : ''}</span>${routeRows(kind, x[4])}` });
  const stopsOf = (kind) => (tp[kind]?.all || (tp[kind]?.nearest ? [[tp[kind].nearest.name, ...tp[kind].nearest.at, tp[kind].nearest.km, tp[kind].nearest.routes]] : [])).map((x) => stopPt(kind, x));
  sets.trams = stopsOf('tram'); sets.buses = stopsOf('bus');
  for (const k of Object.keys(sets)) sets[k] = sets[k].filter(Boolean);
  return sets;
}
// "Show on map" beside a list whose places are also a point layer on the page map: scrolls to the map and turns
// that layer on (the layer's own change handler frames its points). Before the map has loaded, the request waits.
let ptsCache = null, mapReady = false, pendingLayer = '';
const onMap = (k, ids = `pt-${k}`) => ((ptsCache ||= pointSets())[k]?.length ? `<button type="button" class="link-btn on-map" data-on-map="${ids}">${esc(T('onMap'))} →</button>` : '');
function showLayer(ids) {
  const all = ids.split(',').filter((x) => document.querySelector(`[data-layer="${x}"]`)), id = all[0];
  if (!id) return;
  all.slice(1).forEach((x) => setLayer(x, true));
  if (tabNow !== tabOf('map-sec')) setTab(tabOf('map-sec'), { scroll: false });
  document.getElementById('map-sec')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  setLayer(id, true);
  if (!mapReady) { pendingLayer = id; return; }
  mapApi?.fitPoints(id);
}
// Layer state lives on the toggle buttons (aria-pressed); the map follows. Turning a layer on or off never moves
// the camera: only "Whole suburb" and the "show on map" links do.
let mapApi = null;
function setLayer(id, on) {
  const b = document.querySelector(`[data-layer="${id}"]`); if (!b || b.disabled) return;
  b.setAttribute('aria-pressed', String(on));
  mapApi?.vis(id, on);
  mapApi?.list();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-layer]'); if (b) { setLayer(b.dataset.layer, b.getAttribute('aria-pressed') !== 'true'); return; }
  if (e.target.closest('[data-fit]')) mapApi?.fitOutline();
  const t = e.target.closest('[data-ly-tog]');
  if (t) {
    const min = t.closest('.layers').classList.toggle('ly-min');
    t.setAttribute('aria-expanded', String(!min));
    try { localStorage.setItem('ly-min', min ? '1' : '0'); } catch {}
  }
});
// The layer panel starts open; once someone folds it, it stays folded on their device.
function lyMin() { try { return localStorage.getItem('ly-min') === '1'; } catch { return false; } }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-on-map]'); if (b) showLayer(b.dataset.onMap); });
// One hue per kind, none shared with the crash (red), bushfire (orange) or flood (blue) layers.
const PT_COLOR = { food: '#a16207', schools: '#7c5cbf', hosp: '#db2777', trains: '#334155', trams: '#5f9e1c', buses: '#0891b2', places: '#1f6f68' };
const FLOOD_COLOR = '#3b82f6';
function mapSection() {
  const a = rec.answers || {};
  // A toggle per layer with what it holds here: a count for places, the centre-point answer for the area layers.
  // Layers with nothing nearby stay listed but disabled, so a click never seems to do nothing.
  const box = (layer, color, label, on, note, off = false) => `<button type="button" class="ly-c" data-layer="${layer}" aria-pressed="${on && !off}"${off ? ' disabled' : ''}><i style="background:${color}"></i><span>${esc(label)}</span><em>${esc(note)}</em></button>`;
  // Stop layers hold every stop within 1 km; the other layers hold the nearest few places the record keeps, so
  // their number is labelled as such rather than read as a count of all of them.
  const PS = pointSets(), inOut = (x) => (x?.status === 'in' ? T('lyIn') : x?.status === 'out' ? T('lyOut') : T('lyNoData'));
  return `<section id="map-sec" data-scene="map" aria-labelledby="map-h"><div class="wrap">`
    + `<div class="sec-head"><div><p class="eyebrow">${esc(T('mapEyebrow'))}</p><h2 id="map-h">${esc(T('mapTitle'))}</h2></div></div><br>`
    + `<div class="layers${lyMin() ? ' ly-min' : ''}" role="group" aria-label="${esc(T('layers'))}"><div class="ly-head"><button type="button" class="ly-tog" data-ly-tog aria-expanded="${!lyMin()}"><b>${esc(T('layers'))}</b></button><button type="button" class="ly-fit" data-fit>${esc(T('lyFit'))}</button></div><div class="ly-row">`
    + box('crash', BAND[5], T('layerCrash'), true, a.crashes?.points?.length ? num(a.crashes.points.length) : T('lyNone'), !a.crashes?.points?.length)
    + box('bpa', BAND[4], T('layerFire'), true, inOut(a.bushfire)) + box('flood', FLOOD_COLOR, T('layerFlood'), true, inOut(a.flood))
    + Object.entries(PS).map(([k, v]) => box(`pt-${k}`, PT_COLOR[k], T(`layerPt_${k}`), false, v.length ? T(k === 'trams' || k === 'buses' ? (rec.outline ? 'lyStops' : 'lyStops1k') : 'lyNear', { n: num(v.length) }) : T('lyNone'), !v.length)).join('')
    + '</div><p class="spot-hint">' + esc(T('spHint')) + '</p><ol class="ly-list" aria-label="' + esc(T('lyListLabel')) + '"></ol></div>'
    + '</div></section>';
}

function footer(sources) {
  const c = rec.answers?.crime;
  return `<div class="wrap"><details><summary>${esc(T('sources'))}</summary><ul>`
    + ['srcCrime', 'srcCrash', 'srcPlan', 'srcRest'].map((k) => `<li>${esc(T(k))}</li>`).join('')
    + (c?.periodEnd ? `<li>${esc(period(c.periodEnd, lang))} · ${esc(sources?.['csa-vic']?.name || '')}</li>` : '')
    + `</ul></details><p>${esc(T('places'))}</p></div>`;
}

// Suburbs that hold a major shopping and business centre (lib/hubs.js): say so on the crime tile, why the
// per-resident rate runs high there, and where it sits among those centres. The all-VIC figures stay as they are.
async function hubNote(c) {
  const tile = $('#checks .tile.crime'); if (!tile) return;
  const M = (k) => MAIN[lang]?.[k] || MAIN.en[k] || '';
  const regional = ['vic/geelong', 'vic/ballarat-central', 'vic/bendigo'].includes(rec.id), src = regional ? HUB_SOURCE_REGIONAL : HUB_SOURCE;
  tile.querySelector('.note')?.insertAdjacentHTML('afterend', `<p class="hub-n" title="${esc(M('hubWhy'))}"><span class="hub-tag">${esc(M('hubTag'))}</span> <span data-hub-rank></span> `
    + `<a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(regional ? M('hubSrc2') : M('hubSrc'))}</a></p>`);
  const ids = Object.keys(HUBS);
  const recs = await Promise.all(ids.map((id) => (id === rec.id ? rec : getJson(`/suburbs/${id}.json`).catch(() => null))));
  const rated = recs.map((x) => x?.answers?.crime?.rate).filter((v) => v != null).sort((a, b) => b - a);
  const at = rated.indexOf(c.rate); if (at < 0) return;
  const el = tile.querySelector('[data-hub-rank]'); if (el) el.textContent = T('hubRank', { r: at + 1, n: rated.length });
}

// Page backdrop: the same full-screen low-poly mosaic as the other detail pages (lib/mosaic.js), in this suburb's
// crime-band colour; its facets drift and the colour runs toward warm as you scroll.
function backdrop() {
  const tone = BAND[rec.answers?.crime?.band] || '#1f6f68';
  document.body.style.setProperty('--sec-c', tone);
  document.body.dataset.bgSeed = location.pathname;
  startMosaic(tone, .5);
  const cv = document.querySelector('.bg-mosaic'); if (cv) document.querySelector('.wash')?.after(cv);
  startPreview(redrawMosaic);
}

// "Compare with other suburbs": opens /compare/ with this suburb already in it.
function heroActs() {
  const box = $('.hero .acts') || (() => { const d = document.createElement('div'); d.className = 'acts'; $('.hero .cue')?.after(d); return d; })();
  box.innerHTML = `<a class="act" href="${base}/compare/?s=${rec.id.split('/')[1]}">⇄ ${esc(T('cmpBtn'))}</a>`;
}

async function main() {
  const [rates, sources, hsAll] = await Promise.all([getJson('/suburbs/vic/_rates.json'), getJson('/suburbs/sources.json'), getJson('/suburbs/vic/_health-seasons.json').catch(() => null)]);
  if (!rec.healthSeasons && Array.isArray(hsAll)) rec.healthSeasons = hsAll;
  const v = crimeView(rec), c = v.c;

  // The static hero and checks may come from an older build; refresh them from the record.
  // No photo: our own low-poly cover from the suburb's outline. The page's ground colour follows its crime level.
  const nh = $('.hero.no-photo'); if (nh && !nh.querySelector('.cover')) nh.insertAdjacentHTML('afterbegin', cover(rec));
  document.body.dataset.band = String(rec.answers?.crime?.band || 0);
  backdrop();
  heroActs();
  const lede = $('.hero .lede'); if (lede) lede.textContent = summary(rec, lang, sources || {});
  // The page at a glance, the way UK property sites open an area: a few short verdicts before any detail.
  if (lede && !$('.hero .glance')) {
    const tp = rec.transport, ease = tp && (tp.train?.length || tp.tram?.stops || tp.bus?.stops) ? plain(tp, routeList(tp)).ease : null;
    const items = pills(rec, lang).concat(ease ? [{ color: { great: '#2e9d6a', ok: '#7cb342', poor: '#e2b32f', none: '#9aa3ad' }[ease], html: esc(T(`tpEase_${ease}`)) }] : []);
    lede.insertAdjacentHTML('afterend', `<ul class="glance">${items.map((x) => `<li><i style="background:${x.color}"></i><span>${x.html}</span></li>`).join('')}</ul>`);
  }

  const bento = $('#checks .bento'); if (bento) { bento.innerHTML = checksHtml(rec, lang, sources || {}); if (!$('#checks .big-note')) bento.insertAdjacentHTML('beforebegin', bigNote()); }
  // Every hazard and planning check in one printable list, the ones that apply first.
  if (bento && !$('#checks .rk')) {
    const R = t(lang, 'rk'), when = (rec.updated ? new Date(rec.updated) : new Date()).toLocaleDateString(lang === 'zh-Hans' ? 'zh-CN' : 'en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
    const srcName = (k) => sources?.[k]?.name || (k === 'vic-bpa' ? 'Bushfire Prone Areas (Vicmap)' : 'Vicmap Planning');
    bento.insertAdjacentHTML('afterend', `<div class="card rk"><div class="rk-h"><h3>${esc(R.title)}</h3><button type="button" class="rk-print" data-rk-print>${esc(R.print)}</button></div>`
      + `<ul>${riskRows(rec.answers).map((r) => `<li class="rk-${r.status}"><b>${esc(R.k[r.key])}</b><span class="rk-s">${esc(R[r.status])}</span><small>${esc(srcName(r.source))}</small></li>`).join('')}</ul>`
      + `<p class="src">${esc(fill2(R.note, { d: when }))} ${esc([...new Set(riskRows(rec.answers).map((r) => srcName(r.source)))].join(' · '))}</p>`
      // Who can act when the official map and life on the ground disagree. We show the map as published; we don't edit it.
      + `<details class="rk-w"><summary>${esc(T('rkW').h)}</summary><ul>`
      + `<li><a href="https://www.airservicesaustralia.com/community/environment/aircraft-noise/about-making-a-complaint/" target="_blank" rel="noopener">${esc(T('rkW').noise)} ↗</a></li>`
      + `<li><a href="https://www.vic.gov.au/know-your-council" target="_blank" rel="noopener">${esc(T('rkW').plan)} ↗</a></li>`
      + `<li><a href="${base}/corrections/">${esc(T('rkW').us)} →</a></li></ul></details></div>`);
  }

  if (c && rates?.length) { const s = $('[data-slot="strip"]'); if (s) s.innerHTML = strip(rates, c); }
  if (c && isHub(rec.id)) hubNote(c);
  // Places with no recent incidents, or too few people to rank, still show their yearly counts (that is where "last recorded in 2023" comes from).
  const ct = c || ((rec.answers?.crime?.noIncidents || rec.answers?.crime?.small) && rec.answers.crime.trend?.some((x) => x > 0) ? rec.answers.crime : null);
  if (ct?.trend?.length) { const m = $('[data-slot="minibars"]'); if (m) m.outerHTML = `<div class="minibars" aria-hidden="true">${minibars(ct)}</div>`; }

  const L = living(), K = know();
  $('#checks').insertAdjacentHTML('afterend', liveShell() + mapSection() + history(c) + L.rent + L.svc + K.trn + K.food + weather() + residents() + L.ppl + K.know + neighbours(c) + gallery());
  $('#foot').innerHTML = footer(sources);
  // Sections below the fold rise in as they arrive, so the page flows instead of snapping.
  const rise = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.remove('pending'); rise.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('main section:not(#checks)').forEach((s) => { if (s.getBoundingClientRect().top > innerHeight) { s.classList.add('pending'); rise.observe(s); } });
  maps();
  document.querySelector('[data-more-s]')?.addEventListener('click', (e) => { e.target.previousElementSibling.querySelectorAll('.more-x').forEach((li) => li.classList.remove('more-x')); e.target.remove(); });
  fuelLazy(); pplTags(); resFill(); airFill(); beachFill(); healthFill().then(councilFill); await Promise.all([spotsNear(), wildFill()]); toc(); jumpToHash();
  fillNeighbours();
  slideshow(); liveFill(); dzFill(); onTimeFill();
  if (cmDest() === 'at') cmLoadSpot().then(() => setCm('at'));
}

// Sections like #wl are added after load, so the browser's own jump to the hash found nothing: do it now.
function jumpToHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (TABS.some(([k]) => k === id)) { toTabTop(false); return; }
  const el = location.hash.length > 1 && document.getElementById(id);
  if (!el) return;
  if (el.closest('main > section') && tabOf(el.closest('main > section').id) !== tabNow) setTab(tabOf(el.closest('main > section').id), { scroll: false, hash: false });
  el.classList.remove('pending');
  // Photos and maps above keep loading and push it down, so hold the spot for a moment unless the reader moves.
  let moved = false; const stop = () => { moved = true; };
  ['wheel', 'touchstart', 'keydown'].forEach((t) => addEventListener(t, stop, { once: true, passive: true }));
  const go = () => { if (!moved) el.scrollIntoView({ block: 'start' }); };
  go(); [250, 800, 1600, 3000].forEach((ms) => setTimeout(go, ms));
}

// Maps: a small one in the crash tile, and the fixed background that follows the section being read.
function maps() {
  const ml = window.maplibregl, centre = rec.checks?.centre;
  if (!ml || !centre) return;
  const [la, ln] = centre, style = 'https://tiles.openfreemap.org/styles/positron';
  const pts = rec.answers?.crashes?.points || [];
  const radius = (rec.answers?.crashes?.radiusM || 500) / 1000;
  const ring = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * 2 * Math.PI; ring.push([ln + (radius / (111.32 * Math.cos((la * Math.PI) / 180))) * Math.cos(a), la + (radius / 110.57) * Math.sin(a)]); }
  const crashFC = { type: 'FeatureCollection', features: pts.map((p) => ({ type: 'Feature', properties: { sev: p[2], year: p[3] }, geometry: { type: 'Point', coordinates: [p[1], p[0]] } })) };
  const WMS = (l) => `https://opendata.maps.vic.gov.au/geoserver/wms?service=WMS&version=1.1.1&request=GetMap&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png&transparent=true&layers=open-data-platform:${l}`;
  const addBase = (m, big) => {
    if (rec.outline) { m.addSource('outline', { type: 'geojson', data: { type: 'Feature', geometry: rec.outline } }); m.addLayer({ id: 'outline', type: 'line', source: 'outline', paint: { 'line-color': '#0f1720', 'line-width': big ? 2.5 : 1.5 } }); }
    m.addSource('ring', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] } } });
    m.addLayer({ id: 'ring', type: 'line', source: 'ring', paint: { 'line-color': '#1f6f68', 'line-width': 1.5, 'line-dasharray': [2, 2] } });
    m.addSource('crash', { type: 'geojson', data: crashFC });
    m.addLayer({ id: 'crash', type: 'circle', source: 'crash', paint: { 'circle-radius': big ? 7 : 4, 'circle-color': ['match', ['get', 'sev'], 'fatal', '#0f1720', BAND[5]], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
  };

  // Arriving from the map: start where the map was and ease in, so the two pages read as one map.
  let cam = null;
  try { cam = JSON.parse(sessionStorage.getItem('cam') || 'null'); sessionStorage.removeItem('cam'); } catch {}
  if (!cam || Date.now() - cam.at > 30000) cam = null;
  const big = new ml.Map({ container: 'bg', style, center: cam ? cam.c : [ln, la], zoom: cam ? cam.z : 14.4, attributionControl: { compact: true }, scrollZoom: false, dragPan: false, doubleClickZoom: false, touchZoomRotate: false, locale: { 'CooperativeGesturesHandler.MobileHelpText': T('mapTwoFinger'), 'CooperativeGesturesHandler.WindowsHelpText': T('mapTwoFinger'), 'CooperativeGesturesHandler.MacHelpText': T('mapTwoFinger') } });
  // Phones: one finger keeps scrolling the page past the map; two fingers move it, so the page never gets stuck.
  const touch = matchMedia('(pointer: coarse)').matches;
  window.__map = big; // /lib/theme.js darkens the base map in dark mode
  // MapLibre opens the compact attribution once on load; keep it folded to its (i) button so it never covers the page.
  big.on('load', () => document.querySelector('#bg .maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  big.addControl(new ml.NavigationControl({ showCompass: false }), 'bottom-right');
  // The background map is hidden from assistive tech (aria-hidden on #bg), so nothing in it may take keyboard
  // focus: the same places are reachable through the page's own lists and buttons.
  big.getCanvas().tabIndex = -1;
  for (const b of document.querySelectorAll('#bg button')) b.tabIndex = -1;
  const ed = rec.health?.nearestEd?.at;
  const SCENES = {
    checks: { c: [ln, la], z: 15.2, layers: ['crash'], label: T('sceneChecks') },
    map: { c: [ln, la], z: 14.2, layers: ['crash'], label: T('sceneMap'), live: true },
    suburb: { c: [ln, la], z: 13.8, layers: [], label: T('sceneSuburb', { name: rec.name }) },
    streets: { c: [ln, la], z: 16.2, layers: [], label: T('sceneStreets'), pitch: 45 },
    services: ed ? { c: [(ln + ed[1]) / 2, (la + ed[0]) / 2], z: 14.6, layers: ['ed'], label: T('sceneEd') } : { c: [ln, la], z: 14, layers: [], label: T('sceneSuburb', { name: rec.name }) },
    around: { c: [ln, la], z: 12.6, layers: [], label: T('sceneAround') },
  };
  const outlinePts = rec.outline ? (rec.outline.type === 'MultiPolygon' ? rec.outline.coordinates.flat(2) : rec.outline.type === 'Polygon' ? rec.outline.coordinates.flat(1) : []) : [];
  const outlineBounds = outlinePts.length ? outlinePts.reduce((b, c) => b.extend(c), new ml.LngLatBounds(outlinePts[0], outlinePts[0])) : null;
  const scene = $('#scene');
  let current = '', timer;
  const go = (name) => {
    const s = SCENES[name];
    if (!s || name === current) return; current = name;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The map section frames the whole suburb outline (big suburbs don't fit a fixed zoom), clear of the layer panel
    // (on phones the panel covers about the top half of the screen).
    const fit = name === 'map' && outlineBounds ? big.cameraForBounds(outlineBounds, { padding: innerWidth > 900 ? { top: 110, bottom: 50, left: 340, right: 50 } : { top: Math.round(innerHeight * 0.22), bottom: 40, left: 24, right: 24 }, maxZoom: 15 }) : null;
    big[reduce ? 'jumpTo' : 'easeTo']({ center: fit?.center || s.c, zoom: fit?.zoom ?? s.z, pitch: s.pitch || 0, duration: 2200, easing: (x) => 1 - Math.pow(1 - x, 3), essential: false });
    // In the map section the crash layer follows its toggle; elsewhere the scene decides.
    const pressed = (l) => document.querySelector(`#map-sec [data-layer="${l}"]`)?.getAttribute('aria-pressed') === 'true';
    ['crash', 'ed'].forEach((l) => big.getLayer(l) && big.setLayoutProperty(l, 'visibility', s.layers.includes(l) && (name !== 'map' || pressed(l)) ? 'visible' : 'none'));
    // Only the map section hands the pointer to the map; elsewhere the page scrolls over it.
    scene.textContent = s.label; scene.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => scene.classList.remove('on'), 2200);
  };
  // Scroll-linked hand-over to the map: --m eases from 0 to 1 over the 60% of a screen before the map section fills it, and back on the way out.
  const ms = $('#map-sec');
  let live = false, ticking = false;
  const ease = (x) => x * x * (3 - 2 * x);
  const track = () => {
    ticking = false;
    if (!ms) return;
    const r = ms.getBoundingClientRect(), span = innerHeight * 0.6;
    const m = ease(Math.max(0, Math.min(1, (innerHeight - r.top) / span - 0.4, r.bottom / span - 0.4)));
    // Without a photo, the hero is the map itself: the wash stays off until the hero scrolls away.
    const h = document.querySelector('.hero.no-photo') ? Math.max(0, 1 - scrollY / (innerHeight * 0.7)) : 0;
    document.body.style.setProperty('--m', m.toFixed(3));
    document.body.style.setProperty('--wash', Math.max(m, ease(h)).toFixed(3));
    const on = m > 0.85;
    if (on !== live) {
      live = on;
      document.body.classList.toggle('mapmode', on);
      // Only while the map fills the screen does it take the pointer; elsewhere the page scrolls over it.
      $('#bg').style.pointerEvents = on ? 'auto' : 'none';
      big.dragPan[on ? 'enable' : 'disable'](); big.touchZoomRotate[on ? 'enable' : 'disable']();
      if (touch) big.cooperativeGestures[on ? 'enable' : 'disable']();
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(track); } }, { passive: true });
  addEventListener('resize', track);
  track();
  const ptData = (v) => ({ type: 'FeatureCollection', features: v.map((x) => ({ type: 'Feature', properties: { n: x.name, h: x.h, path: x.path, rs: x.rs || '' }, geometry: { type: 'Point', coordinates: [x.at[1], x.at[0]] } })) });
  big.on('load', () => {
    if (cam && !matchMedia('(prefers-reduced-motion: reduce)').matches) big.easeTo({ center: [ln, la], zoom: 14.4, duration: 1400, easing: (x) => 1 - Math.pow(1 - x, 3) });
    else if (cam) big.jumpTo({ center: [ln, la], zoom: 14.4 });
    big.addSource('bpa', { type: 'raster', tiles: [WMS('bushfire_prone_area')], tileSize: 256 });
    big.addLayer({ id: 'bpa', type: 'raster', source: 'bpa', paint: { 'raster-opacity': 0.55 }, layout: { visibility: 'visible' } });
    big.addSource('flood', { type: 'raster', tiles: [`${WMS('plan_overlay')}&CQL_FILTER=scheme_code%20IN%20(%27LSIO%27,%27FO%27,%27SBO%27)`], tileSize: 256 });
    big.addLayer({ id: 'flood', type: 'raster', source: 'flood', paint: { 'raster-opacity': 0.6 }, layout: { visibility: 'visible' } });
    addBase(big, true);
    if (ed) {
      big.addSource('ed', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Point', coordinates: [ed[1], ed[0]] } } });
      big.addLayer({ id: 'ed', type: 'circle', source: 'ed', paint: { 'circle-radius': 9, 'circle-color': '#1f6f68', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3 }, layout: { visibility: 'none' } });
    }
    for (const [k, v] of Object.entries(pointSets())) {
      if (!v.length) continue;
      // Tram and bus stops crowd together when zoomed out: they gather into numbered circles that split as you zoom in.
      const stopKind = k === 'trams' || k === 'buses';
      big.addSource(`pt-${k}`, { type: 'geojson', data: ptData(v), ...(stopKind ? { cluster: true, clusterMaxZoom: 14, clusterRadius: 34 } : {}) });
      if (stopKind) {
        big.addLayer({ id: `pt-${k}-cl`, type: 'circle', source: `pt-${k}`, filter: ['has', 'point_count'], layout: { visibility: 'none' }, paint: { 'circle-color': PT_COLOR[k], 'circle-opacity': 0.9, 'circle-radius': ['step', ['get', 'point_count'], 13, 10, 17, 30, 21], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
        big.addLayer({ id: `pt-${k}-cn`, type: 'symbol', source: `pt-${k}`, filter: ['has', 'point_count'], layout: { visibility: 'none', 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 12.5, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
      }
      big.addLayer({ id: `pt-${k}`, type: 'circle', source: `pt-${k}`, ...(stopKind ? { filter: ['!', ['has', 'point_count']] } : {}), layout: { visibility: 'none' }, paint: { 'circle-radius': k === 'trams' || k === 'buses' ? ['interpolate', ['linear'], ['zoom'], 12, 3, 16, 6] : 6, 'circle-color': PT_COLOR[k], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
      big.addLayer({ id: `pt-${k}-lb`, type: 'symbol', source: `pt-${k}`, ...(stopKind ? { minzoom: 15.5, filter: ['!', ['has', 'point_count']] } : {}), layout: { visibility: 'none', 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 11.5, 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.8, 'text-justify': 'auto', 'text-max-width': 9, 'text-padding': 1 }, paint: { 'text-color': '#16302c', 'text-halo-color': '#fff', 'text-halo-width': 1.5 } });
      for (const l of [`pt-${k}`, `pt-${k}-cl`]) if (big.getLayer(l)) { big.on('mouseenter', l, () => { big.getCanvas().style.cursor = 'pointer'; }); big.on('mouseleave', l, () => { big.getCanvas().style.cursor = ''; }); }
    }
    // Spot check: a tap on the map away from any point asks the planning map about that exact spot and lists the
    // nearest stops, school and emergency department to it.
    // One popup at a time: a new one closes the last, and the map moves so it is never under the list panel.
    let spotMk = null, cur = null;
    const show = (lngLat, html, opts = {}) => {
      cur?.remove();
      cur = new ml.Popup({ closeButton: true, maxWidth: '320px', ...opts }).setLngLat(lngLat).setHTML(html).addTo(big);
      const p = big.project(lngLat), P = pad(), W = big.getContainer().clientWidth, H = big.getContainer().clientHeight;
      if (p.x < P.left + 170 || p.x > W - P.right - 170 || p.y < P.top + 220 || p.y > H - P.bottom - 20) big.easeTo({ center: lngLat, padding: { ...P, top: P.top + 200 }, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500 });
      return cur;
    };
    const ptHtml = (k, p) => `<div class="pt-pop"><b>${p.path ? `<a href="${esc(base + p.path)}">${esc(p.n)}</a>` : esc(p.n)}</b>${p.h || ''}${k === 'food' ? `<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.n} ${rec.name} VIC`)}" target="_blank" rel="noopener">${esc(T('seeReviews'))} ↗</a>` : ''}</div>`;
    big.on('click', (e) => {
      // Points sit on top of each other (a tram and a bus stop on one corner): only the top one answers.
      const hit = big.queryRenderedFeatures(e.point, { layers: ['crash', ...Object.keys(PS).flatMap((k) => [`pt-${k}-cl`, `pt-${k}`])].filter((l) => big.getLayer(l)) })[0];
      if (hit?.layer.id.endsWith('-cl')) {
        big.getSource(hit.layer.id.slice(0, -3)).getClusterExpansionZoom(hit.properties.cluster_id).then((z) => big.easeTo({ center: hit.geometry.coordinates, zoom: z + 0.3, duration: 500 }));
        return;
      }
      if (hit) {
        const p = hit.properties, ll = hit.geometry.coordinates;
        if (hit.layer.id === 'crash') show(e.lngLat, T('crashPop', { kind: esc(T(p.sev === 'fatal' ? 'fatal' : 'serious')), year: esc(p.year) }), { closeButton: false });
        else show(ll, ptHtml(hit.layer.id.slice(3), p));
        return;
      }
      const at = [e.lngLat.lat, e.lngLat.lng];
      spotMk?.remove(); spotMk = new ml.Marker({ color: '#16302c' }).setLngLat(e.lngLat).addTo(big);
      const pop = show(e.lngLat, spotHtml(at, null), { className: 'spot-pop' });
      pop.on('close', () => { spotMk?.remove(); spotMk = null; });
      const get = (l) => fetch(spotUrl(l, at)).then((r) => (r.ok ? r.json() : null)).then((j) => j?.features?.map((f) => f.properties) ?? null).catch(() => null);
      Promise.all([get('plan_overlay'), get('plan_zone'), get('bushfire_prone_area')]).then(([ov, zn, bp]) => { if (pop.isOpen()) pop.setHTML(spotHtml(at, spotAnswers(ov, zn, bp), true)); });
    });
    const PS = pointSets(), dist = (at) => { const x = (at[1] - ln) * Math.cos((la * Math.PI) / 180), y = at[0] - la; return Math.sqrt(x * x + y * y) * 111.32; };
    // A highlight ring shared by the list and the pins: hovering a row lights its pin, clicking a pin marks its row.
    big.addSource('pt-hl', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    big.addLayer({ id: 'pt-hl', type: 'circle', source: 'pt-hl', paint: { 'circle-radius': 13, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#16302c', 'circle-stroke-width': 2.5 } });
    const hl = (at) => big.getSource('pt-hl').setData({ type: 'FeatureCollection', features: at ? [{ type: 'Feature', geometry: { type: 'Point', coordinates: [at[1], at[0]] } }] : [] });
    const pad = () => (innerWidth > 900 ? { top: 110, bottom: 50, left: Math.max(340, Math.round(($('#map-sec .ly-list')?.parentElement?.getBoundingClientRect().right || 0) + 24)), right: 50 } : { top: Math.round(innerHeight * 0.22), bottom: 40, left: 24, right: 24 });
    const listEl = $('#map-sec .ly-list');
    mapApi = {
      // Only the stops one route serves, or every stop again (r = '').
      route: (kind, r) => { const id = kind === 'tram' ? 'pt-trams' : 'pt-buses';
        const pts = PS[id.slice(3)].filter((x) => !r || x.rs.includes(`~${r}~`));
        big.getSource(id)?.setData(ptData(pts)); // only that route's stops, so the numbered circles count them alone
        if (!pts.length) return;
        const b = new ml.LngLatBounds([pts[0].at[1], pts[0].at[0]], [pts[0].at[1], pts[0].at[0]]); pts.forEach((x) => b.extend([x.at[1], x.at[0]])); big.fitBounds(b, { padding: pad(), maxZoom: 15.5, duration: 800 }); },
      vis: (id, on) => [id, `${id}-lb`, `${id}-cl`, `${id}-cn`].forEach((l) => big.getLayer(l) && big.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none')),
      fitOutline: () => { if (outlineBounds) big.fitBounds(outlineBounds, { padding: pad(), maxZoom: 15, duration: 800 }); },
      fitPoints: (id) => { const pts = PS[id.replace(/^pt-/, '')]; if (!pts?.length) return; const b = new ml.LngLatBounds([ln, la], [ln, la]); pts.forEach((x) => b.extend([x.at[1], x.at[0]])); big.fitBounds(b, { padding: pad(), maxZoom: 14.4, duration: 800 }); },
      // Nearest first, across the point layers that are on.
      list: () => {
        if (!listEl) return;
        const on = [...document.querySelectorAll('#map-sec [data-layer^="pt-"][aria-pressed="true"]')].map((b) => b.dataset.layer.slice(3));
        const keep = (k, x) => !routeFilter || k !== (routeFilter[0] === 'tram' ? 'trams' : 'buses') || x.rs.includes(`~${routeFilter[1]}~`);
        const rows = on.flatMap((k) => PS[k].filter((x) => keep(k, x)).map((x) => ({ k, x, km: dist(x.at) }))).sort((a, b) => a.km - b.km)
          .filter((r, i, all) => all.findIndex((o) => o.k === r.k && o.x.name === r.x.name) === i).slice(0, 12); // one row per stop name: a bus interchange has many bays
        listEl.innerHTML = rows.map(({ k, x, km }) => `<li tabindex="0" data-at="${x.at.join(',')}" data-n="${esc(x.name)}" data-k="${k}"><i style="background:${PT_COLOR[k]}"></i><span>${esc(x.name)}</span><em>${num(km, 1)} km</em></li>`).join('');
        listEl.hidden = !rows.length;
      },
    };
    const atOf = (li) => li.dataset.at.split(',').map(Number);
    listEl?.addEventListener('mouseover', (e) => { const li = e.target.closest('li'); if (li) hl(atOf(li)); });
    listEl?.addEventListener('focusin', (e) => { const li = e.target.closest('li'); if (li) hl(atOf(li)); });
    listEl?.addEventListener('mouseleave', () => hl(null));
    listEl?.addEventListener('click', (e) => { const li = e.target.closest('li'); if (!li) return; const at = atOf(li); hl(at);
      // From the stop's own data, so it works when the stop is inside a numbered circle; zoom in far enough to see it.
      const k = li.dataset.k, x = PS[k]?.find((y) => y.name === li.dataset.n && y.at.join(',') === li.dataset.at);
      if (big.getZoom() < 15) big.jumpTo({ zoom: 15.2 });
      if (x) show([at[1], at[0]], ptHtml(k, { n: x.name, h: x.h, path: x.path })); });
    for (const k of Object.keys(PS)) if (big.getLayer(`pt-${k}`)) big.on('click', `pt-${k}`, (e) => { const n = e.features[0].properties.n;
      listEl?.querySelectorAll('li').forEach((li) => li.classList.toggle('on', li.dataset.n === n)); listEl?.querySelector('li.on')?.scrollIntoView({ block: 'nearest' }); hl([e.features[0].geometry.coordinates[1], e.features[0].geometry.coordinates[0]]); });
    document.querySelectorAll('#map-sec [data-layer]').forEach((b) => mapApi.vis(b.dataset.layer, b.getAttribute('aria-pressed') === 'true'));
    mapApi.list();
    mapReady = true; if (pendingLayer) mapApi.fitPoints(pendingLayer);
    // The section nearest the middle of the screen drives the background.
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && go(e.target.dataset.scene)), { rootMargin: '-30% 0px -30% 0px' });
    document.querySelectorAll('[data-scene]').forEach((el) => io.observe(el));
  });
}

// Crash popup: a big map of the crash points with a year filter, opened from the crash tile or one of its year bars.
// A timeline you drag along: one dot per year (size = how many that year), "All" at the left end. Arrow keys work
// (it is a native range input underneath). Fires a 'tl' event with the year, or '' for all years. Reusable.
let popMap = null;
function openCrashes(year) {
  const cr = rec.answers?.crashes, ml = window.maplibregl, centre = rec.checks?.centre;
  if (!cr?.points?.length || !ml || !centre) return;
  let dlg = $('#crash-pop');
  if (!dlg) {
    const years = (cr.byYear || []).map((y) => y.year);
    document.body.insertAdjacentHTML('beforeend', `<dialog id="crash-pop" class="pop" aria-labelledby="crash-pop-h"><div class="pop-map" id="crash-map"></div><div class="pop-side">`
      + `<button type="button" class="pop-x" data-close aria-label="${esc(T('close'))}">×</button><h3 id="crash-pop-h">${esc(T('crashPopTitle', { name: rec.name }))}</h3>`
      + `<p class="src">${esc(T('crashPopNote', { years: cr.years || '' }))}</p>${timeline('crash-tl', years, { counts: (cr.byYear || []).map((y) => (y.fatal || 0) + (y.serious || 0)), all: T('allYears') })}`
      + `<div class="pop-legend"><span><i style="background:#16302c"></i>${esc(T('fatal'))}</span><span><i style="background:${BAND[5]}"></i>${esc(T('serious'))}</span></div><ul class="pop-list"></ul></div></dialog>`);
    dlg = $('#crash-pop');
    dlg.addEventListener('click', (e) => { const li = e.target.closest('[data-at]'); if (li) popMap.flyTo({ center: li.dataset.at.split(',').map(Number), zoom: 17, duration: 900 }); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
    dlg.addEventListener('tl', (e) => showYear(e.detail));
  }
  dlg.showModal();
  const [la, ln] = centre;
  const fc = { type: 'FeatureCollection', features: cr.points.map((q) => ({ type: 'Feature', properties: { sev: q[2], year: q[3] }, geometry: { type: 'Point', coordinates: [q[1], q[0]] } })) };
  if (!popMap) {
    popMap = new ml.Map({ container: 'crash-map', style: 'https://tiles.openfreemap.org/styles/positron', center: [ln, la], zoom: 15, attributionControl: { compact: true } });
    popMap.addControl(new ml.NavigationControl({ showCompass: false }), 'top-left');
    popMap.on('load', () => {
      const rk = (rec.answers?.crashes?.radiusM || 500) / 1000, ring = [];
      for (let i = 0; i <= 64; i++) { const a = (i / 64) * 2 * Math.PI; ring.push([ln + (rk / (111.32 * Math.cos((la * Math.PI) / 180))) * Math.cos(a), la + (rk / 110.57) * Math.sin(a)]); }
      popMap.addSource('ring', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] } } });
      popMap.addLayer({ id: 'ring', type: 'line', source: 'ring', paint: { 'line-color': '#1f6f68', 'line-width': 1.5, 'line-dasharray': [2, 2] } });
      popMap.addSource('c', { type: 'geojson', data: fc });
      popMap.addLayer({ id: 'c-halo', type: 'circle', source: 'c', paint: { 'circle-radius': 16, 'circle-color': ['match', ['get', 'sev'], 'fatal', '#16302c', BAND[5]], 'circle-opacity': 0.18 } });
      popMap.addLayer({ id: 'c', type: 'circle', source: 'c', paint: { 'circle-radius': 7, 'circle-color': ['match', ['get', 'sev'], 'fatal', '#16302c', BAND[5]], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
      popMap.on('click', 'c', (e) => { const q = e.features[0].properties; new ml.Popup({ closeButton: false }).setLngLat(e.lngLat).setHTML(T('crashPop', { kind: esc(T(q.sev === 'fatal' ? 'fatal' : 'serious')), year: esc(q.year) })).addTo(popMap); });
      fit(); showYear(year || '');
    });
  } else { popMap.resize(); showYear(year || ''); }
  function fit() { const b = new ml.LngLatBounds(); fc.features.forEach((f) => b.extend(f.geometry.coordinates)); b.extend([ln, la]); popMap.fitBounds(b, { padding: 60, maxZoom: 16, duration: 0 }); }
  function showYear(y) {
    setTimeline(dlg.querySelector('.tl'), y);
    if (popMap.getLayer('c')) for (const l of ['c', 'c-halo']) popMap.setFilter(l, y ? ['==', ['to-string', ['get', 'year']], String(y)] : null);
    const pts = cr.points.filter((q) => !y || String(q[3]) === String(y)).sort((a, b) => b[3] - a[3]);
    dlg.querySelector('.pop-list').innerHTML = pts.map((q) => `<li data-at="${q[1]},${q[0]}" tabindex="0"><i style="background:${q[2] === 'fatal' ? '#16302c' : BAND[5]}"></i>${esc(T(q[2] === 'fatal' ? 'fatal' : 'serious'))} · ${q[3]}</li>`).join('');
  }
}
document.addEventListener('click', (e) => {
  const o = e.target.closest('[data-crash-open], .cy[data-year]');
  if (o) openCrashes(o.dataset.year || '');
});
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.cy[data-year]')) { e.preventDefault(); openCrashes(e.target.dataset.year); } });

main();

// Cross-document view transitions: the browser can abort one (e.g. when opt-in is off for this navigation) and
// rejects its promises. Nothing here awaits them, so mark them handled instead of leaving uncaught rejections.
for (const ev of ['pageswap', 'pagereveal']) addEventListener(ev, (e) => { const vt = e.viewTransition; if (vt) for (const p of ['ready', 'finished', 'updateCallbackDone']) vt[p]?.catch?.(() => {}); });

// Desktop section menu: a fixed list in the left margin naming every section on the page, the one being read
// highlighted as you scroll, a click scrolls to it. Phones skip it (CSS hides it under 1280px).
// The section being read: the last one whose top has passed 40% of the screen.
// The page in six tabs: each section belongs to one group; the side list and the scroll spy follow the open tab.
// Everything stays in the HTML (search engines and print read the whole page); a tab only hides the others.
const TABS = [['overview', ['checks', 'nearnow', 'map-sec']], ['safety', ['hist', 'wx']], ['living', ['live', 'fuel', 'ppl', 'know', 'eat']],
  ['schools', ['svc', 'go']], ['around', ['wl', 'gal', 'nb']], ['residents', ['res']]];
const tabOf = (id) => (TABS.find(([, ids]) => ids.includes(id)) || TABS[0])[0];
let tabNow = 'overview';
function tagSections() { document.querySelectorAll('main > section[id]').forEach((s) => { s.dataset.tab = tabOf(s.id); s.hidden = s.dataset.tab !== tabNow; }); }
const tabKeys = () => TABS.filter(([, ids]) => ids.some((id) => document.getElementById(id))).map(([k]) => k);
// sub: with the line saying what is inside (the card under the photo); without it, the slim bar.
const tabButtons = (sub) => tabKeys().map((k) => `<button type="button" data-stab="${k}" aria-pressed="${k === tabNow}"${k === tabNow ? ' class="on"' : ''}>${sub ? `<b>${esc(T('tabs')[k])}</b><small>${esc(T('tabsSub')[k])}</small>` : esc(T('tabs')[k])}</button>`).join('');
// At the end of a tab: on to the next one, so nobody thinks the page is over.
function nextTab() {
  const ks = tabKeys(), k = ks[ks.indexOf(tabNow) + 1]; let el = document.querySelector('.snext');
  if (!el) { el = document.createElement('div'); el.className = 'snext'; }
  el.innerHTML = k ? `<div class="wrap"><button type="button" data-stab="${k}"><b>${esc(T('tabsNext', { t: T('tabs')[k] }))} →</b><small>${esc(T('tabsSub')[k])}</small></button></div>` : '';
  const main = document.querySelector('main'); if (main.lastElementChild !== el) main.append(el);
}
// The open tab's first section right under the header: the card has just left, so the slim bar is there too and
// covers only the section's own top padding.
function toTabTop(smooth) {
  const first = document.querySelector('main > section[data-tab]:not([hidden])'), head = document.querySelector('header.top'); if (!first) return;
  scrollTo({ top: first.getBoundingClientRect().top + scrollY - (head ? Math.max(0, head.getBoundingClientRect().bottom) : 0) - 8, behavior: smooth ? 'smooth' : 'auto' });
}
function setTab(t, { scroll = true, hash = true } = {}) {
  const have = tabKeys();
  if (!TABS.some(([k]) => k === t) || (have.length && !have.includes(t))) t = 'overview';
  tabNow = t; tagSections(); nextTab();
  document.querySelectorAll('.stabs [data-stab], .sgrid [data-stab]').forEach((b) => { const on = b.dataset.stab === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  document.querySelectorAll('main > section.pending:not([hidden])').forEach((x) => x.classList.remove('pending'));
  if (hash) window.history.replaceState(null, '', t === 'overview' ? location.pathname + location.search : `#${t}`);
  // Go to the first section of the tab: on the first screen the change would otherwise happen out of sight.
  if (scroll) toTabTop(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  document.querySelector(`.stabs [data-stab="${t}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' });
  dispatchEvent(new Event('scroll'));
  // A map drawn while its tab was hidden has no size: let it measure again now that it shows.
  requestAnimationFrame(() => dispatchEvent(new Event('resize')));
}
// Any link to a place on this page (#wl, #checks...) opens that section's tab first, then goes there.
function goTo(id, smooth = true) {
  const el = document.getElementById(id); if (!el) return false;
  const sec = el.closest('main > section');
  if (sec && sec.hidden) setTab(tabOf(sec.id), { scroll: false });
  requestAnimationFrame(() => el.scrollIntoView({ behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto', block: 'start' }));
  return true;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey) return;
  const id = decodeURIComponent(a.getAttribute('href').slice(1));
  if (TABS.some(([k]) => k === id)) { e.preventDefault(); setTab(id); return; }
  if (id && document.getElementById(id) && goTo(id)) e.preventDefault();
});
addEventListener('hashchange', () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (TABS.some(([k]) => k === id)) { if (id !== tabNow) setTab(id, { hash: false }); } else if (id) goTo(id, false);
});
// Two forms of the same tabs: a white card of labelled buttons on the lower edge of the photo, and a slim bar that
// takes over under the header once the card has scrolled away.
function tabs() {
  const hero = document.querySelector('main > .hero'); if (!hero || document.querySelector('.stabs')) return;
  const card = document.createElement('div'); card.className = 'sgrid';
  card.innerHTML = `<div class="wrap"><nav class="sgrid-c" aria-label="${esc(T('tocTitle'))}"><h2>${esc(T('tabsH', { name: rec.name }))}</h2><div class="sgrid-b">${tabButtons(true)}</div></nav></div>`;
  hero.after(card);
  const bar = document.createElement('nav'); bar.className = 'stabs'; bar.setAttribute('aria-label', T('tocTitle')); bar.inert = true;
  bar.innerHTML = `<div class="wrap">${tabButtons()}</div>`;
  card.after(bar);
  const head = document.querySelector('header.top');
  const place = () => {
    const y = head ? Math.max(0, head.getBoundingClientRect().bottom) : 0; bar.style.top = `${y}px`;
    const on = card.getBoundingClientRect().bottom < y + 20; bar.classList.toggle('stuck', on); bar.inert = !on;
  };
  place(); addEventListener('resize', place, { passive: true }); addEventListener('scroll', place, { passive: true });
  document.querySelector('main').addEventListener('click', (e) => { const b = e.target.closest('[data-stab]'); if (b) setTab(b.dataset.stab); });
  // Sections filled in later (wildlife, photos) join their tab as they arrive.
  let had = tabKeys().join();
  new MutationObserver(() => { tagSections(); nextTab(); const now = tabKeys().join(); if (now === had) return; had = now; bar.firstElementChild.innerHTML = tabButtons(); card.querySelector('.sgrid-b').innerHTML = tabButtons(true); }).observe(document.querySelector('main'), { childList: true });
}
// With tabs at the top there is no side list any more: the content column uses the full width.
function toc() {
  tabs();
  const h = decodeURIComponent(location.hash.slice(1));
  setTab(TABS.some(([k]) => k === h) ? h : document.getElementById(h) ? tabOf(h) : 'overview', { scroll: false, hash: false });
}

// Phones and tablets (under 1280px, where the side menu is hidden): the same sections as a row of chips that
// sticks under the header once the hero is past. Nothing is hidden; a chip only scrolls to its section.
