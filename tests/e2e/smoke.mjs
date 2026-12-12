// Browser check of every page at desktop and phone width, in English and Chinese:
// no script errors, no failed requests to our own files, no horizontal scrolling, and the
// interface text in the page's language. Needs Playwright (npx playwright install chromium)
// and a running server: npm start, then npm run test:e2e (BASE=http://localhost:4400 by default).
let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  console.error('Playwright is not installed: npm i -D playwright && npx playwright install chromium'); process.exit(2);
}
const BASE = process.env.BASE || 'http://localhost:4400';
const PAGES = ['news', 'live', 'roads', 'transit', 'safety', 'schools', 'travel', 'sources', 'about', 'driving', 'help'];
const browser = await chromium.launch();
let problems = 0;
const fail = (msg) => { problems++; console.log(`  ✗ ${msg}`); };

for (const [w, h, dev] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) for (const lang of ['en', 'zh-Hans']) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript((l) => localStorage.setItem('lang', l), lang);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) errors.push(`${r.status()} ${r.url()}`); });
  for (const p of PAGES) {
    console.log(`${dev} ${lang} /${p}`);
    // Static pages (driving) take their language from the path, not from the saved choice.
    await page.goto(`${BASE}${(p === 'driving' || p === 'help') && lang === 'zh-Hans' ? '/zh' : ''}/${p}/`); await page.waitForTimeout(2000);
    for (const e of errors.splice(0)) fail(e);
    const r = await page.evaluate((lang) => {
      const out = { scrollX: document.documentElement.scrollWidth > innerWidth + 1, mixed: [] };
      // Interface text only (buttons, headings, labels): headlines and source names are content.
      for (const el of document.querySelectorAll('button, h1, h2, h3, h4, label, legend, .toplink, .lay-head')) {
        if (!el.offsetParent || el.closest('.card, .sr, .outlet, .maplibregl-map') || el.querySelector('select')) continue; // language pickers list each language in its own script
        const s = el.textContent.trim();
        if (lang === 'zh-Hans' && /^[A-Za-z][A-Za-z ,'’&-]{8,}$/.test(s)) out.mixed.push(s);
        if (lang === 'en' && /[一-鿿]/.test(s) && !/^中文$/.test(s)) out.mixed.push(s);
      }
      return out;
    }, lang);
    if (r.scrollX) fail('page scrolls sideways');
    for (const s of [...new Set(r.mixed)].slice(0, 5)) fail(`wrong-language text: "${s}"`);
  }
  await ctx.close();
}
await browser.close();
console.log(problems ? `${problems} problem(s)` : 'all pages ok');
process.exit(problems ? 1 : 0);
