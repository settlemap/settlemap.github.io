// /help/: who to call, and first steps for newcomers, from content/help.json. Every line links the official page it was checked on.
import { readFileSync } from 'node:fs';
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const W = {
  en: { title: 'Who to call in Australia, and first steps for newcomers', h1: 'Who to call', intro: 'Emergency and help lines that work across Australia, and the first things to sort out when you arrive.', steps: 'New to Australia', checked: (d) => `Checked against official pages on ${d}.`, source: 'Official page' },
  zh: { title: '在澳洲遇到事情打给谁，以及刚到澳洲要办的事', h1: '遇到事情打给谁', intro: '全澳通用的紧急和求助电话，还有刚到澳洲最先要办的几件事。', steps: '刚到澳洲', checked: (d) => `${d} 对照官方页面核实。`, source: '官方页面' },
};

export function helpPage(lang, { site = '' } = {}) {
  const d = JSON.parse(readFileSync(new URL('../content/help.json', import.meta.url), 'utf8'));
  const w = W[lang], zh = lang === 'zh';
  const href = (u) => (u.startsWith('/') && zh ? `/zh${u}` : u);
  const ext = (u) => (u.startsWith('/') ? '' : ' target="_blank" rel="noopener"');
  const body = `
    <div class="tv-wrap dr hp">
      <header class="dr-head"><h1>${esc(w.h1)}</h1><p>${esc(w.intro)}</p><p class="mut fine">${esc(w.checked(d.checked))}</p></header>
      <section class="tv-box"><ul class="hp-nums">${d.numbers.map((x) => `<li><a class="hp-n" href="tel:${x.n.replace(/\s/g, '')}">${esc(x.n)}</a><span>${esc(x[lang])} <a class="dr-src" href="${esc(x.src)}" target="_blank" rel="noopener">${esc(w.source)} ↗</a></span></li>`).join('')}</ul></section>
      <section class="tv-box"><h2>${esc(w.steps)}</h2><ul class="dr-common">${d.steps.map((x) => `<li>${esc(x[lang])} <a class="dr-src" href="${esc(href(x.src))}"${ext(x.src)}>${esc(w.source)}${ext(x.src) ? ' ↗' : ' →'}</a></li>`).join('')}</ul></section>
    </div>`;
  return shell({ lang, title: `${w.title} · ${T[zh ? 'zh-Hans' : 'en'].title}`, desc: w.intro, path: '/help/', site, jsonLd: { '@context': 'https://schema.org', '@type': 'Article', headline: w.title, inLanguage: zh ? 'zh-Hans' : 'en', dateModified: d.checked }, script: '/travel.js', body });
}
