// A page for every open Victorian school (/school/<name>-<no>/) and every public emergency department
// (/hospital/<name>/), in English and Chinese (/zh/...). Plain HTML from the open data we already hold:
// the Department of Education's school list and enrolments, AIHW emergency department times, and the
// suburb records (which suburbs are zoned to a school, which take an ED as their nearest).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { shell } from './travel.mjs';
import { km } from '../public/lib/labels.js';
import { schoolSlug } from './lib/schools-near.mjs';
import { hospitalSlug } from './lib/suburbs.mjs';
import { UNI_KEYS } from './lib/metrics.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const D = (f) => new URL(`../data/${f}`, import.meta.url);
const json = (f) => (existsSync(D(f)) ? JSON.parse(readFileSync(D(f), 'utf8')) : null);
const num = (n) => Number(n).toLocaleString('en-AU');

let CACHE = null;
function load() {
  if (CACHE) return CACHE;
  const sv = json('schools-vic.json') || { schools: [], details: {} };
  const hosp = (json('hospitals.json')?.hospitals || []).filter((x) => x.st === 'VIC' && x.at);
  // Suburb records: names, zoned schools and nearest ED, read once.
  const dir = D('suburbs/vic/'), subs = [];
  if (existsSync(dir)) for (const f of readdirSync(dir)) if (f.endsWith('.json')) {
    try { const r = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); subs.push({ slug: f.slice(0, -5), name: r.name, p: r.schools?.primary?.path, s: r.schools?.secondary?.path, ed: r.health?.nearestEd?.path }); } catch {}
  }
  const schools = new Map(sv.schools.map((x) => [schoolSlug(x[0], x[1]), x]));
  const eds = new Map(hosp.map((x) => [hospitalSlug(x.n), x]));
  CACHE = { sv, schools, eds, hosp, subs, period: json('hospitals.json')?.period };
  return CACHE;
}
export const schoolSlugs = () => [...load().schools.keys()];
export const hospitalSlugs = () => [...load().eds.keys()];

const SECTOR = { en: { gov: 'Government', cath: 'Catholic', ind: 'Independent', other: 'Other' }, zh: { gov: '公立', cath: '天主教', ind: '私立', other: '其他' } };
const TYPE = { en: { primary: 'Primary school', secondary: 'Secondary school', p12: 'Prep to Year 12', special: 'Specialist school', language: 'Language school', other: 'School' },
  zh: { primary: '小学', secondary: '中学', p12: '预备班到 12 年级', special: '特殊学校', language: '语言学校', other: '学校' } };
