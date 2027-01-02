// /me/: what is happening around the home saved on this device ('cm-home', set here or on the commute page):
// live warnings, roads and police news within 5 km (new since the last visit marked), the 7-day forecast, the
// saved commute, and the week's service on the nearest train line and routes.
import { ready } from './lib/ontime-ready.js';
import { T } from './i18n.js';
import { status } from './lib/disrupt-view.js';
import { melbToday } from './lib/melb.js';
import { liveNear, ago } from './lib/live-near.js';
import { zhKind, zhStatus } from './lib/labels.js';
import { markNew, weekWeather, airDays, weekend } from './lib/me-week.js';
import { forecast, pm25 } from './lib/me-wx.js';
import { chipStyle } from './lib/line-colour.js';
import { liveTransit, lineNow } from './lib/live-transit.js';
import { nearRoutes } from './lib/me-routes.js';
import { busyAhead, busyDate, schoolNow, longWeekend } from './lib/busy.js';
import { spotUrl, spotAnswers, nearest } from './lib/spot.js';
import { t as vt } from './suburb/i18n.js';
import { suburbAt, inside } from './lib/commute-map.js';
import { nearestCell, decode } from './lib/commute-at.js';
import { pickPlace } from './lib/place-pick.js';
import { nearby, typesIn, where, nameOf } from './lib/fuel.js';
import { startMosaic, redrawMosaic } from './lib/mosaic.js';
import { startPreview } from './lib/preview.js';

const zh = location.pathname.startsWith('/zh/'), lang = zh ? 'zh-Hans' : 'en', L = T[lang], W = L.me, base = zh ? '/zh' : '';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { /* private mode */ } };
const getJ = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const body = (id, html) => { $(`#${id} .me-body`).innerHTML = html; };
// In Chinese, each " · " part of a feed's English line is translated when we know the words.
const subText = (t) => (zh && t ? t.split(/\s+·\s+/).map((p) => zhKind(p) || zhStatus(p) || p).join(' · ') : t);
const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(zh ? 'zh-CN' : 'en-AU', { weekday: 'short' });

let home = read('cm-home');
// Filled by weather() and transit(); weekendBox() draws once both are in.
let wkDays = null, wkLines = null;
// The map around home: points from the suburb record and the live list, drawn when both have loaded.
let map = null, homeMk = null, mapRec = null, mapLive = null;
const KEY = [['warn', '#d1453b', 'keyWarn'], ['news', '#e2a72f', 'keyNews'], ['st', '#16302c', 'keySt'], ['tram', '#2e9e57', 'keyTram'], ['bus', '#8a96a3', 'keyBus'], ['sch', '#7b4fc9', 'keySch'], ['ed', '#c2185b', 'keyEd']];

async function askHome() {
  const got = await pickPlace({ ...L.pp, title: W.set }, { start: home?.at });
  if (!got) return;
  home = { at: got.at, name: got.name }; save('cm-home', home); render(); appOffer();
}
$('#me-home').addEventListener('click', (e) => { if (e.target.closest('[data-me-set]')) askHome(); });

async function render() {
  if (!home?.at) {
    $('#me-home').innerHTML = `<p>${esc(W.none)}</p><button type="button" class="me-btn" data-me-set>${esc(W.set)}</button>`;
    $('#me-grid').hidden = true; $('.me-mapbox').hidden = true; return;
  }
  $('#me-grid').hidden = false; $('.me-mapbox').hidden = false;
  const [geo, idx] = await Promise.all([getJ('/areas.geojson'), getJ('/suburbs/vic/index.json')]);
  const byName = new Map((idx?.suburbs || []).map((r) => [String(r[1]).toLowerCase(), [r[0].split('/')[1], r[1]]]));
  const f = geo && suburbAt(geo.features.filter((x) => x.properties.st === 'VIC'), home.at);
  const sub = f && byName.get(f.properties.n.toLowerCase());
  $('#me-home').innerHTML = `<p class="me-addr"><span class="cmx-mk cmx-mk-from" aria-hidden="true"></span><span><b>${esc(fill(W.where, { a: home.name || L.pp.spot }))}</b>`
    + `${sub ? `<small>${esc(fill(W.inSub, { s: sub[1] }))} · <a href="${base}/vic/${sub[0]}/">${esc(fill(W.subOpen, { s: sub[1] }))} →</a></small>` : ''}</span></p>`
    + `<button type="button" class="me-btn ghost" data-me-set>${esc(W.change)}</button>`
    + `<div class="me-today"><b>${esc(W.tdH)}</b><ul id="me-today"></ul></div>`;
  wkDays = wkLines = null; mapRec = mapLive = null;
  near(); weather(); trip(sub); transit(sub); calendar(); fire(); fuel();
}

