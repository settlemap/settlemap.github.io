// /driving/: driving rules newcomers get caught by, per state, from content/driving.json.
// Each rule links the official page it was read from; the page says when the rules were checked.
import { readFileSync } from 'node:fs';
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const W = {
  en: { title: 'Driving in Australia: the rules by state', h1: 'Driving in Australia', intro: 'Overseas licences, phones, speed, tolls and the local rules that catch newcomers, state by state. Every rule links the official page it comes from.',
    common: 'Everywhere', checked: (d) => `Checked against official pages on ${d}.`, source: 'Official page', jump: 'States',
    k: { licence: 'Overseas licence', convert: 'Changing to a local licence', phone: 'Mobile phones', speed: 'Speed and school zones', emergency: 'Emergency vehicles', tolls: 'Toll roads', surprise: 'Worth knowing', unconfirmed: 'Not checked yet' } },
  zh: { title: '澳洲开车规则：各州一览', h1: '在澳洲开车', intro: '海外驾照、手机、限速、收费路，还有新来的人最容易踩的本地规则，按州分开写。每条规则都附上官方页面链接。',
    common: '全澳通用', checked: (d) => `${d} 对照官方页面核实。`, source: '官方页面', jump: '各州',
    k: { licence: '海外驾照', convert: '换本地驾照', phone: '手机', speed: '限速和学校区', emergency: '紧急车辆', tolls: '收费路', surprise: '需要知道', unconfirmed: '尚未核实' } },
};

export function drivingPage(lang, { site = '' } = {}) {
  const d = JSON.parse(readFileSync(new URL('../content/driving.json', import.meta.url), 'utf8'));
  const w = W[lang], zh = lang === 'zh', names = T[zh ? 'zh-Hans' : 'en'].states;
  const stName = (st) => (zh ? names[st] : { NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', SA: 'South Australia', WA: 'Western Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory', NT: 'Northern Territory' }[st]) || st;
  const jsonLd = { '@context': 'https://schema.org', '@type': 'Article', headline: w.title, inLanguage: zh ? 'zh-Hans' : 'en', dateModified: d.checked };
  // Victoria first: the site is for Victorians; the other states follow for trips.
  const states = [...d.states].sort((a, b) => (b.st === 'VIC') - (a.st === 'VIC'));
  const body = `
    <div class="tv-wrap dr">
      <header class="dr-head"><h1>${esc(w.h1)}</h1><p>${esc(w.intro)}</p><p class="mut fine">${esc(w.checked(d.checked))}</p>
        <nav class="dr-jump" aria-label="${esc(w.jump)}">${states.map((s) => `<a href="#${s.st}">${esc(zh ? names[s.st] : s.st)}</a>`).join('')}</nav></header>
      <div class="dr-cols"><section class="tv-box"><h2>${esc(w.common)}</h2><ul class="dr-common">${d.common[lang].map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>
      ${states.map((s) => `<section class="tv-box dr-st" id="${s.st}"><h2>${esc(stName(s.st))}</h2>
        <dl>${s.items.map((x) => `<div><dt>${esc(w.k[x.k] || x.k)}</dt><dd>${esc(x[lang])} <a class="dr-src" href="${esc(x.src)}" target="_blank" rel="noopener">${esc(w.source)} ↗</a></dd></div>`).join('')}</dl></section>`).join('')}</div>
    </div>`;
  return shell({ lang, title: `${w.title} · ${T[zh ? 'zh-Hans' : 'en'].title}`, desc: w.intro, path: '/driving/', site, jsonLd, script: '/travel.js', body });
}
