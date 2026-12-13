// Real-use flows and edge cases in a browser: what a visitor actually clicks, plus broken data,
// odd input and small screens. Needs Playwright and a running server (see smoke.mjs).
// Run: npm run test:flows (BASE=http://localhost:4400 by default).
let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  console.error('Playwright is not installed: npm i -D playwright && npx playwright install chromium'); process.exit(2);
}
const BASE = process.env.BASE || 'http://localhost:4400';
// Sections other than Area safety live in the More menu: open it when the tab isn't on the bar.
async function tabClick(page, k) {
  const b = page.locator(`#tabs > [data-tab="${k}"]`);
  if (await b.count()) return b.click();
  await page.click('#tabs .more-tabs summary'); await page.click(`#tabs .more-menu [data-tab="${k}"]`);
}
const TABS = ['news', 'live', 'roads', 'safety', 'schools', 'travel']; // Trains & buses sit inside the roads tab (#mvseg)
const browser = await chromium.launch();
let problems = 0;
const fail = (msg) => { problems++; console.log(`  ✗ ${msg}`); };
const ok = (cond, msg) => (cond ? console.log(`  ✓ ${msg}`) : fail(msg));

async function open(path, { width = 1440, height = 900, routes = {}, init } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => { errors.push(`dialog: ${d.message()}`); d.dismiss(); });
  for (const [pattern, handler] of Object.entries(routes)) await page.route(pattern, handler);
  await page.goto(`${BASE}${path}`);
  await page.waitForTimeout(2500);
  return { page, errors, close: () => ctx.close() };
}
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const han = (s) => /[一-鿿]/.test(s);

console.log('Visitor flow (desktop)');
{
  const { page, errors, close } = await open('/news/');
  for (const k of TABS) {
    await tabClick(page, k); await page.waitForTimeout(600);
    ok(new URL(page.url()).pathname === `/${k}/`, `tab ${k}: address is /${k}/`);
    ok((await page.getAttribute('link[rel=canonical]', 'href'))?.endsWith(`/${k}/`), `tab ${k}: canonical ends /${k}/`);
  }
  await page.goBack(); await page.waitForTimeout(600);
  ok(await page.locator(`#tabs [data-tab="${TABS.at(-2)}"].on`).count() === 1, 'Back button returns to the previous tab');

  await tabClick(page, 'news'); await page.waitForTimeout(600);
  await page.locator('#list .card').first().click(); await page.waitForTimeout(800);
  ok(await page.locator('#detail [data-close]').isVisible(), 'clicking a news card opens its detail');
  await page.click('#lang [data-lang="zh-Hans"]'); await page.waitForTimeout(800);
  ok(han(await page.locator('#detail').innerText()), 'switching to Chinese re-renders the open detail in Chinese');
  ok(await page.evaluate(() => document.documentElement.lang) === 'zh-Hans', 'html lang follows the switch');
  await page.click('#lang [data-lang="en"]'); await page.waitForTimeout(800);
  ok(!han((await page.locator('#detail .d-head').innerText())), 'switching back to English re-renders the detail header');
  await page.keyboard.press('Escape'); await page.click('#detail [data-close]').catch(() => {}); await page.waitForTimeout(500);
  ok(!(await page.locator('#detail [data-close]').isVisible().catch(() => false)), 'the close button shuts the detail');

  await page.click('[data-wide]'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => document.body.classList.contains('wide')), 'wide list mode turns on');
  await page.locator('#list .card').first().click(); await page.waitForTimeout(800);
  ok(await page.locator('#detail [data-close]').isVisible(), 'wide mode: clicking a card opens the detail');
  ok(!(await page.locator('#link').isVisible().catch(() => false)), 'wide mode: map link line is hidden');
  await page.click('#detail [data-close]'); await page.click('[data-wide]'); await page.waitForTimeout(400);

  await page.click('.toplink[data-ab-open]'); await page.waitForTimeout(600);
  ok(new URL(page.url()).pathname === '/about/' && await page.locator('#aboutpage').isVisible(), 'About opens at /about/');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(new URL(page.url()).pathname === '/news/', 'Escape on About goes back to the tab');
  ok(await page.locator('.pin.approx').count() === 0, 'city-only news is never drawn as a pin');
  ok(errors.length === 0, `no script errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await close();
}

console.log('Page weight');
{
  const ctx = await browser.newContext(); const page = await ctx.newPage(); const got = [];
  page.on('request', (r) => got.push(new URL(r.url()).pathname));
  await page.goto(`${BASE}/news/`); await page.waitForTimeout(1500);
  ok(!got.includes('/areas.geojson') && !got.includes('/crashes.json') && !got.includes('/schools.json'), 'the first view of the news page does not wait on suburb boundaries, crashes or schools');
  await page.waitForTimeout(9000);
  ok(got.includes('/stats.json') && got.includes('/areas.geojson'), 'Area safety data is fetched in the background once the page settles');
  await ctx.close();
}

console.log('Area safety: open and close a suburb');
{
  const { page, errors, close } = await open('/safety/');
  const area = () => page.evaluate(() => (document.querySelector('#area [data-back]') ? document.querySelector('#area h3, #area h2')?.innerText || 'open' : ''));
  await page.waitForFunction(() => window.__map?.loaded(), null, { timeout: 30000 }); // the map library loads async from unpkg
  await page.evaluate(() => __map.jumpTo({ center: [151.003, -33.815], zoom: 13 })); await page.waitForTimeout(2500);
  const c = await page.evaluate(() => { const r = __map.getCanvas().getBoundingClientRect(); const p = __map.project([151.003, -33.815]); return [r.left + p.x, r.top + p.y]; });
  await page.mouse.click(...c); await page.waitForTimeout(1200);
  ok(/Parramatta/.test(await area()), 'clicking a suburb on the map opens it');
  await page.mouse.click(...c); await page.waitForTimeout(1200);
  ok(!/Parramatta/.test(await area()), 'clicking the same suburb again closes it');
  await page.mouse.click(...c); await page.waitForTimeout(1200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  ok(!/Parramatta/.test(await area()), 'Escape closes the open suburb');
  await page.waitForFunction(() => !__map.isMoving()); // a click during the fly-back after Escape is ignored by the map
  // The suburb layer can still be redrawing after the fly-back, so a click may land before it is clickable: try again.
  for (let i = 0; i < 3 && !/Parramatta/.test(await area()); i++) { await page.mouse.click(...c); await page.waitForTimeout(1500); }
  await page.click('[data-back]'); await page.waitForTimeout(800);
  ok(!/Parramatta/.test(await area()), '"All areas" closes the open suburb');
  // Zoomed into a city with no crime figures (Perth): the ranking says so instead of breaking.
  await page.evaluate(() => __map.jumpTo({ center: [115.86, -31.95], zoom: 11 })); await page.waitForTimeout(1500);
  ok(/Nothing in this part/.test(await page.locator('#stats').innerText()), 'zoomed into a place with no figures: the ranking says nothing is there');
  ok(errors.length === 0, `no script errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await close();
}

