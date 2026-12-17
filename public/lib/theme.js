// Colour theme: Auto (follows the device), Light or Dark, saved in localStorage 'theme'.
// Loaded as a plain script in <head>, so <html data-theme> is set before the first paint (no white flash).
// It also adds the header button and darkens the base map at runtime (never setStyle: that would drop the
// app's own layers). The page's colours live in style.css under :root[data-theme=dark].
(() => {
  const KEY = 'theme', MODES = ['auto', 'light', 'dark'];
  const media = matchMedia('(prefers-color-scheme: dark)');
  const read = () => { try { const v = localStorage.getItem(KEY); return MODES.includes(v) ? v : 'auto'; } catch { return 'auto'; } };
  let mode = read();
  const resolved = () => (mode === 'auto' ? (media.matches ? 'dark' : 'light') : mode);

  function apply() {
    const t = resolved(), root = document.documentElement;
    root.dataset.theme = t;
    // Browser bars on phones follow the page.
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta && document.head) { meta = document.createElement('meta'); meta.name = 'theme-color'; document.head.append(meta); }
    if (meta) meta.content = t === 'dark' ? '#0f1420' : '#ffffff';
    paintMap();
    label();
  }
  media.addEventListener?.('change', () => { if (mode === 'auto') apply(); });
  addEventListener('storage', (e) => { if (e.key === KEY) { mode = read(); apply(); } }); // other tabs

  // ---------- header button ----------
  const ICONS = {
    auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    dark: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  };
  const NAMES = { auto: 'themeAuto', light: 'themeLight', dark: 'themeDark' };
  let T = null, btn = null;
  function label() {
    if (!btn) return;
    const lang = document.documentElement.lang === 'zh-Hans' ? 'zh-Hans' : 'en';
    const text = T?.[lang]?.[NAMES[mode]] || '';
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[mode]}</svg>`;
    if (text) { btn.setAttribute('aria-label', text); btn.title = text; }
  }
  function addButton() {
    const host = document.querySelector('.top-right');
    if (!host || btn) return;
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'theme-btn'; btn.id = 'theme';
    btn.addEventListener('click', () => {
      // Every tap changes what is on screen: from the device's look to the other one, and from there back
      // to Auto (following the device). A plain Auto -> Light -> Dark cycle did nothing visible on the first
      // tap for anyone whose device was already light.
      const device = media.matches ? 'dark' : 'light';
      mode = mode === 'auto' || mode === device ? (resolved() === 'dark' ? 'light' : 'dark') : 'auto';
      try { mode === 'auto' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, mode); } catch {}
      apply();
    });
    host.insertBefore(btn, document.getElementById('lang'));
    label();
    import('/i18n.js').then((m) => { T = m.T; label(); }).catch(() => {});
    // app.js sets <html lang> when the language changes: relabel in that language.
    new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }

  // ---------- base map ----------
  // Dark equivalents for the OpenFreeMap 'positron' layers (and app.js's light tints of them). Anything from the
  // base map not listed falls back by layer type. Our own data layers keep their colours, except the few below
  // that were drawn for a light map.
  const DARK = {
    background: { 'background-color': '#1a2130' },
    park: { 'fill-color': '#1a2a26' },
    water: { 'fill-color': '#0e1828' },
    landcover_ice_shelf: { 'fill-color': '#1b2230' },
    landcover_glacier: { 'fill-color': '#1b2230' },
    landuse_residential: { 'fill-color': '#1d2535' },
    landcover_wood: { 'fill-color': '#1b2a25' },
    waterway: { 'line-color': '#1a2d47' },
    building: { 'fill-color': '#222a3b', 'fill-outline-color': '#2b3447' },
    'aeroway-area': { 'fill-color': '#1c2333' },
    'aeroway-taxiway': { 'line-color': '#283044' },
    'aeroway-runway': { 'line-color': '#2c3549' },
    road_area_pier: { 'fill-color': '#1a2130' },
    road_pier: { 'line-color': '#1a2130' },
    highway_path: { 'line-color': '#283044' },
    highway_minor: { 'line-color': '#2d3649' },
    highway_major_inner: { 'line-color': '#3a4560' },
    highway_major_subtle: { 'line-color': 'rgba(80,92,120,0.6)' },
    tunnel_motorway_inner: { 'line-color': '#2c3549' },
    highway_motorway_inner: { 'line-color': '#46526f' },
    highway_motorway_bridge_inner: { 'line-color': '#46526f' },
    highway_motorway_subtle: { 'line-color': 'rgba(80,92,120,0.55)' },
    waterway_line_label: { 'text-color': '#6f86a6', 'text-halo-color': '#0f1420' },
    water_name_point_label: { 'text-color': '#7d97c4', 'text-halo-color': '#0f1420' },
    water_name_line_label: { 'text-color': '#7d97c4', 'text-halo-color': '#0f1420' },
    label_other: { 'text-color': '#a8b1c4', 'text-halo-color': '#0f1420' },
    label_state: { 'text-color': '#a8b1c4', 'text-halo-color': '#0f1420' },
    // app.js's own layers drawn for a light map
    // (state-line keeps the section accent app.js gives it)
    'state-veil': { 'fill-color': '#0b0f18' },
    'areas-sel': { 'line-color': '#e7ebf3' },
    'cam-lb': { 'text-color': '#c3cad8', 'text-halo-color': '#0f1420' },
    'school-lb': { 'text-color': '#b197fc', 'text-halo-color': '#0f1420' },
  };
  function darkFor(l) {
    if (DARK[l.id]) return DARK[l.id];
    if (l.source !== 'openmaptiles') return null;
    if (l.type === 'fill') return { 'fill-color': '#1d2535' };
    if (l.type === 'line') {
      if (/casing/.test(l.id)) return { 'line-color': '#121825' };
      if (/dashline/.test(l.id)) return { 'line-color': '#151b28' };
      if (/^railway/.test(l.id)) return { 'line-color': '#2e3749' };
      if (/^boundary/.test(l.id)) return { 'line-color': '#4f5b75' };
      return { 'line-color': '#2a3346' };
    }
    if (l.type === 'symbol' && !/shield/.test(l.id)) {
      if (/^label_(village|town|city|country)/.test(l.id)) return { 'text-color': '#dfe4ee', 'text-halo-color': '#0f1420' };
      return { 'text-color': '#8f99ad', 'text-halo-color': '#0f1420' };
    }
    return null;
  }
  let map = null;
  const saved = new Map(); // layer id -> { prop: the light value to put back }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function paintMap() {
    const m = map, dark = resolved() === 'dark';
    if (!m || (!dark && !saved.size)) return;
    let layers; try { layers = m.getStyle()?.layers || []; } catch { return; }
    for (const l of layers) {
      const d = darkFor(l); if (!d) continue;
      for (const [prop, v] of Object.entries(d)) {
        try {
          const cur = m.getPaintProperty(l.id, prop);
          if (dark) {
            if (same(cur, v)) continue;
            // Remember what was there (positron's colour, or app.js's tint) so Light can put it back.
            const s = saved.get(l.id) || {}; s[prop] = cur; saved.set(l.id, s);
            m.setPaintProperty(l.id, prop, v);
          } else {
            const s = saved.get(l.id);
            if (s && prop in s && same(cur, v)) m.setPaintProperty(l.id, prop, s[prop]);
          }
        } catch {}
      }
    }
  }
  function hook(m) {
    if (!m || map === m) return;
    map = m;
    // Dark as soon as the style is parsed, before the first tiles draw.
    m.on('style.load', paintMap);
    // app.js tints the base map and adds its layers in its own 'load' handler, which is registered after this
    // one: run once that has finished.
    m.on('load', () => setTimeout(paintMap));
    // Late layers (labels on slow phones, layers app.js adds when a tab first opens): cheap when nothing changed.
    m.on('idle', paintMap);
    paintMap();
  }
  // app.js does `window.__map = map`: catch the assignment instead of polling for it.
  let current = window.__map;
  try {
    Object.defineProperty(window, '__map', { configurable: true, get: () => current, set: (v) => { current = v; hook(v); } });
  } catch {}
  if (current) hook(current);

  // ---------- top bar ----------
  // Like a site header over a cover photo: over a full-screen hero the bar is clear glass with light text; once
  // the page scrolls past 250 px it docks to the top edge as a solid full-width bar. Pages without a hero
  // (the map) keep the floating glass bar.
  function topState() {
    const root = document.documentElement, hero = document.querySelector('.hero, .tv-hero');
    const st = scrollY > 250 ? 'stuck' : hero && hero.getBoundingClientRect().bottom > 90 ? 'clear' : '';
    if (root.dataset.top !== st) { if (st) root.dataset.top = st; else delete root.dataset.top; }
  }
  let topQueued = false;
  addEventListener('scroll', () => { if (!topQueued) { topQueued = true; requestAnimationFrame(() => { topQueued = false; topState(); }); } }, { passive: true });
  addEventListener('DOMContentLoaded', topState, { once: true });

  apply();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButton, { once: true });
  else addButton();
})();

// Installable as an app from any page, not only the home page: every page loads this script, so it adds the
// manifest and the iPhone icon where a page's own <head> leaves them out, and registers the offline worker.
(() => {
  const add = (rel, href, extra = {}) => {
    if (document.querySelector(`link[rel="${rel}"]`) || !document.head) return;
    document.head.append(Object.assign(document.createElement('link'), { rel, href }, extra));
  };
  // After the parse: this script runs early in <head>, before a page's own links.
  document.addEventListener('DOMContentLoaded', () => {
    add('manifest', '/manifest.webmanifest');
    add('apple-touch-icon', '/apple-touch-icon.png');
    if (!document.querySelector('meta[name="apple-mobile-web-app-title"]')) document.head.append(Object.assign(document.createElement('meta'), { name: 'apple-mobile-web-app-title', content: 'SettleMap' }));
  });
  if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || localStorage.getItem('sw'))) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
})();

// Sources and notes under each block stay folded behind a small "Sources and notes" toggle on every page, as
// reference lines usually are: the page shows the answers, and the provenance is one tap away. Blocks drawn
// later (most are) are caught as they appear.
(() => {
  const label = () => (document.documentElement.lang.startsWith('zh') ? '来源和说明' : 'Sources and notes');
  const fold = (root) => {
    for (const p of root.querySelectorAll?.('p.src') || []) {
      if (p.closest('details.src-d') || !p.textContent.trim()) continue;
      const d = document.createElement('details'); d.className = 'src-d';
      const s = document.createElement('summary'); s.textContent = label();
      p.replaceWith(d); d.append(s, p);
    }
  };
  const start = () => {
    fold(document.body);
    new MutationObserver((list) => { for (const r of list) for (const n of r.addedNodes) if (n.nodeType === 1) fold(n.matches?.('p.src') ? n.parentNode : n); })
      .observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

// Pages open faster when the next one is already fetched: a link is prefetched once the pointer rests on it or a
// finger touches it, so the view transition plays without a wait. Same-site pages only, never on data saver.
(() => {
  if (navigator.connection?.saveData) return;
  const done = new Set();
  const want = (a) => {
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    let u; try { u = new URL(a.href, location.href); } catch { return; }
    if (u.origin !== location.origin || u.hash && u.pathname === location.pathname || /\.\w+$/.test(u.pathname) && !u.pathname.endsWith('.html')) return;
    const key = u.origin + u.pathname; if (done.has(key) || key === location.origin + location.pathname) return;
    done.add(key);
    const l = document.createElement('link'); l.rel = 'prefetch'; l.href = key; document.head.append(l);
  };
  let timer;
  document.addEventListener('pointerover', (e) => { const a = e.target.closest?.('a[href]'); clearTimeout(timer); if (a) timer = setTimeout(() => want(a), 70); }, { passive: true });
  document.addEventListener('touchstart', (e) => want(e.target.closest?.('a[href]')), { passive: true });
  document.addEventListener('focusin', (e) => want(e.target.closest?.('a[href]')));
})();

// A note from the maker, once: a small card at the corner of the home page a moment after it opens, until it
// is closed or opened. No overlay; the page stays usable. A new note (new date or title) shows again.
(() => {
  const zh = location.pathname.startsWith('/zh');
  if (!/^\/(zh\/?)?$/.test(location.pathname)) return;
  const KEY = 'sm-note-seen';
  const go = async () => {
    const u = await fetch('/updates.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const n = u?.note; if (!n) return;
    const stamp = `${n.date}:${n.title.en}`;
    try { if (localStorage.getItem(KEY) === stamp) return; } catch { return; }
    const L = zh ? 'zh' : 'en', esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    const box = document.createElement('aside');
    box.className = 'sm-note'; box.setAttribute('role', 'status');
    box.innerHTML = `<button type="button" class="sm-note-x" aria-label="${zh ? '关闭' : 'Close'}">✕</button>`
      + `<small>${zh ? '作者的话' : 'From the maker'}</small><b>${esc(n.title[L])}</b><p>${esc(n.body[L][0] || '')}</p>`
      + `<a href="${zh ? '/zh' : ''}/notes/">${zh ? '看作者的话' : 'Read more from the maker'} →</a>`;
    const done = () => { try { localStorage.setItem(KEY, stamp); } catch {} box.classList.remove('on'); setTimeout(() => box.remove(), 300); };
    box.querySelector('.sm-note-x').onclick = done;
    box.querySelector('a').addEventListener('click', () => { try { localStorage.setItem(KEY, stamp); } catch {} });
    const css = document.createElement('style');
    css.textContent = `.sm-note{position:fixed;z-index:60;left:18px;top:86px;width:min(340px,calc(100vw - 24px));padding:16px 18px 14px;border-radius:18px;background:rgba(255,251,246,.97);color:#16302c;box-shadow:0 18px 48px -16px rgba(15,23,32,.45);font:14px/1.55 system-ui,sans-serif;opacity:0;transform:translateY(-8px);transition:opacity .3s,transform .3s}
.sm-note.on{opacity:1;transform:none}.sm-note small{display:block;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:#5d6b68}
.sm-note b{display:block;margin:2px 26px 6px 0;font-size:16px}.sm-note p{margin:0 0 8px;color:#33413e;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.sm-note a{font-weight:650;color:#1f6f68}.sm-note-x{position:absolute;right:10px;top:10px;width:30px;height:30px;border:0;border-radius:50%;background:none;color:#5d6b68;cursor:pointer}
.sm-note-x:hover{background:rgba(0,0,0,.06)}.sm-note-x:focus-visible,.sm-note a:focus-visible{outline:2px solid #1f6f68;outline-offset:2px}
@media (max-width:860px){.sm-note{top:auto;left:12px;bottom:calc(84px + env(safe-area-inset-bottom))}}
:root[data-theme=dark] .sm-note{background:rgba(23,29,43,.97);color:#e8eef0}:root[data-theme=dark] .sm-note p{color:#c9d3d6}
@media (prefers-reduced-motion:reduce){.sm-note{transition:none}}`;
    document.head.append(css); document.body.append(box);
    requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
  };
  addEventListener('load', () => setTimeout(go, 1200));
})();
