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