// "Today at home" in one line at the top: each box adds its own short verdict as it loads.
const ORDER = ['wx', 'warn', 'dz', 'week', 'fire', 'hol'];
function setToday(k, text, tone = '') {
  const ul = $('#me-today'); if (!ul) return;
  ul.querySelector(`[data-k="${k}"]`)?.remove();
  // A tile each, as a daily app's home: what it is in small type, the answer underneath.
  const li = document.createElement('li'); li.dataset.k = k; li.className = tone;
  li.innerHTML = `<small>${esc(W.tdL[k] || '')}</small><span>${esc(text)}</span>`;
  const after = [...ul.children].find((c) => ORDER.indexOf(c.dataset.k) > ORDER.indexOf(k));
  ul.insertBefore(li, after || null);
}

// Within 5 km, newest first; the last visit is stamped only after this list has been drawn.
async function near() {
  const [news, roads, incidents] = await Promise.all([getJ('/news.json'), getJ('/roads.json'), getJ('/incidents.json')]);
  if (!news && !roads && !incidents) { body('me-near', `<p class="mut">${esc(W.fail)}</p>`); return; }
  const seen = +localStorage.getItem('me-seen') || 0, now = Date.now();
  const list = markNew(liveNear({ news, roads, incidents }, home.at, { r: 5, n: 20, now }), seen);
  const n = list.filter((x) => x.isNew).length, warns = list.filter((x) => x.kind === 'road').length;
  // Victoria has no warnings feed we may show, so the verdict counts road incidents, which are real data.
  setToday('warn', warns ? fill(W.tdWarnN, { n: warns }) : W.tdWarn0, warns ? 'warn' : 'good');
  $('#me-near').classList.toggle('long', list.length > 4);
  body('me-near', (seen ? `<p class="me-new">${esc(n ? fill(W.newN, { n }) : W.noNew)}</p>` : '')
    + (list.length ? `<ul class="me-list">${list.map((x) => `<li class="me-${x.kind}${x.level ? ` me-lv-${x.level}` : ''}">${x.level && W.lv[x.level] ? `<em class="me-lv">${esc(W.lv[x.level])}</em>` : ''}${x.isNew ? `<em class="me-tag">${esc(W.newTag)}</em>` : ''}`
      + `<span class="me-k">${esc(W.kinds[x.kind])} · ${esc(fill(W.km, { km: x.km }))}${x.date ? ` · ${esc(ago(x.date, now, L.ago || { min: '{n} min', h: '{n} h', d: '{n} d' }))}` : ''}</span>`
      + `${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : `<b>${esc(x.title)}</b>`}${x.sub ? `<small>${esc(subText(x.sub))}</small>` : ''}</li>`).join('')}</ul>`
      : `<p class="me-calm">${esc(W.nearNone)}<small>${esc(fill(W.checkedAt, { t: new Date(news?.updated || now).toLocaleTimeString(zh ? 'zh-CN' : 'en-AU', { hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }) }))}</small></p>`) + `<p class="src">${esc(W.nearSrc)}</p>`);
  save('me-seen', String(now));
  mapLive = list; drawMap();
}

