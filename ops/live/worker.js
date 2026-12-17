// Cloudflare Worker: live train and tram state for the site, from Transport Victoria's GTFS Realtime feeds
// (CC BY 4.0). The key stays here as the secret TRANSPORT_VIC_KEY; browsers call GET /transit.
// Each answer is cached for 60 seconds, so however many people look, Transport Victoria sees at most four
// requests a minute from each Cloudflare location (its limit is 20–24 a minute).
// Deploy: cd ops/live && npx wrangler secret put TRANSPORT_VIC_KEY && npx wrangler deploy
import GtfsRt from 'gtfs-realtime-bindings';
import names from './rid.json';
import { lineDelays, liveAlerts } from '../../scripts/lib/live-transit.mjs';

const FEED = 'https://api.opendata.transport.vic.gov.au/opendata/public-transport/gtfs/realtime/v1';
const ORIGINS = [/^https:\/\/settlemap\.github\.io$/, /^https:\/\/safemapaustralia\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
const TTL = 60;

async function feed(path, key) {
  const res = await fetch(`${FEED}/${path}`, { headers: { KeyID: key } });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return GtfsRt.transit_realtime.FeedMessage.decode(new Uint8Array(await res.arrayBuffer())).entity;
}

async function build(key) {
  const [mt, tt, ma, ta] = await Promise.all(['metro/trip-updates', 'tram/trip-updates', 'metro/service-alerts', 'tram/service-alerts'].map((p) => feed(p, key)));
  const now = Math.floor(Date.now() / 1000);
  return { at: new Date().toISOString(), lines: { ...lineDelays(mt, 'train', names), ...lineDelays(tt, 'tram', names) }, alerts: [...liveAlerts(ma, now, names), ...liveAlerts(ta, now, names)] };
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), origin = req.headers.get('origin') || '';
    const cors = ORIGINS.some((r) => r.test(origin)) ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET' } });
    if (req.method !== 'GET' || url.pathname !== '/transit') return new Response('Not found', { status: 404 });
    const cacheKey = new Request(`${url.origin}/transit`), cache = caches.default;
    let res = await cache.match(cacheKey);
    if (!res) {
      try {
        res = new Response(JSON.stringify(await build(env.TRANSPORT_VIC_KEY)), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${TTL}` } });
        ctx.waitUntil(cache.put(cacheKey, res.clone()));
      } catch (e) {
        return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: { 'content-type': 'application/json', ...cors } });
      }
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
};
