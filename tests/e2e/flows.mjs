// Real-use flows and edge cases in a browser for the VIC site: what a visitor actually does (find a suburb on the
// map, open its page, come back), plus broken data, odd input and small screens.
// Needs Playwright and a running server (see smoke.mjs). Run: npm run test:flows (BASE=http://localhost:4400 by default).
let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  console.error('Playwright is not installed: npm i -D playwright && npx playwright install chromium'); process.exit(2);
}
const BASE = process.env.BASE || 'http://localhost:4400';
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
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(BASE) && !routes.__allow404) errors.push(`${r.status()} ${r.url()}`); });
  for (const [pattern, handler] of Object.entries(routes)) if (pattern !== '__allow404') await page.route(pattern, handler);
  await page.goto(`${BASE}${path}`);
  await page.waitForTimeout(2500);
  return { page, errors, close: () => ctx.close() };
}
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const han = (s) => /[一-鿿]/.test(s);
const noErrors = (errors, what) => ok(!errors.length, `${what}: no script errors or failed requests${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
const rec = async (slug) => (await fetch(`${BASE}/suburbs/vic/${slug}.json`)).json();

for (const [w, h, dev] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
  console.log(`Map → suburb page → back (${dev})`);
  const { page, errors, close } = await open('/safety/', { width: w, height: h });
  await page.fill('#q', 'Box Hill'); await page.keyboard.press('Enter'); await page.waitForTimeout(2500);
  ok(new URL(page.url()).searchParams.get('area') === 'Box Hill', 'searching a suburb opens it on the map (address has area=Box Hill)');
  const link = page.locator('a[href="/vic/box-hill/"]').first();
  ok(await link.count() === 1, 'the area panel links to the full suburb page');
  await link.click(); await page.waitForTimeout(3500);
  ok(new URL(page.url()).pathname === '/vic/box-hill/', 'the link opens /vic/box-hill/');
  ok((await page.locator('h1').first().innerText()).includes('Box Hill'), 'the suburb page names the suburb');
  const r = await rec('box-hill');
  const desc = await page.getAttribute('meta[name=description]', 'content');
  ok(desc.includes(`${r.answers.crime.percentile}%`) && desc.includes(String(r.answers.crime.rate)), 'the summary sentence carries the record\'s rate and percentile');
  const embedded = await page.evaluate(() => JSON.parse(document.getElementById('rec').textContent));
  ok(embedded.answers.crime.rate === r.answers.crime.rate && embedded.id === r.id, 'the embedded record matches /suburbs/vic/box-hill.json');
  ok(await noOverflow(page), 'the suburb page does not scroll sideways');
  await page.goBack(); await page.waitForTimeout(2500);
  ok(new URL(page.url()).pathname === '/safety/' && new URL(page.url()).searchParams.get('area') === 'Box Hill', 'Back returns to the map with Box Hill still open');
  noErrors(errors, `map ↔ page (${dev})`);
  await close();
}

console.log('Ranked list opens an area');
{
  const { page, errors, close } = await open('/safety/');
  const first = page.locator('#stats .rk[data-n]').first();
  const name = await first.getAttribute('data-n');
  await first.click(); await page.waitForTimeout(2000);
  ok(new URL(page.url()).searchParams.get('area') === name, `clicking the first ranked suburb (${name}) opens it`);
  ok(await page.locator(`a[href^="/vic/"]`).count() > 0, 'its panel links to a suburb page');
  noErrors(errors, 'ranked list');
  await close();
}

console.log('Suburb pages in Chinese, and the language switch');
{
  const { page, errors, close } = await open('/zh/vic/box-hill/');
  ok(await page.evaluate(() => document.documentElement.lang) === 'zh-Hans', '/zh/vic/box-hill/ is a Chinese page');
  ok(han(await page.title()), 'its title is in Chinese');
  ok(han(await page.getAttribute('meta[name=description]', 'content')), 'its summary sentence is in Chinese');
  const en = page.locator('a[hreflang="en"], nav a[href="/vic/box-hill/"]').first();
  ok(await en.count() === 1, 'the page links to its English twin');
  noErrors(errors, 'Chinese suburb page');
  await close();
}

console.log('Suburbs of each kind');
for (const [slug, check, what] of [
  ['ascot-ballarat', (r) => r.answers.crime.status === 'nodata', 'a town with no crime rate'],
  ['aireys-inlet', (r) => r.answers.bushfire.status === 'in', 'a bushfire prone suburb'],
  ['abbotsford', (r) => r.answers.flood.status === 'in', 'a suburb under a flood overlay'],
  ['attwood', (r) => r.answers.planning.items.some((i) => i.key === 'MAEO' && i.status === 'in'), 'a suburb in the airport noise overlay'],
]) {
  const r = await rec(slug);
  ok(check(r), `${slug} is ${what} in its record`);
  const { page, errors, close } = await open(`/vic/${slug}/`);
  ok((await page.locator('h1').first().innerText()).length > 1, `/vic/${slug}/ renders`);
  noErrors(errors, slug);
  await close();
}

console.log('Broken or missing data');
{
  const { page, errors, close } = await open('/vic/box-hill/', { routes: { '**/suburbs/vic/_rates.json': (r) => r.fulfill({ status: 500, body: 'x' }), '**/suburbs/sources.json': (r) => r.fulfill({ status: 200, body: '{not json' }), __allow404: true } });
  ok((await page.locator('h1').first().innerText()).includes('Box Hill'), 'the suburb page still renders when the shared rank file fails and sources.json is broken');
  ok(!errors.some((e) => !/^\d{3} /.test(e)), 'no uncaught script errors from the broken files');
  await close();
}
{
  const { page, errors, close } = await open('/safety/', { routes: { '**/stats.json': (r) => r.fulfill({ status: 503, body: '' }), __allow404: true } });
  ok(await page.locator('body').isVisible(), 'the map page loads when stats.json is down');
  ok(!errors.some((e) => !/^\d{3} /.test(e)), 'no uncaught script errors without stats.json');
  await close();
}
{
  const res = await fetch(`${BASE}/vic/no-such-suburb/`);
  ok(res.status === 404, 'an unknown suburb address answers 404');
}

console.log('Odd input in the search box');
{
  const { page, errors, close } = await open('/safety/');
  for (const q of ['zzzzqqq', '<img src=x onerror=alert(1)>', '   ', '博士山', 'box hill', 'BOX HILL', "o'connor"]) {
    await page.fill('#q', q); await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  }
  ok(!errors.some((e) => e.startsWith('dialog')), 'a script in the search box never runs');
  noErrors(errors.filter((e) => !e.startsWith('dialog')), 'odd searches');
  ok(await noOverflow(page), 'the map page does not scroll sideways after odd searches');
  await close();
}

for (const [w, h, dev] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
  console.log(`Suburb page tabs (${dev})`);
  const { page, errors, close } = await open('/vic/box-hill/', { width: w, height: h });
  const top = await page.evaluate(() => document.querySelector('.sgrid-b').getBoundingClientRect().top);
  ok(top < h - 90, `the topic buttons start on the first screen (${Math.round(top)}px)`);
  await page.click('.sgrid [data-stab="safety"]'); await page.waitForTimeout(1800);
  const at = await page.evaluate(() => ({ y: document.querySelector('#hist-h').getBoundingClientRect().top, bar: document.querySelector('.stabs').getBoundingClientRect().bottom, stuck: document.querySelector('.stabs.stuck button.on')?.textContent, hash: location.hash }));
  ok(at.y >= at.bar - 2 && at.y < h / 2 && at.stuck === 'Safety' && at.hash === '#safety', `a topic scrolls to its first section, with the bar above it (${Math.round(at.y)}px)`);
  await page.click('.snext button'); await page.waitForTimeout(1800);
  ok(await page.locator('.stabs .on').innerText() === 'Living' && await page.evaluate(() => document.querySelector('#live').getBoundingClientRect().top < innerHeight / 2), 'the button at the end opens the next topic at its top');
  ok(await noOverflow(page), 'no sideways scroll'); noErrors(errors, 'tabs'); await close();
}
// Made-up stations, so the flow does not depend on today's prices or on the API key being set.
const fuelSt = [['a', 'Alpha', 'X', 0, 190.9], ['b', 'Bravo', 'X', 0.02, 180.9], ['c', 'Charlie', 'Y', 0.01, 185.9], ['d', 'Delta', 'X', 0.3, 170.9], ['e', 'Costco Echo', 'Costco', 0.015, null]]
  .map(([id, n, b, dx, U91]) => ({ id, n, b, a: '1 Test St', at: [-37.8198, 145.1245 + dx], p: { ...(U91 ? { U91 } : {}), ...(id === 'c' ? { DSL: 199.9 } : {}) }, u: {}, ...(id === 'e' ? { l: { p: { U91: 169.9 }, u: { U91: '2026-12-30T00:00:00Z' } } } : {}) }));
const fuelRoute = { '**/fuel-vic.json': (r) => r.fulfill({ json: { updated: new Date().toISOString(), stations: fuelSt } }), '**/fuel-history-vic.json': (r) => r.fulfill({ json: { since: '2027-01-01', days: {} } }) };
for (const [w, h, dev] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
  console.log(`Fuel prices (${dev})`);
  const { page, errors, close } = await open('/fuel/', { width: w, height: h, routes: fuelRoute });
  const names = () => page.locator('#fu-list > ol .fu-name').allInnerTexts().then((x) => x.join(','));
  ok(await names() === 'Delta,Bravo,Charlie,Alpha', 'the whole state, cheapest first');
  ok(await page.locator('#fu-within-l').isHidden(), 'no distance filter without a place');
  await page.click('[data-fu-type="DSL"]'); ok(await names() === 'Charlie', 'diesel lists only stations selling it');
  await page.click('[data-fu-type="U91"]'); await page.selectOption('#fu-brand', 'Y'); ok(await names() === 'Charlie', 'brand filter');
  await page.selectOption('#fu-brand', 'Costco'); ok(await names() === '' && /Costco Echo[\s\S]*Last price 169\.9, 30 Dec/.test(await page.innerText('.fu-none')), 'a station without a price is still listed, marked as such');
  await page.waitForTimeout(1500); await page.click('.fu-none .fu-name'); ok(/Last price 169\.9/.test(await page.locator('.maplibregl-popup').innerText()), 'and shown on the map');
  await page.selectOption('#fu-brand', ''); await page.click('#fu-list > ol .fu-name'); ok((await page.locator('.maplibregl-popup').innerText()).includes('170.9'), 'a station name shows it on the map');
  if (w > 900) { await page.waitForTimeout(1200); await page.hover('#fu-list > ol .fu-s.sel'); await page.waitForTimeout(300); ok(await page.evaluate(() => document.querySelector('#link')?.classList.contains('on')), 'hovering a row joins it to its station'); }
  await page.click('[data-fu-view="br"]'); ok(await names() === 'X', 'brand ranking keeps brands with three stations');
  ok(await page.locator('#fu-trend').isHidden(), 'no trend before there are enough days');
  ok((await page.locator('.fu-legal').innerText()).includes('© State of Victoria accessed via the Victorian Government Service Victoria Platform'), 'the required notice is on the page');
  ok(await noOverflow(page), 'no sideways scroll'); noErrors(errors, 'fuel');
  await close();
  const s = await open('/zh/fuel/?s=box-hill', { width: w, height: h, routes: fuelRoute });
  const zn = () => s.page.locator('#fu-list > ol .fu-name').allInnerTexts().then((x) => x.join(','));
  ok(await zn() === 'Bravo,Charlie,Alpha' && (await s.page.innerText('#fu-place')) === 'Box Hill', 'a suburb link lists stations within 5 km of it');
  await s.page.selectOption('#fu-sort', 'km'); ok(await zn() === 'Alpha,Charlie,Bravo', 'nearest first');
  await s.page.fill('#fu-q', '3128'); await s.page.waitForTimeout(1200);
  ok((await s.page.locator('#fu-hits').innerText()).includes('Box Hill'), 'a postcode suggests its suburbs');
  await s.page.fill('#fu-q', 'mildura'); await s.page.waitForTimeout(600); await s.page.keyboard.press('Enter'); await s.page.waitForTimeout(1200);
  ok((await s.page.innerText('#fu-place')) === 'Mildura' && /s=mildura/.test(s.page.url()) && (await zn()).length > 0, 'typing a far suburb goes there and widens until there are stations');
  await s.page.click('[data-fu-clear]'); ok((await zn()).startsWith('Delta'), 'back to the whole state'); noErrors(s.errors, 'fuel near a suburb');
  await s.close();
}
for (const [w, h, dev] of [[1440, 900, 'desktop'], [390, 844, 'phone']]) {
  console.log(`Petrol view of the home map (${dev})`);
  const { page, errors, close } = await open('/safety/', { width: w, height: h, routes: fuelRoute });
  const seg = (m) => page.click(`#modeseg [data-mode="${m}"]`), on = () => page.locator('#modeseg .on').getAttribute('data-mode');
  await page.waitForTimeout(1500); await seg('fuel'); await page.waitForSelector('.rk-fu');
  ok((await page.locator('.rk-fu').first().innerText()).replace(/\s+/g, ' ').includes('Delta') && page.url().includes('c=fuel'), 'stations listed, cheapest first');
  ok(await page.locator('[data-mc]').count() === 0 && await page.locator('#azLink').isHidden(), 'no suburb controls in this view');
  if (w > 900) {
    const on = () => page.evaluate(() => document.querySelector('#link').classList.contains('on'));
    await page.hover('.rk-fu:nth-child(2)'); await page.waitForTimeout(300); ok(await on(), 'hovering a row joins it to its station');
    const end = await page.evaluate(() => { const l = document.querySelector('#link line'); return [+l.getAttribute('x1'), +l.getAttribute('y1')]; });
    await page.mouse.move(end[0] - 12, end[1]); await page.mouse.move(end[0] - 14, end[1]); await page.waitForTimeout(400); ok(await page.locator('.rk-fu.hov').count() === 1 && await on(), 'hovering a station lights its row');
    await page.hover('#modeseg'); await page.waitForTimeout(300); ok(!await on(), 'and the line goes away after');
  }
  ok(await page.locator('#stats .md1, #stats .md2, #stats .md3').count() === 3 && (await page.locator('.rk-fu:has(.md1)').innerText()).includes('Delta'), 'medals for the three cheapest');
  await page.click('.rk-fu'); await page.waitForTimeout(1800);
  ok((await page.locator('.maplibregl-popup').innerText()).includes('170.9'), 'a row shows the station on the map');
  ok(await page.evaluate(() => document.querySelector('.maplibregl-popup-content').getBoundingClientRect().top >= document.querySelector('header').getBoundingClientRect().bottom), 'the header does not cover it');
  await page.click('[data-vfollow="0"]').catch(() => {}); await page.waitForTimeout(500);
  await page.selectOption('#fuBrand', 'X'); await page.waitForTimeout(500);
  ok(await page.locator('.rk-fu').count() === 3 && !(await page.innerText('#stats .rank')).includes('Charlie'), 'the brand filter lists only that brand');
  await page.selectOption('#fuBrand', ''); await page.waitForTimeout(300); ok(await page.locator('#stats > .rank .rk-fu').count() === 4 && (await page.locator('.fu-none').textContent()).includes('Costco Echo'), 'all brands again, with the unpriced station apart');
  await seg('safety'); await page.waitForTimeout(800);
  ok(await on() === 'safety' && await page.locator('[data-mc=""].on').count() === 1 && await page.locator('.maplibregl-popup').count() === 0, 'Suburbs brings the colours back');
  await page.goBack(); await page.waitForTimeout(800); ok(await on() === 'fuel', 'Back returns to petrol');
  await seg('travel'); await page.waitForTimeout(600); await seg('safety'); await page.waitForTimeout(800); ok(await on() === 'safety', 'Where to go, then Suburbs');
  ok(await noOverflow(page), 'no sideways scroll'); noErrors(errors, 'petrol view'); await close();
}
{
  console.log('Petrol price trend');
  const days = Object.fromEntries([...Array(120)].map((_, i) => [new Date(Date.now() - (119 - i) * 864e5).toISOString().slice(0, 10), { U91: [170, 200 - i / 10, 4] }]));
  const routes = { ...fuelRoute, '**/fuel-history-vic.json': (r) => r.fulfill({ json: { since: Object.keys(days)[0], days } }) };
  for (const width of [1440, 390]) {
    const { page, errors, close } = await open('/fuel/', { width, height: 844, routes });
    ok(/week ago\s*0\.7c cheaper[\s\S]*month ago\s*3\.0c cheaper/.test(await page.innerText('#fu-chg')), 'against a week and a month ago');
    const pts = () => page.locator('#fu-trend .hit').count(), a = await pts(); await page.click('[data-fu-rng="90"]'); ok(a === 31 && await pts() === 91 && await page.locator('[data-fu-rng]').count() === 3, 'one month first, longer on request');
    ok(await noOverflow(page), 'no sideways scroll'); noErrors(errors, 'trend'); await close();
  }
  const m = await open('/safety/?c=fuel', { routes }); await m.page.waitForSelector('.fu-chl'); ok((await m.page.innerText('.fu-chl')).includes('3.0c cheaper'), 'the map view says it too'); noErrors(m.errors, 'trend on the map'); await m.close();
}
{
  const { page, errors, close } = await open('/fuel/', { routes: { '**/fuel-vic.json': (r) => r.fulfill({ status: 404, body: '' }), '**/fuel-history-vic.json': (r) => r.fulfill({ status: 404, body: '' }), __allow404: true } });
  ok(/not available yet/.test(await page.innerText('#fu-stamp')) && await page.locator('.fu-tools').isHidden(), 'with no prices the page says so'); noErrors(errors, 'fuel without data');
  await close();
}

console.log('Sitemap and A–Z');
{
  const sm = await (await fetch(`${BASE}/sitemap.xml`)).text();
  ok(/<urlset/.test(sm), 'sitemap.xml is served');
  const { page, errors, close } = await open('/vic/');
  const n = await page.locator('a[href^="/vic/"]').count();
  ok(n > 2000, `the A–Z page lists every suburb (${n} links)`);
  noErrors(errors, 'A–Z');
  await close();
}

await browser.close();
console.log(problems ? `${problems} problem(s)` : 'All flows fine');
process.exit(problems ? 1 : 0);
