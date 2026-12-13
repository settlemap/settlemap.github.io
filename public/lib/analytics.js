// Anonymous visit counts with GoatCounter (no cookies, nothing about the visitor), the same way
// PickMySubjects does it. /count.js (a pinned copy of GoatCounter's script) sets window.goatcounter
// and is told not to count on load; this module counts pages itself:
// - nothing is counted until the visitor's first real tap, click, key or wheel, so crawlers that run
//   JavaScript (they load pages but rarely send input) stay out of the numbers;
// - browsers that are driven by a program or say they are a crawler are never counted;
// - only the path is sent, never a query string or #fragment.
// Off the real site (localhost, tests) count.js skips the hit, so every call here is a quiet no-op.

const counter = () => (typeof window !== 'undefined' && typeof window.goatcounter?.count === 'function' ? window.goatcounter.count : undefined);

// Crawlers, AI agents and test browsers that say what they are. GoatCounter drops many known bots
// on its side too; these are the ones that run JavaScript.
const AUTOMATED = /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|gptbot|chatgpt|oai-searchbot|claude|anthropic|perplexity|bytespider|amazonbot|applebot|google-(inspectiontool|extended|read-aloud)|bingpreview|yandex|baiduspider|petalbot|semrush|ahrefs|mj12|dotbot|facebookexternalhit|playwright|puppeteer|phantom|selenium|cypress/i;
const UTC_ZONES = new Set(['UTC', 'Etc/UTC', 'Etc/GMT', 'GMT', 'Etc/Universal', 'Universal', 'Etc/Zulu', 'Zulu']);
let zoneCache;
const zone = () => { if (zoneCache === undefined) { try { zoneCache = Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { zoneCache = null; } } return zoneCache || undefined; };

/** True for a browser that is driven by a program or says it is a crawler: never counted. */
export function looksAutomated(nav = typeof navigator === 'undefined' ? undefined : navigator,
  win = typeof window === 'undefined' ? undefined : window, timeZone = zone(),
  hasChromeObject = typeof window === 'undefined' ? undefined : typeof window.chrome === 'object') {
  if (!nav) return false;
  const ua = nav.userAgent || '';
  // Desktop Chromium always has window.chrome; scripted browsers pretending to be one often don't.
  if (hasChromeObject === false && /Chrome\//.test(ua) && /Windows NT|Macintosh|X11/.test(ua) && !/Android|Mobile/.test(ua)) return true;
  // Data-centre machines run on UTC; people's computers are set to where they live.
  if (timeZone && UTC_ZONES.has(timeZone)) return true;
  if (nav.webdriver === true) return true;
  if (AUTOMATED.test(ua)) return true;
  if (win && win.outerWidth === 0 && win.outerHeight === 0) return true; // headless: no window around the page
  if (Array.isArray(nav.languages) && nav.languages.length === 0) return true;
  return false;
}

const SKIP_KEY = 'skipgc'; // the same flag count.js checks
/** Opening the site with #toggle-goatcounter turns counting off in this browser, or back on: 'off', 'on' or false. */
export function optOutToggle() {
  if (typeof location === 'undefined' || location.hash !== '#toggle-goatcounter') return false;
  let now = 'off';
  try { if (localStorage.getItem(SKIP_KEY) === 't') { localStorage.removeItem(SKIP_KEY); now = 'on'; } else localStorage.setItem(SKIP_KEY, 't'); } catch {}
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch {}
  return now;
}

// In-app browsers send no referrer; their user agent names the app.
const APPS = [['wechat', /MicroMessenger/i], ['xiaohongshu', /xhsdiscover|XiaoHongShu/i], ['weibo', /Weibo/i],
  ['douyin', /aweme|BytedanceWebview/i], ['qq', /\bQQ\//], ['facebook', /FBAN|FBAV/], ['instagram', /Instagram/], ['line', /\bLine\//]];
const LANDING_SEARCH = typeof location === 'undefined' ? '' : location.search;
/** Where a visit with no referrer came from: a short ?ref= tag, else the in-app browser, else 'direct'. */
export function referrerFallback(referrer = typeof document === 'undefined' ? '' : document.referrer,
  ua = typeof navigator === 'undefined' ? '' : navigator.userAgent, search = LANDING_SEARCH) {
  if (referrer) return undefined;
  const q = new URLSearchParams(search);
  const tag = (q.get('ref') || q.get('utm_source') || '').trim().toLowerCase();
  if (/^[a-z0-9._-]{1,30}$/.test(tag)) return tag;
  return APPS.find(([, re]) => re.test(ua))?.[0] || 'direct';
}

/** Calls f once, on the visitor's first real input (not one a script made up, not on a hidden tab). */
export function onFirstInput(f) {
  if (typeof window === 'undefined') return;
  const types = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  const done = (e) => {
    if (e && (e.isTrusted === false || (e.type === 'pointerdown' && e.pointerType === ''))) return;
    if (document.visibilityState === 'hidden') return;
    for (const t of types) removeEventListener(t, done);
    try { f(); } catch {}
  };
  for (const t of types) addEventListener(t, done, { passive: true });
}

let real = false, pending = null, counted = 0, lastPath = null, watching = false;
function send(path, title) {
  const first = counted++ === 0;
  counter()?.({ path, title, referrer: first ? referrerFallback() : 'in-site' });
}
/** Count a page view: the path only. Held until the first real input, then sent. */
export function countPage(pathname, title) {
  const path = (pathname || '/').split(/[?#]/)[0] || '/';
  if (path === lastPath || looksAutomated()) return;
  lastPath = path;
  if (real) { send(path, title); return; }
  pending = { path, title };
  if (watching) return;
  watching = true;
  onFirstInput(() => { real = true; if (pending) send(pending.path, pending.title); pending = null; });
}
