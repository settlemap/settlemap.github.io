// Cloudflare Worker + D1: residents' reports for suburb pages (see scripts/lib/feedback.mjs for the rules).
//   POST /report            store one report (fixed choices; an optional note waits for review)
//   GET  /summary?suburb=   counts per question once a suburb has 5 reports, and reviewed notes
//   GET  /admin             review page for notes; its API needs the ADMIN_TOKEN secret
// Secrets (never in the repo): SALT and ADMIN_TOKEN, set with `npx wrangler secret put`.
// Setup: see ops/feedback/README.md.
import { clean, summarise, TOPICS } from '../../scripts/lib/feedback.mjs';

const SITE = 'https://settlemap.github.io';
const ORIGINS = [/^https:\/\/settlemap\.github\.io$/, /^https:\/\/safemapaustralia\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
// Per person per day, counted in suburbs answered (the aircraft-noise answer rides along with its suburb's).
const PER_DAY = 10, WINDOW_DAYS = 365;
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...h } });
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

// A suburb is real if the site publishes its page data; answers are cached so this costs one fetch per suburb a day.
async function realSuburb(slug) {
  if (!/^vic\/[a-z0-9-]{2,60}$/.test(slug)) return false;
  const r = await fetch(`${SITE}/suburbs/${slug}.json`, { method: 'HEAD', cf: { cacheTtl: 86400, cacheEverything: true } });
  return r.ok;
}

async function report(req, env) {
  const b = await req.json().catch(() => null);
  const ok = b && typeof b.suburb === 'string' && await realSuburb(b.suburb);
  const r = clean(b, { has: () => ok });
  if (r.error) return json({ error: r.error }, 400);
  const who = await sha(`${env.SALT}|${req.headers.get('cf-connecting-ip') || ''}`), now = new Date().toISOString();
  const day = new Date(Date.now() - 864e5).toISOString(), year = new Date(Date.now() - WINDOW_DAYS * 864e5).toISOString();
  const { n } = await env.DB.prepare('SELECT COUNT(DISTINCT suburb) n FROM reports WHERE who = ? AND at > ? AND suburb <> ?').bind(who, day, r.suburb).first();
  if (n >= PER_DAY) return json({ error: 'limit' }, 429);
  // One voice per person per suburb and topic: a second report replaces the first.
  await env.DB.prepare('DELETE FROM reports WHERE who = ? AND suburb = ? AND topic = ? AND at > ?').bind(who, r.suburb, r.topic, year).run();
  await env.DB.prepare('INSERT INTO reports (at, suburb, topic, answers, years, note, note_state, who) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(now, r.suburb, r.topic, JSON.stringify(r.answers), r.years, r.note, r.note ? 'pending' : 'none', who).run();
  return json({ ok: true, note: r.note ? 'pending' : 'none' });
}

async function summary(url, env) {
  const suburb = url.searchParams.get('suburb') || '';
  if (!/^vic\/[a-z0-9-]{2,60}$/.test(suburb)) return json({ error: 'suburb' }, 400);
  const year = new Date(Date.now() - WINDOW_DAYS * 864e5).toISOString(), out = {};
  for (const topic of Object.keys(TOPICS)) {
    const { results } = await env.DB.prepare('SELECT answers, note, note_state, at FROM reports WHERE suburb = ? AND topic = ? AND at > ? ORDER BY at DESC').bind(suburb, topic, year).all();
    const s = summarise(results.map((x) => ({ answers: JSON.parse(x.answers) })));
    if (s) out[topic] = { ...s, notes: s.hidden ? [] : results.filter((x) => x.note_state === 'shown').slice(0, 5).map((x) => ({ at: new Date(x.at).toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' }), note: x.note })) };
  }
  return json({ suburb, since: year.slice(0, 10), topics: out }, 200, { 'cache-control': 'public, max-age=300' });
}

async function admin(req, url, env) {
  if (url.pathname === '/admin') return new Response(ADMIN_PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' } });
  const tok = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!env.ADMIN_TOKEN || tok.length < 20 || tok !== env.ADMIN_TOKEN) return json({ error: 'auth' }, 401);
  if (url.pathname === '/admin/pending') {
    const { results } = await env.DB.prepare("SELECT id, at, suburb, topic, answers, note FROM reports WHERE note_state = 'pending' ORDER BY at LIMIT 50").all();
    return json(results);
  }
  if (url.pathname === '/admin/review' && req.method === 'POST') {
    const { id, show } = await req.json();
    await env.DB.prepare("UPDATE reports SET note_state = ? WHERE id = ? AND note_state = 'pending'").bind(show ? 'shown' : 'hidden', id).run();
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('origin') || '';
    const cors = ORIGINS.some((r) => r.test(origin)) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', vary: 'origin' } : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST' } });
    let res;
    if (url.pathname === '/report' && req.method === 'POST') res = cors['access-control-allow-origin'] ? await report(req, env) : json({ error: 'origin' }, 403);
    else if (url.pathname === '/summary' && req.method === 'GET') res = await summary(url, env);
    else if (url.pathname.startsWith('/admin')) return admin(req, url, env);
    else res = json({ error: 'not found' }, 404);
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  },
};

const ADMIN_PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Review notes</title>
<style>body{font:16px system-ui;max-width:720px;margin:24px auto;padding:0 16px}li{margin:0 0 16px;padding:12px;border:1px solid #ccc;border-radius:8px}button{margin-right:8px}</style>
<h1>Notes waiting for review</h1><p><input id="t" type="password" placeholder="Admin token" size="40"> <button id="go">Load</button></p><ol id="l"></ol>
<script>
const t=document.getElementById('t');t.value=sessionStorage.t||'';
const h=()=>({authorization:'Bearer '+t.value,'content-type':'application/json'});
const esc=(s)=>String(s).replace(/[&<>"]/g,(c)=>'&#'+c.charCodeAt(0)+';');
async function load(){sessionStorage.t=t.value;const r=await fetch('/admin/pending',{headers:h()});if(!r.ok){l.textContent='Wrong token';return}
l.innerHTML=(await r.json()).map((x)=>'<li><b>'+esc(x.suburb)+' · '+esc(x.topic)+'</b> '+esc(x.at.slice(0,10))+'<p>'+esc(x.note)+'</p><button data-id="'+x.id+'" data-s="1">Show</button><button data-id="'+x.id+'" data-s="0">Hide</button></li>').join('')||'<p>Nothing waiting.</p>'}
document.getElementById('go').onclick=load;
l.onclick=async(e)=>{const b=e.target.closest('button');if(!b)return;await fetch('/admin/review',{method:'POST',headers:h(),body:JSON.stringify({id:+b.dataset.id,show:b.dataset.s==='1'})});load()};
</script>`;