// Seven days from Open-Meteo, kept an hour on this device; the days worth knowing about are said in words first.
async function weather() {
  const [daily, hourly] = await Promise.all([forecast(home.at), pm25(home.at)]);
  if (!daily) { body('me-wx', `<p class="mut">${esc(W.fail)}</p>`); return; }
  const air = airDays(hourly);
  const w = weekWeather(daily), days = (l) => (l.length >= 5 ? W.most : l.map((x) => day(x.date)).join(zh ? '、' : ', '));
  const notes = [w.hot.length && fill(W.wxHot, { d: days(w.hot) }), w.windy.length && fill(W.wxWindy, { d: days(w.windy) }), w.heavy.length && fill(W.wxHeavy, { d: days(w.heavy) }), w.wet.length && fill(W.wxWet, { d: days(w.wet) }), w.uv.length && fill(W.wxUv, { d: days(w.uv) }), air.days.length && (air.bad.length ? fill(W.airBad, { d: days(air.bad) }) : W.airOk)].filter(Boolean);
  body('me-wx', (notes.length ? `<ul class="me-notes">${notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '')
    + `<ol class="me-days">${w.days.map((x) => `<li><b>${esc(day(x.date))}</b><span class="me-t">${x.max}°<small>${x.min}°</small></span><span class="me-r${x.rain >= 60 ? ' wet' : ''}">☂ ${x.rain}%</span><span class="me-u${x.uv >= 8 ? ' hi' : ''}">UV ${x.uv}</span></li>`).join('')}</ol>`
    + `<div id="me-cool"></div><p class="src">${esc(W.wxSrc)}${w.windy.length || w.heavy.length || w.hot.length ? ` · ${esc(W.wxNote)} <a href="https://www.bom.gov.au/weather-and-climate/warnings-and-alerts" target="_blank" rel="noopener">BoM ↗</a>` : ''}</p>`);
  if (w.days[0]) setToday('wx', fill(W.tdWx, { t: w.days[0].max, r: w.days[0].rain }), w.days[0].max >= 35 ? 'bad' : '');
  wkDays = w.days; weekendBox();
  if (w.hot.length) cool();
  epaAir();
}

// The nearest EPA Victoria air station's last hour of PM2.5, measured rather than modelled, when it is close.
async function epaAir() {
  const d = await getJ('/air-epa-vic.json'), el = $('#me-wx .me-days');
  const s = d?.sites && nearest(d.sites.map((x) => ({ ...x, at: x.at })), home.at, 1)[0];
  if (!s || s.km > 20 || s.pm1h == null || !el) return;
  const a = s.advice ? (zh ? W.adv[s.advice.toLowerCase()] || s.advice : s.advice) : '';
  el.insertAdjacentHTML('beforebegin', `<p class="me-epa">${s.color ? `<i style="background:${esc(s.color)}"></i>` : ''}${esc(fill(W.epaLine, { name: s.name, km: Math.round(s.km * 10) / 10, v: s.pm1h, a }))}</p>`);
  const src = $('#me-wx .src'); if (src) src.insertAdjacentText('beforeend', W.epaSrc);
}

// On a hot day: the nearest public libraries and pools, places with air conditioning or water.
async function cool() {
  const d = await getJ('/cool-vic.json'), el = $('#me-cool');
  if (!d?.places || !el) return;
  const pick = (k) => nearest(d.places.filter((x) => x[0] === k).map((x) => ({ name: x[1], at: [x[2], x[3]] })), home.at, 2).filter((x) => x.km <= 8);
  const rows = [...pick('library'), ...pick('pool')];
  if (!rows.length) return;
  el.innerHTML = `<details class="me-cool-d"><summary>${esc(W.coolH)}</summary><ul class="me-cool">${rows.map((x) => `<li>${esc(x.name)}<small>${esc(fill(W.km, { km: Math.round(x.km * 10) / 10 }))}</small></li>`).join('')}</ul></details>`;
}
// This weekend: Saturday and Sunday's weather, and how the nearby lines run on those days.
function weekendBox() {
  if (!wkDays || !wkLines || !$('#me-wkd')) return; // the weekend box was folded into weather and transport
  const [sa, su] = weekend(melbToday()), S = L.wk;
  const wx = [sa, su].map((dt) => wkDays.find((x) => x.date === dt)).filter(Boolean);
  const run = (v) => (v ? `${v.every ? fill(S.every, { n: v.every }) : W.few}${zh ? '，' : ', '}${v.first}–${v.last}` : S.none);
  body('me-wkd', (wx.length ? `<ul class="me-wkd">${wx.map((x) => `<li><b>${esc(day(x.date))}</b> ${x.max}° / ${x.min}° · ☂ ${x.rain}% · UV ${x.uv}</li>`).join('')}</ul>` : '')
    + (wkLines.length ? `<ul class="me-pt">${wkLines.map(([label, x]) => `<li><b>${esc(label)}</b><span>${esc(`${W.sat}${zh ? '' : ' '}${run(x.sat)} · ${W.sun}${zh ? '' : ' '}${run(x.sun)}`)}</span></li>`).join('')}</ul>` : ''));
}

// Fire danger: the home's CFA fire district (Vicmap, looked up once per home), then each day's rating and any
// Total Fire Ban from CFA's forecast. Ratings in CFA's colours, in the reader's language.
const FDR = { MODERATE: ['#64BF30', '#111111'], HIGH: ['#FFE300', '#111111'], EXTREME: ['#F78100', '#111111'], CATASTROPHIC: ['#AD0909', '#FFFFFF'] };
async function fire() {
  const key = `me-fd:${home.at.map((v) => v.toFixed(3)).join(',')}`;
  let dist = localStorage.getItem(key);
  const [d, got] = await Promise.all([getJ('/firedanger-vic.json'), dist ? null : fetch(spotUrl('cfa_tfb_district', home.at)).then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
  if (!dist) { dist = got?.features?.[0]?.properties?.tfb_district || ''; if (dist) save(key, dist); }
  if (!d?.days?.length) { body('me-fire', `<p class="mut">${esc(W.fail)}</p>`); return; }
  if (!dist) { body('me-fire', `<p class="mut">${esc(W.fireNoDist)}</p>`); return; }
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });
  const days = d.days.filter((x) => x.date >= today && (x.fdr[dist] || x.tfb[dist] != null)).slice(0, 4);
  const bans = days.filter((x) => x.tfb[dist]), label = (x) => (x.date === today ? W.today : day(x.date));
  const t0 = days.find((x) => x.date === today);
  if (t0) setToday('fire', t0.tfb[dist] ? W.tdBan : fill(W.tdFire, { v: (zh && W.fdr[t0.fdr[dist]]) || (t0.fdr[dist] || '—').toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) }), t0.tfb[dist] || /extreme|catastrophic/i.test(t0.fdr[dist] || '') ? 'bad' : '');
  const name = dist.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/ And /g, ' and ');
  body('me-fire', (bans.length ? `<p class="me-tfb">${esc(fill(W.tfbOn, { d: bans.map(label).join(zh ? '、' : ', ') }))}</p>` : `<p class="me-big">${esc(W.tfbNone)}</p>`)
    + `<ul class="me-fdr">${days.map((x) => { const v = x.fdr[dist] || '', c = FDR[v];
      return `<li><b>${esc(label(x))}</b><span class="me-fdr-c"${c ? ` style="background:${c[0]};color:${c[1]}"` : ''}>${esc((zh && W.fdr[v]) || v || '—')}</span></li>`; }).join('')}</ul>`
    + `<p class="src">${esc(fill(W.fireSrc, { d: name }))} <a href="https://www.cfa.vic.gov.au/warnings-restrictions/total-fire-bans-and-ratings" target="_blank" rel="noopener">CFA ↗</a></p>`);
}

// Public holidays in the next 60 days (long weekends marked) and where the school year is.
async function calendar() {
  const h = (await getJ('/holidays.json'))?.VIC;
  if (!h) { body('me-cal', `<p class="mut">${esc(W.fail)}</p>`); return; }
  const now = melbToday(), sc = schoolNow(h, now), d = (s) => `${day(s)} ${busyDate(s, zh)}`;
  const next = (s) => { const x = new Date(`${s}T12:00:00`); x.setDate(x.getDate() + 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const pub = busyAhead(h, now, 60).filter((x) => !x.school);
  const soon = [sc && (sc.now === 'break' ? fill(W.tdSchOn, { d: d(next(sc.to)) }) : sc.days <= 21 && fill(W.tdSch, { d: d(sc.from) })), pub[0] && fill(W.tdHol, { n: zh ? pub[0].zh : pub[0].en, d: d(pub[0].from) })].filter(Boolean);
  if (soon.length) setToday('hol', soon.join(zh ? '；' : '; '));
  body('me-cal', (sc ? `<p class="me-big">${esc(sc.now === 'break' ? fill(W.schBreak, { d: d(next(sc.to)) }) : fill(W.schTerm, { n: sc.days, d: d(sc.from) }))}</p>` : '')
    + (pub.length ? `<ul class="me-wkd">${pub.map((x) => `<li><b>${esc(d(x.from))}</b> ${esc(zh ? x.zh : x.en)}${longWeekend(x.from) && !pub.some((y) => y.from < x.from && Date.parse(x.from) - Date.parse(y.from) <= 3 * 864e5) ? ` <em class="me-tag">${esc(W.longWkd)}</em>` : ''}</li>`).join('')}</ul>` : `<p class="mut">${esc(W.calNone)}</p>`)
    + `<p class="me-more"><a href="webcal://${location.host}/calendar/${zh ? 'zh-' : ''}VIC.ics">${esc(L.hd.subscribe)}</a> · <a href="/calendar/${zh ? 'zh-' : ''}VIC.ics" download>${esc(L.hd.download)}</a></p>`
    + `<p class="src">${esc(W.calSrc)}</p>`);
}

// The commute saved on the commute page, by train, tram and bus, from the home suburb's centre.
async function trip(sub) {
  const id = localStorage.getItem('cm-dest'), at = read('cm-at');
  const link = `<a class="me-btn ghost" href="${base}/commute/?from=${home.at.map((v) => v.toFixed(5)).join(',')}">${esc(W.tripOpen)} →</a>`;
  if (!sub || (!id && !at?.at)) { body('me-trip', `<p class="mut">${esc(W.tripNone)}</p>${link}`); return; }
  let x = null, to = '';
  if (id) {
    const d = await getJ('/commute-vic.json'), col = d?.dests.findIndex((v) => v.id === id) ?? -1, v = col >= 0 && d.suburbs[sub[0]]?.[col];
    to = col >= 0 ? (zh ? d.dests[col].zh : d.dests[col].en) : ''; if (v) x = { min: v[0], leave: v[1] };
  } else {
    const g = await getJ('/commute-at/index.json'), c = g && nearestCell(g.cells, at.at, 0.9);
    to = at.name || L.pp.spot; if (c) x = decode(await getJ(`/commute-at/${c.i}.json`) || [], g).get(sub[0]) || null;
  }
  // The same trip by car and bike, when those files exist.
  const road = await Promise.all(['car', 'bike'].map(async (m) => {
    if (id) { const d = await getJ(`/commute-vic-${m}.json`), col = d?.dests.findIndex((v) => v.id === id) ?? -1; return col >= 0 ? d.suburbs[sub[0]]?.[col] ?? null : null; }
    const g = await getJ(`/commute-at-${m}/index.json`), c = g && nearestCell(g.cells, at.at, 0.9), f = c && await getJ(`/commute-at-${m}/${c.i}.json`);
    const si = g?.subs.indexOf(sub[0]); if (!f || si < 0) return null;
    for (let i = 0; i + 1 < f.length; i += 2) if (f[i] === si) return f[i + 1];
    return null;
  }));
  const more = [road[0] != null && fill(W.tripCar, { n: road[0] }), road[1] != null && fill(W.tripBike, { n: road[1] })].filter(Boolean);
  body('me-trip', `<p class="me-big">${x ? esc(fill(W.tripTo, { to, n: x.min, t: x.leave })) : esc(L.cmp.popNone)}</p>`
    + (more.length ? `<p class="me-more">${esc(more.join(' · '))}</p>` : '') + link);
}

// The nearest station's lines and the nearest tram and bus routes, each with its week: peak, evening, Sunday, last.
async function transit(sub) {
  const rec = sub && await getJ(`/suburbs/vic/${sub[0]}.json`), tp = rec?.transport;
  mapRec = rec || {}; drawMap(); plot(rec);
  if (!tp) { body('me-pt', `<p class="mut">${esc(W.fail)}</p>`); wkLines = []; weekendBox(); return; }
  const [pqd, live, dz, lnv] = await Promise.all([getJ('/punctuality-lines-vic.json'), liveTransit(), getJ('/disruptions-vic.json'), getJ('/lines-vic.json')]);
  const S = L.wk, rows = [], lines = [], pq = pqd?.lines;
  let timed = false;
  // How often the line ran on time lately, as a coloured tag, once a week of samples is in.
  const onTime = (k) => {
    const q = k && pq?.[k];
    if (!q) return '';
    timed = true;
    const link = `${zh ? '/zh' : ''}/ontime/?l=${encodeURIComponent(k)}`;
    if (!ready(q)) return `<a class="me-on wait" href="${link}" title="${esc(fill(W.onWait, { d: q.days }))}">${esc(W.onWaitShort)}</a>`;
    const pk = q.bands?.am?.on;
    const full = fill(pk == null ? W.onTimeNoPk : W.onTime, { p: q.on, k: pk, d: q.days });
    return `<a class="me-on ${q.on >= 90 ? 'good' : q.on >= 80 ? 'ok' : 'bad'}" href="${link}" title="${esc(full)}">${esc(fill(W.onBadge, { p: q.on }))}</a>`;
  };
  // One line per row, as transit apps do: the line's own colour and number, where it goes, and one big number
  // (how often at the morning peak); evenings, Sunday and the last service sit underneath in small type.
  const add = (kind, chip, where, x, pk) => {
    if (!x || !('pk' in x)) return;
    lines.push([kind === 'train' ? fill(S.line, { l: chip, s: where }) : fill(kind === 'tram' ? S.tram : S.bus, { r: chip }), x]);
    const more = [x.ev && fill(S.ev, { n: x.ev }), fill(S.sun, { v: x.sun?.every ? fill(S.every, { n: x.sun.every }) : S.none }), fill(S.last, { t: x.last })].filter(Boolean).join(' · ');
    rows.push(`<li class="me-ln"><span class="me-chip me-chip-${kind}"${chipStyle(x.c)}>${esc(chip)}</span>`
      + `<span class="me-ln-w"><b>${esc(where)}</b><small>${esc(more)}</small></span>`
      + `<span class="me-ln-f">${x.pk ? `<b>${esc(fill(W.everyBig, { n: x.pk }))}</b><small>${esc(W.atPeak)}</small>` : `<b>${esc(W.few)}</b>`}${onTime(pk)}</span>${liveRow(pk)}</li>`);
  };
  // Right now, from the live Worker: how the line is running and any alert on it (in PTV's words).
  // PTV notices for this line from the 15-minute file, so My place shows them even without the live Worker:
  // on now first, then the next one, as "where" in plain words with a link to the disruptions page.
  const dzRow = (k) => {
    const key = k?.split('|')[0], D = L.dz, now = new Date();
    if (!key || !dz?.items) return '';
    const list = dz.items.filter((x) => x.lines.includes(key) && x.kind !== 'station').map((x) => ({ x, s: status(x, now) })).filter((o) => o.s.state !== 'off')
      .sort((a, b) => (a.s.state === 'now' ? 0 : 1) - (b.s.state === 'now' ? 0 : 1));
    if (!list.length) return '';
    const { x, s } = list[0], sp = Object.entries(x.spans)[0], st = sp && lnv?.lines?.[sp[0]]?.stations;
    const where = st ? (sp[1].a === sp[1].b ? fill(D.at, { a: st[sp[1].a][1] }) : fill(D.stretch, { a: st[sp[1].a][1], b: st[sp[1].b][1] })) : '';
    const hm = (mm) => new Date(2000, 0, 1, Math.floor(mm / 60) % 24, mm % 60).toLocaleTimeString(zh ? 'zh-CN' : 'en-AU', { hour: 'numeric', minute: '2-digit' });
    const when = s.state === 'now' ? D.nowTag : x.hours && s.tonight ? fill(D.tonight, { t: hm(x.hours.from) }) : x.start ? fill(D.soon, { t: new Date(x.start).toLocaleString(zh ? 'zh-CN' : 'en-AU', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }) }) : '';
    if (!$('#me-today [data-k="dz"]')) setToday('dz', `${key.split(':')[1]}: ${when} ${D.kinds[x.kind]}`.replace(/\s+/g, ' '), s.state === 'now' ? 'bad' : 'warn');
    return `<a class="me-dz ${s.state}" href="${base}/disruptions/?l=${encodeURIComponent(key)}"><b>${esc(when)}</b> ${esc(D.kinds[x.kind])}${where ? ` · ${esc(where)}` : ''}${list.length > 1 ? ` · ${esc(fill(D.moreN, { n: list.length - 1 }))}` : ''} ›</a>`;
  };
  const liveRow = (k) => {
    if (!k || !live) return dzRow(k);
    const now = lineNow(live, k), al = (live.alerts || []).filter((a) => a.lines.includes(k)).slice(0, 3);
    if (!now && !al.length) return dzRow(k);
    const word = !now ? '' : now.state === 'late' ? fill(W.liveLate, { n: now.mid }) : now.state === 'cancel' ? fill(W.liveCancel, { n: now.cancel }) : W.liveOk;
    return `<div class="me-live">${word ? `<span class="me-live-w ${now.state}">${esc(word)}</span>` : ''}`
      + al.map((a) => `<a href="${esc(a.link)}" target="_blank" rel="noopener">⚠ ${esc(a.title)}</a>`).join('') + '</div>';
  };
  // "Epping - Northland via ..." reads as Epping → Northland; a loop keeps its "via" and direction, or two loops
  // from the same place would both read just "Thomastown".
  const to = (x) => { const n = x?.name || '';
    if (/ - /.test(n)) return n.replace(/ via .*$/i, '').replace(/ - /g, ' → ');
    return n.replace(/\s*\((anti[- ]?)?clockwise loop\)/i, (m, a) => (zh ? (a ? '（逆时针环线）' : '（顺时针环线）') : (a ? ' (anticlockwise loop)' : ' (clockwise loop)'))); };
  const st = tp.train?.[0];
  for (const ln of (st?.lines || []).slice(0, 2)) add('train', ln, st.name, tp.routes?.[`train:${ln}`]?.[0], `train:${ln}`);
  // Every tram and bus route the home can walk to (up to three trams, four buses), not only the nearest one.
  for (const [kind, n] of [['tram', 3], ['bus', 4]]) {
    const near = tp[kind]?.all?.length ? nearRoutes(tp[kind].all, home?.at, { n }) : (tp[kind]?.nearest?.routes || []).slice(0, 1).map((id) => ({ id }));
    for (const { id: r } of near) {
      const key = Object.keys(tp.routes || {}).find((k) => k.startsWith(`${kind}:${r}|`));
      if (key) add(kind, r, to(tp.routes[key][0]), tp.routes[key][0], kind === 'tram' ? `tram:${r}` : null);
    }
  }
  wkLines = lines; weekendBox();
  // The week on the home train lines, from our record of PTV's notices: how many of the last 7 days had no trains.
  if (dz?.hours?.d7?.lines) {
    const wk = (st?.lines || []).slice(0, 2).map((ln) => [ln, dz.hours.d7.lines[`train:${ln}`]?.h || 0]);
    const hrs = (v) => (v < 1 ? fill(W.tdMin, { n: Math.round(v * 60) }) : fill(W.tdHrs, { n: v >= 10 ? Math.round(v) : v }));
    if (wk.length) setToday('week', wk.map(([ln, v]) => (v ? fill(W.tdWeekN, { l: ln, t: hrs(v) }) : fill(W.tdWeek0, { l: ln }))).join(zh ? '；' : '; '), wk.some(([, v]) => v) ? 'warn' : 'good');
  }
  const liveAt = live?.at ? new Date(live.at).toLocaleTimeString(zh ? 'zh-CN' : 'en-AU', { hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Melbourne' }) : '';
  body('me-pt', rows.length ? `<ul class="me-pt">${rows.join('')}</ul>${timed || liveAt ? `<p class="src">${liveAt ? esc(fill(W.liveSrc, { t: liveAt })) + ' ' : ''}${timed ? esc(W.onSrc) : ''}</p>` : ''}` : `<p class="mut">${esc(W.fail)}</p>`);
}

// My block, for the exact home point: school zones, what the planning map says, and the nearest emergency wait.
async function plot(rec) {
  const V = (k, v) => vt(lang, k, v), row = (lab, val, bad) => `<div class="sp-r${bad ? ' bad' : ''}"><span>${esc(lab)}</span><b>${val}</b></div>`;
  const get = (l) => fetch(spotUrl(l, home.at)).then((r) => (r.ok ? r.json() : null)).then((j) => j?.features?.map((f) => f.properties) ?? null).catch(() => null);
  const [zl, zg, ov, zn, bp] = await Promise.all([getJ('/zones.json'), getJ('/zones-VIC.json'), get('plan_overlay'), get('plan_zone'), get('bushfire_prone_area')]);
  const hit = (lv) => { const i = (zl?.zones || []).findIndex((z, i) => z[0] === 'VIC' && z[1] === lv && zg?.geo?.[i] && inside({ type: 'Polygon', coordinates: zg.geo[i] }, home.at)); return i >= 0 ? zl.zones[i][2] : null; };
  const link = (name) => { const s = [rec?.schools?.primary, rec?.schools?.secondary].find((x) => x?.name === name && x.path); return s ? `<a href="${base}${s.path}">${esc(name)}</a>` : esc(name); };
  const a = spotAnswers(ov, zn, bp), yn = (v, yes) => (v == null ? `<em>${esc(V('spNoData'))}</em>` : esc(V(v ? yes : 'spNo')));
  const p = zg ? hit('p') : undefined, sc = zg ? hit('s') : undefined;
  const h = rec?.health || {}, ed = nearest([h.nearestEd, ...(h.otherEds || [])].filter(Boolean), home.at)[0];
  const edLine = ed && ed.medianStayMin ? fill(W.edWait, { name: ed.name, km: Math.round(ed.km * 10) / 10, h: Math.floor(ed.medianStayMin / 60), m: ed.medianStayMin % 60, p: Math.round((ed.within4h || 0) * 100) }) : ed ? `${ed.name}, ${fill(W.km, { km: Math.round(ed.km * 10) / 10 })}` : '';
  body('me-plot', `<div class="spot me-spot">`
    + row(W.zoneP, p === undefined ? `<em>${esc(V('spNoData'))}</em>` : p ? link(p) : esc(W.zoneNone))
    + row(W.zoneS, sc === undefined ? `<em>${esc(V('spNoData'))}</em>` : sc ? link(sc) : esc(W.zoneNone))
    + row(V('spZone'), a.kind ? esc(V(`spZone_${a.kind}`) + (a.zone ? ` (${a.zone})` : '')) : `<em>${esc(V('spNoData'))}</em>`)
    + row(V('spFlood'), yn(a.flood == null ? null : a.flood.length > 0, 'spYesFlood'), a.flood?.length)
    + row(V('spFire'), yn(a.bushfire, 'spYesFire'), a.bushfire)
    + row(V('spHeritage'), yn(a.heritage, 'spYes'))
    + (edLine ? row(W.edH, esc(edLine)) : '')
    + `</div><p class="src">${esc(W.plotSrc)}</p>`);
}

// The three cheapest stations near home for the fuel last picked on /fuel/. No data yet: the box is not shown.
async function fuel() {
  const d = await getJ('/fuel-vic.json'), F = L.fu, el = $('#me-fuel');
  el.hidden = !d?.stations?.length; if (el.hidden) return;
  const have = typesIn(d.stations), f = read('fu-type'), type = have.includes(f) ? f : 'U91', { rows, within } = nearby(d.stations, home.at, type);
  body('me-fuel', (rows.length ? `<p class="mut">${esc(F.types[type])} · ${esc(fill(F.nearNote, { n: within }))}</p><ul class="fu-mini">${rows.slice(0, 3).map((r) => `<li><span>${esc(nameOf(r, document.documentElement.lang.startsWith('zh')))}<small>${esc(fill(F.kmAway, { km: Math.round(r.km * 10) / 10 }))} · ${esc(where(r))}</small></span><b>${r.price.toFixed(1)} <small>${esc(F.unit)}</small></b></li>`).join('')}</ul>` : `<p class="mut">${esc(F.nearNone)}</p>`)
    + `<p><a href="${base}/fuel/">${esc(F.allNear)} →</a></p><p class="fu-legal">${esc(F.notice)}</p>`);
}

function points() {
  const f = [], pt = (k, at, name, sub) => { if (Array.isArray(at) && at[0] != null) f.push({ type: 'Feature', properties: { k, name, sub: sub || '' }, geometry: { type: 'Point', coordinates: [at[1], at[0]] } }); };
  const tp = mapRec?.transport || {};
  for (const x of tp.bus?.all || []) pt('bus', [x[1], x[2]], x[0], (x[4] || []).map((r) => r.split('|')[0]).join(', '));
  for (const x of tp.tram?.all || []) pt('tram', [x[1], x[2]], x[0], (x[4] || []).map((r) => r.split('|')[0]).join(', '));
  for (const x of tp.train || []) pt('st', x.at, x.name, (x.lines || []).join(', '));
  for (const x of mapRec?.schools?.near || []) pt('sch', x.at, x.name);
  const h = mapRec?.health; if (h?.nearestEd) pt('ed', h.nearestEd.at, h.nearestEd.name);
  for (const x of mapLive || []) pt(x.kind === 'warn' ? 'warn' : 'news', x.at, x.title, x.sub);
  return { type: 'FeatureCollection', features: f };
}
// A 5 km ring as a polygon, so the reader sees what "within 5 km" covers.
function ring(at, km = 5) {
  const c = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * 2 * Math.PI; c.push([at[1] + (km / (111.32 * Math.cos(at[0] * Math.PI / 180))) * Math.cos(a), at[0] + (km / 110.57) * Math.sin(a)]); }
  return { type: 'Feature', geometry: { type: 'LineString', coordinates: c } };
}
function drawMap() {
  const ml = window.maplibregl;
  if (!ml || !home?.at || mapRec == null || mapLive == null) return;
  $('#me-key').innerHTML = `<span><i class="cmx-mk cmx-mk-from"></i>${esc(W.keyHome)}</span><span><i class="ring"></i>${esc(W.key5)}</span>`
    + KEY.map(([, c, k]) => `<span><i style="background:${c}"></i>${esc(W[k])}</span>`).join('');
  const put = () => {
    map.getSource('pts').setData(points()); map.getSource('ring').setData(ring(home.at));
    homeMk.setLngLat([home.at[1], home.at[0]]).addTo(map);
    map.jumpTo({ center: [home.at[1], home.at[0]], zoom: 12.3 });
  };
  if (map) { if (map.loaded()) put(); else map.once('load', put); return; }
  map = new ml.Map({ container: 'me-map', style: 'https://tiles.openfreemap.org/styles/positron', center: [home.at[1], home.at[0]], zoom: 12.3, attributionControl: { compact: true }, cooperativeGestures: innerWidth < 900 });
  map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
  const el = document.createElement('div'); el.className = 'cmx-mkbox'; el.innerHTML = '<span class="cmx-mk cmx-mk-from"></span>';
  homeMk = new ml.Marker({ element: el, anchor: 'bottom' });
  map.on('load', () => {
    document.querySelector('#me-map .maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    map.addSource('ring', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addSource('pts', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'ring', type: 'line', source: 'ring', paint: { 'line-color': '#0f766e', 'line-width': 2, 'line-dasharray': [2, 2] } });
    const colour = ['match', ['get', 'k'], ...KEY.flatMap(([k, c]) => [k, c]), '#888'];
    // Stops small and under; places and events bigger, on top.
    map.addLayer({ id: 'pts-s', type: 'circle', source: 'pts', filter: ['in', ['get', 'k'], ['literal', ['bus', 'tram']]], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 15, 6], 'circle-color': colour, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } });
    map.addLayer({ id: 'pts-b', type: 'circle', source: 'pts', filter: ['!', ['in', ['get', 'k'], ['literal', ['bus', 'tram']]]], paint: { 'circle-radius': 7, 'circle-color': colour, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } });
    for (const id of ['pts-s', 'pts-b']) {
      map.on('click', id, (e) => { const p = e.features[0].properties; new ml.Popup({ maxWidth: '260px' }).setLngLat(e.lngLat).setHTML(`<b>${esc(p.name)}</b>${p.sub ? `<p class="mut">${esc(p.sub)}</p>` : ''}`).addTo(map); });
      map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; }); map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
    }
    put();
  });
}
addEventListener('load', drawMap, { once: true });

startPreview(redrawMosaic);
startMosaic();
render();

// "Add to home screen", once someone has saved a home (the page is worth keeping then). Chrome and Edge give an
// install prompt; iPhone Safari has none, so it gets the two taps in words. Hidden in the installed app and
// after "No thanks".
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; appOffer(); });
function appOffer() {
  const el = $('#me-app');
  if (!el || !home?.at || matchMedia('(display-mode: standalone)').matches || navigator.standalone || read('me-app-no')) { if (el) el.hidden = true; return; }
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) && !installEvt;
  if (!installEvt && !ios) { el.hidden = true; return; }
  el.innerHTML = `<span>${esc(W.appAsk)}${ios ? ` ${esc(W.appIos)}` : ''}</span>`
    + (installEvt ? `<button type="button" class="me-btn" data-app-go>${esc(W.appBtn)}</button>` : '')
    + `<button type="button" class="me-btn ghost" data-app-no>${esc(W.appNo)}</button>`;
  el.hidden = false;
}
$('#me-app')?.addEventListener('click', async (e) => {
  if (e.target.closest('[data-app-no]')) { save('me-app-no', '1'); appOffer(); }
  if (e.target.closest('[data-app-go]') && installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => null); installEvt = null; appOffer(); }
});
appOffer();
