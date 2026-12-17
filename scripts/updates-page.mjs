// /updates/: what changed in each version and notes from the person who makes the site, from content/updates.json.
// The newest note also pops up once on the home page (public/lib/notice.js reads /updates.json).
import { readFileSync } from 'node:fs';
import { shell } from './travel.mjs';
import { T } from '../public/i18n.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const W = {
  en: { title: 'Updates and notes', h1: 'Updates', intro: 'What changed in each version of the site, and notes from the person who makes it.', notes: 'From the maker', versions: 'Versions', building: 'coming next', v: (x) => `Version ${x}` },
  zh: { title: '更新记录和作者的话', h1: '更新记录', intro: '网站每个版本改了什么，还有作者写给大家的话。', notes: '作者的话', versions: '版本', building: '即将上线', v: (x) => `版本 ${x}` },
};
export const readUpdates = () => JSON.parse(readFileSync(new URL('../content/updates.json', import.meta.url), 'utf8'));
const fmt = (d, zh) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString(zh ? 'zh-CN' : 'en-AU', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export function updatesPage(lang, { site = '' } = {}) {
  const u = readUpdates(), w = W[lang], zh = lang === 'zh';
  const notes = u.notes.map((n) => `<article class="up-note"><p class="up-date">${esc(fmt(n.date, zh))}</p><h3>${esc(n.title[lang])}</h3>${n.body[lang].map((p) => `<p>${esc(p)}</p>`).join('')}</article>`).join('');
  const rel = u.releases.map((r) => `<li class="up-rel"><h3>${esc(w.v(r.version))}<small>${esc(r.date ? fmt(r.date, zh) : w.building)}</small></h3><ul>${r.points.map((p) => `<li>${esc(p[lang])}</li>`).join('')}</ul></li>`).join('');
  const body = `
    <div class="tv-wrap dr up">
      <header class="dr-head"><h1>${esc(w.h1)}</h1><p>${esc(w.intro)}</p></header>
      ${notes ? `<section class="tv-box" id="notes"><h2>${esc(w.notes)}</h2>${notes}</section>` : ''}
      <section class="tv-box" id="versions"><h2>${esc(w.versions)}</h2><ol class="up-rels">${rel}</ol></section>
    </div>`;
  return shell({ lang, title: `${w.title} · ${T[zh ? 'zh-Hans' : 'en'].title}`, desc: w.intro, path: '/updates/', site, jsonLd: { '@context': 'https://schema.org', '@type': 'WebPage', name: w.title, inLanguage: zh ? 'zh-Hans' : 'en' }, script: '/travel.js', body });
}
