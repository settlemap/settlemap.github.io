// The local server and the GitHub Pages build serve the same paths: every section opens directly,
// static files have the right types, nothing outside public/ and data/ can be read, and each built
// page carries its own title, description and share tags for link previews and search.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url).pathname;
const SECTIONS = ['news', 'live', 'roads', 'transit', 'safety', 'schools', 'sources', 'about'];
const PORT = 4499;
let server;

beforeAll(async () => {
  server = spawn(process.execPath, ['server.mjs'], { cwd: root, env: { ...process.env, PORT: String(PORT), REFRESH: '' }, stdio: 'pipe' });
  await new Promise((ok, fail) => { server.stdout.on('data', (d) => String(d).includes('localhost') && ok()); setTimeout(() => fail(new Error('server did not start')), 5000); });
});
afterAll(() => server?.kill());
const get = (p) => fetch(`http://localhost:${PORT}${p}`);

describe('server', () => {
  it.each(['/', ...SECTIONS.map((s) => `/${s}`), '/about/'])('%s opens the app', async (p) => {
    const r = await get(p);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toMatch(/text\/html/);
  });
  it.each([['/logo.svg', 'image/svg+xml'], ['/icon-192.png', 'image/png'], ['/manifest.webmanifest', 'application/manifest+json'], ['/app.js', 'text/javascript'], ['/lib/labels.js', 'text/javascript']])('%s is %s', async (p, type) => {
    const r = await get(p);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe(type);
  });
  it('does not serve files outside public/ and data/', async () => {
    for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fserver.mjs']) expect((await get(p)).status).toBe(404);
  });
  it('answers 304 when the file has not changed', async () => {
    const r = await get('/style.css');
    expect((await get('/style.css', { headers: { 'If-None-Match': r.headers.get('etag') } })).status).toBe(200);
    const again = await fetch(`http://localhost:${PORT}/style.css`, { headers: { 'If-None-Match': r.headers.get('etag') } });
    expect(again.status).toBe(304);
  });
});

describe('build', () => {
  beforeAll(() => execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, env: { ...process.env, SITE_URL: 'https://example.test' } }), 60000); // the build copies thousands of files
  const page = (p) => readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
  it.each(['', ...SECTIONS])('/%s has its own title, description, canonical and share tags', (s) => {
    const html = page(s ? `${s}/index.html` : 'index.html');
    const desc = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    expect(desc?.length).toBeGreaterThan(50);
    expect(desc.length).toBeLessThan(300);
    expect(html).toContain(`<link rel="canonical" href="https://example.test/${s}${s ? '/' : ''}">`);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    expect(ld['@graph'].map((x) => x['@type'])).toContain('WebSite');
    expect(html).toContain('<meta property="og:image" content="https://example.test/og.png">');
    expect(html.match(/<title>/g)).toHaveLength(1);
  });
  it('titles differ per section', () => {
    const titles = SECTIONS.map((s) => page(`${s}/index.html`).match(/<title>([^<]+)/)[1]);
    expect(new Set(titles).size).toBe(SECTIONS.length);
  });
  // VIC 1.0 lists only the sections with VIC content; the others stay reachable but unlisted.
  const LISTED = ['safety', 'sources', 'about'];
  it('writes robots.txt and a sitemap with the listed sections only', () => {
    expect(page('robots.txt')).toContain('Sitemap: https://example.test/sitemap.xml');
    for (const s of LISTED) expect(page('sitemap.xml')).toContain(`https://example.test/${s}/<`);
    expect(page('sitemap.xml')).not.toContain('https://example.test/news/<');
  });
  it('robots.txt blocks AI training crawlers and lets search crawlers in', () => {
    const r = page('robots.txt');
    const block = r.split('\n\n')[0];
    for (const b of ['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot']) expect(block).toContain(`User-agent: ${b}`);
    expect(block).toContain('Disallow: /');
    expect(block).not.toMatch(/Googlebot|Bingbot|OAI-SearchBot|PerplexityBot/);
    expect(r).toMatch(/User-agent: \*\nAllow: \//);
  });
  it.each(['', ...SECTIONS])('/zh/%s is the Chinese page with hreflang twins', (s) => {
    const html = page(`zh/${s ? s + '/' : ''}index.html`);
    expect(html).toContain('<html lang="zh-Hans"');
    expect(html).toContain(`<link rel="canonical" href="https://example.test/zh/${s}${s ? '/' : ''}">`);
    expect(html).toContain(`hreflang="en" href="https://example.test/${s}${s ? '/' : ''}"`);
    expect(html).toMatch(/<title>[^<]*[一-鿿]/);
  });
  it('writes llms.txt with the listed sections only', () => {
    expect(page('llms.txt')).toContain('https://example.test/safety/');
    expect(page('llms.txt')).not.toContain('https://example.test/news/');
  });
  it('ships the icons, the share image and a 404 page', () => {
    for (const f of ['og.png', 'favicon.svg', 'apple-touch-icon.png', '404.html', '.nojekyll']) expect(() => page(f)).not.toThrow();
  });
});