const L = {
  en: { cue: 'See the details', schools: 'Schools', eds: 'Emergency departments', students: (n, y) => `${n} (February ${y} census, full-time equivalent)`, addr: 'Address', phone: 'Phone', council: 'Council',
    zoned: 'Suburbs zoned to this school', zonedNote: 'Zoned at each suburb’s centre. Zones follow streets: check your exact address.', findZone: 'Check a zone on Find my School', near: 'Other schools within 3 km',
    sources: 'Sources', map: 'Open in OpenStreetMap', type: 'Type', sector: 'Sector', enrol: 'Students', where: 'Where', campus: 'Campus',
    sTitle: (n, sub) => `${n}${sub ? `, ${sub}` : ''}: students, zone and address`, sDesc: (n, ty, sub) => `${n}, a ${ty.toLowerCase()} in ${sub}: students, address, zoned suburbs and nearby schools.`,
    hTitle: (n) => `${n} emergency department: how long people wait`, hDesc: (n, m, p) => `Half of patients at ${n}'s emergency department left within ${m}; ${p}% within 4 hours. Which suburbs it is nearest to.`,
    half: 'Half of patients had left the emergency department within', in4: 'left within 4 hours', period: (p) => `AIHW MyHospitals, ${p}`, nearestFor: 'Suburbs whose nearest emergency department this is', otherEds: 'Other emergency departments nearby',
    call: 'In an emergency, call 000.', hm: (m) => `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`, km: (k) => `${k} km` },
  zh: { cue: '往下看详情', schools: '学校', eds: '急诊', students: (n, y) => `${n} 名（${y} 年 2 月统计，按全日制折算）`, addr: '地址', phone: '电话', council: '市政府',
    zoned: '学区包括这些区', zonedNote: '按每个区的中心判断。学区按街道划分，请查你的具体地址。', findZone: '在 Find my School 查学区', near: '3 公里内的其他学校',
    sources: '资料来源', map: '在 OpenStreetMap 上看', type: '类型', sector: '类别', enrol: '学生人数', where: '位置', campus: '院区',
    sTitle: (n, sub) => `${n}${sub ? `（${sub}）` : ''}：学生人数、学区和地址`, sDesc: (n, ty, sub) => `${n}，${sub}的一所${ty}：学生人数、地址、学区覆盖的区和附近学校。`,
    hTitle: (n) => `${n} 急诊：要等多久`, hDesc: (n, m, p) => `${n}急诊一半病人在 ${m} 内离开，${p}% 在 4 小时内离开。哪些区离它最近。`,
    half: '一半病人离开急诊的时间', in4: '4 小时内离开', period: (p) => `AIHW MyHospitals，${p}`, nearestFor: '以它为最近急诊的区', otherEds: '附近其他急诊',
    call: '紧急情况请打 000。', hm: (m) => `${Math.floor(m / 60)} 小时 ${Math.round(m % 60)} 分钟`, km: (k) => `${k} 公里` },
};
const link = (base, s) => `<a href="${base}/vic/${s.slug}/">${esc(s.name)}</a>`;
const facts = (rows) => `<dl class="sp-facts">${rows.filter(([k, v]) => k && v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const osm = (at, t) => `<a href="https://www.openstreetmap.org/?mlat=${at[0]}&amp;mlon=${at[1]}#map=16/${at[0]}/${at[1]}" target="_blank" rel="noopener">${t.map} ↗</a>`;
// The cue jumps to the first panel after the hero (id="info").
const hero = (href, eyebrow, name, sub, cue) => `<header class="tv-hero sp-hero sp-nophoto"><div class="tv-head"><p class="tv-eyebrow"><a href="${href}">${esc(eyebrow)}</a></p><h1>${esc(name)}</h1>${sub ? `<p class="sp-alt">${esc(sub)}</p>` : ''}<a class="tv-cue" href="#info">${esc(cue)}<span aria-hidden="true">↓</span></a></div></header>`;
const title = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

export function schoolPage(slug, lang, { site = '' } = {}) {
  const { sv, schools, subs } = load(), x = schools.get(slug);
  if (!x) throw new Error(`no school ${slug}`);
  const [no, name, sector, type, lat, lng, enrolled] = x, at = [lat, lng];
  const [addr, town, pc, phone, lga] = sv.details?.[`${sector}:${no}`] || [];
  const zh = lang === 'zh', t = L[lang], base = zh ? '/zh' : '', path = `/school/${slug}/`, ty = TYPE[lang][type] || TYPE[lang].other;
  const sub = town ? title(town) : '';
  const zoned = subs.filter((s) => s.p === path || s.s === path);
  const near = sv.schools.filter((o) => o !== x).map((o) => ({ o, d: km(at, [o[4], o[5]]) })).filter((o) => o.d <= 3).sort((a, b) => a.d - b.d).slice(0, 10);
  const body = `<div class="tv-wrap sp-wrap">${hero(`${base}/vic/`, `${t.schools} · ${SECTOR[lang][sector] || ''}`, name, `${ty}${sub ? ` · ${sub}` : ''}`, t.cue)}
    <section class="tv-box sp-main" id="info">
      ${facts([[t.type, esc(ty)], [t.sector, esc(SECTOR[lang][sector] || '')], [t.enrol, enrolled ? esc(t.students(num(enrolled), sv.enrolYear)) : ''],
        [t.addr, `${addr ? `${esc(title(addr))}, ${esc(sub)} ${esc(pc)}<br>` : ''}${osm(at, t)}`], [t.phone, phone ? `<a href="tel:${esc(phone.replace(/\s/g, ''))}">${esc(phone)}</a>` : ''], [t.council, esc(lga)]])}
      ${zoned.length ? `<h2 class="sp-h">${t.zoned}</h2><p class="sp-links">${zoned.map((s) => link(base, s)).join(zh ? '、' : ', ')}</p><p class="mut fine">${t.zonedNote}</p>` : ''}
      <p class="sp-cta"><a class="btn ghost" href="https://www.findmyschool.vic.gov.au/" target="_blank" rel="noopener">${t.findZone} ↗</a></p>
      ${near.length ? `<h2 class="sp-h">${t.near}</h2><ul class="sp-list">${near.map(({ o, d }) => `<li><a href="${base}/school/${schoolSlug(o[0], o[1])}/">${esc(o[1])}</a><span>${esc(TYPE[lang][o[3]] || '')} · ${esc(SECTOR[lang][o[2]] || '')} · ${t.km(Math.round(d * 10) / 10)}</span></li>`).join('')}</ul>` : ''}
    </section>
    <details class="tv-src"><summary>${t.sources}</summary><ul>
      <li><a href="https://discover.data.vic.gov.au/dataset/school-locations-${esc(sv.year)}" target="_blank" rel="noopener">Department of Education, School Locations ${esc(sv.year)} ↗</a> (CC BY 4.0)</li>
      ${enrolled ? '<li><a href="https://discover.data.vic.gov.au/dataset?q=all-schools-fte-enrolments" target="_blank" rel="noopener">Department of Education, All Schools FTE Enrolments ↗</a> (CC BY 4.0)</li>' : ''}
      ${zoned.length ? '<li>Department of Education, school zones (CC BY 4.0)</li>' : ''}</ul></details></div>`;
  const jsonLd = { '@context': 'https://schema.org', '@type': 'School', name, ...(addr ? { address: { '@type': 'PostalAddress', streetAddress: title(addr), addressLocality: sub, postalCode: pc, addressRegion: 'VIC', addressCountry: 'AU' } } : {}), ...(phone ? { telephone: phone } : {}), geo: { '@type': 'GeoCoordinates', latitude: lat, longitude: lng } };
  return shell({ lang, title: t.sTitle(name, sub), desc: t.sDesc(name, ty, sub || 'Victoria'), path, site, jsonLd, img: null, script: '/travel.js', body, nav: 'safety',
    bg: { tone: SECTOR.en[sector] ? sector : null, density: enrolled ? Math.min(1, enrolled / 1500) : .3 } }); // bigger schools, busier lines
}

export function hospitalPage(slug, lang, { site = '' } = {}) {
  const { eds, hosp, subs, period } = load(), x = eds.get(slug);
  if (!x) throw new Error(`no hospital ${slug}`);
  const zh = lang === 'zh', t = L[lang], base = zh ? '/zh' : '', path = `/hospital/${slug}/`;
  const name = x.n.replace(/\s*\[.*\]$/, ''), campus = (x.n.match(/\[(.*)\]$/) || [])[1] || '';
  const per = Array.isArray(period) ? `${period[0]} – ${period[1]}` : '';
  const nearestFor = subs.filter((s) => s.ed === path).sort((a, b) => a.name.localeCompare(b.name));
  const others = hosp.filter((o) => o !== x).map((o) => ({ o, d: km(x.at, o.at) })).sort((a, b) => a.d - b.d).slice(0, 5);
  const big = x.med != null ? `<div class="sp-big"><div><b>${esc(t.hm(x.med))}</b><span>${t.half}</span></div>${x.in4 != null ? `<div><b>${x.in4}%</b><span>${t.in4}</span></div>` : ''}</div><p class="mut fine">${esc(t.period(per))}</p>` : '';
  const body = `<div class="tv-wrap sp-wrap">${hero(`${base}/vic/`, t.eds, name, campus, t.cue)}
    <section class="tv-box sp-main" id="info">
      <p class="sp-call">${t.call}</p>
      ${big}
      ${facts([[t.campus, esc(campus)], [t.where, osm(x.at, t)]])}
      ${nearestFor.length ? (nearestFor.length > 24
        // A long list (country hospitals serve dozens of localities) folds: the waits above are what people came for.
        ? `<details class="sp-more"><summary><h2 class="sp-h">${t.nearestFor} · ${nearestFor.length}</h2></summary><p class="sp-links">${nearestFor.map((s) => link(base, s)).join(zh ? '、' : ', ')}</p></details>`
        : `<h2 class="sp-h">${t.nearestFor} · ${nearestFor.length}</h2><p class="sp-links">${nearestFor.map((s) => link(base, s)).join(zh ? '、' : ', ')}</p>`) : ''}
      ${others.length ? `<h2 class="sp-h">${t.otherEds}</h2><ul class="sp-list">${others.map(({ o, d }) => `<li><a href="${base}/hospital/${hospitalSlug(o.n)}/">${esc(o.n.replace(/\s*\[.*\]$/, ''))}</a><span>${o.med != null ? `${esc(t.hm(o.med))} · ` : ''}${t.km(Math.round(d * 10) / 10)}</span></li>`).join('')}</ul>` : ''}
    </section>
    <details class="tv-src"><summary>${t.sources}</summary><ul><li><a href="https://www.aihw.gov.au/reports-data/myhospitals" target="_blank" rel="noopener">AIHW MyHospitals ↗</a></li></ul></details></div>`;
  const jsonLd = { '@context': 'https://schema.org', '@type': 'Hospital', name, geo: { '@type': 'GeoCoordinates', latitude: x.at[0], longitude: x.at[1] } };
  return shell({ lang, title: t.hTitle(name), desc: x.med != null ? t.hDesc(name, t.hm(x.med), x.in4 ?? '–') : t.hTitle(name), path, site, jsonLd, img: null, script: '/travel.js', body, nav: 'safety',
    // Median time in the ED: under 3 h green, to 4 h amber, longer orange; longer waits, denser lines.
    bg: x.med != null ? { tone: x.med < 180 ? 'wait1' : x.med < 240 ? 'wait2' : 'wait3', density: Math.min(1, x.med / 360) } : {} });
}

// What the map's search box finds besides suburbs: every Victorian school and emergency department with a page.
// Rows: [kind, name, slug, lat, lon, sector, type, students, zones] (the rest for schools only); zones are the
// school's zone outlines (/zones/<i>.json), matched by name, primary and secondary for a P–12 school.
export function placeIndex() {
  const { schools, eds } = load(), r5 = (v) => Math.round(v * 1e5) / 1e5;
  const zoneIds = new Map();
  (json('zones.json')?.zones || []).forEach((z, i) => { if (z[0] !== 'VIC') return; const k = z[2].toLowerCase(); zoneIds.set(k, [...(zoneIds.get(k) || []), i]); });
  return [
    ...[...schools].map(([slug, x]) => { const z = zoneIds.get(x[1].toLowerCase()); return ['school', x[1], slug, r5(x[4]), r5(x[5]), x[2], x[3], x[6] ?? null, ...(z ? [z] : [])]; }),
    ...[...eds].map(([slug, x]) => ['ed', x.n.replace(/\s*\[.*\]$/, ''), slug, r5(x.at[0]), r5(x.at[1])]),
    // Universities with commute times from every suburb: [kind, name, id, lat, lon, zhName].
    ...(JSON.parse(readFileSync(new URL('../content/commute-destinations.json', import.meta.url), 'utf8')).dests || [])
      .filter((d) => UNI_KEYS.includes(d.id)).map((d) => ['uni', d.en, d.id, d.at[0], d.at[1], d.zh]),
  ];
}