console.log('Odd input');
{
  const { page, errors, close } = await open('/news/');
  for (const q of ['<img src=x onerror=alert(1)>', '"><script>alert(2)</script>', '🚓🔥 Melbourne', 'x'.repeat(600), '   ', '((([[[', '墨尔本 抢劫']) {
    await page.fill('#q', q); await page.waitForTimeout(400);
  }
  ok(await page.locator('img[src=x]').count() === 0, 'search text is never turned into HTML');
  await page.fill('#q', '');
  const states = await page.$$eval('#state option', (o) => o.map((x) => x.value));
  for (const s of states) { await page.selectOption('#state', s); await page.waitForTimeout(300); }
  ok(states.length > 1, `every state filter (${states.length}) can be picked`);
  for (let i = 0; i < 12; i++) await tabClick(page, TABS[i % TABS.length]);
  await page.waitForTimeout(800);
  ok(errors.length === 0, `no script errors or popups${errors.length ? `: ${errors.join(' | ')}` : ''}`);
  await close();
}

console.log('Broken or missing data');
for (const [label, handler] of [
  ['server error', (r) => r.fulfill({ status: 500, body: 'oops' })],
  ['no network', (r) => r.abort()],
  ['bad JSON', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"items": [' })],
  ['empty file', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })],
]) {
  const { page, errors, close } = await open('/news/', { routes: { '**/*.json': handler } });
  for (const k of TABS) { await tabClick(page, k); await page.waitForTimeout(300); }
  ok(errors.length === 0 && await page.locator('#tabs button').count() === TABS.length, `${label} on every data file: page still works${errors.length ? ` (${errors[0]})` : ''}`);
  await close();
}
{
  const { page, errors, close } = await open('/news/', { init: () => { try { localStorage.setItem('lang', '"klingon'); localStorage.setItem('state', '{bad'); } catch {} } });
  ok(errors.length === 0 && await page.locator('#tabs button').count() === TABS.length, 'garbage in saved settings is ignored');
  await close();
}

console.log('Small screens');
for (const width of [320, 375, 768]) {
  const { page, errors, close } = await open('/news/', { width, height: 740 });
  ok(await noOverflow(page), `${width}px: no sideways scrolling`);
  const card = page.locator('#list .card').first();
  if (await card.count()) { /* the phone sheet starts half-closed, so the first card sits under the filters */ await card.evaluate((el) => el.click()); await page.waitForTimeout(800); }
  ok(await noOverflow(page), `${width}px: no sideways scrolling with a detail open`);
  ok(errors.length === 0, `${width}px: no script errors`);
  await close();
}

console.log('Addresses');
for (const [path, want] of [['/news', [200, 301]], ['/news/', [200]], ['/about/', [200]], ['/nope', [404]], ['/../server.mjs', [400, 403, 404]], ['/sitemap.xml', [200]]]) {
  const r = await fetch(`${BASE}${path}`, { redirect: 'manual' });
  ok(want.includes(r.status), `${path} → ${r.status}`);
}

await browser.close();
console.log(problems ? `\n${problems} problem(s)` : '\nAll flows fine');
process.exit(problems ? 1 : 0);
