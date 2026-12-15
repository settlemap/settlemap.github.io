// Daily check that the live site's data is fresh (.github/workflows/health.yml). Reads each file from SITE_URL;
// when some are stale it opens (or updates) one GitHub issue labelled data-health, and closes it once all are
// fresh again. Without GITHUB_TOKEN it only prints the result.
import { problems, LIMITS } from './lib/freshness.mjs';

const SITE = (process.env.SITE_URL || 'https://safemapaustralia.github.io').replace(/\/$/, '');
const results = {};
for (const f of Object.keys(LIMITS)) {
  try {
    const r = await fetch(`${SITE}/${f}`, { signal: AbortSignal.timeout(60e3) });
    if (!r.ok) { results[f] = { error: `HTTP ${r.status}` }; continue; }
    const d = await r.json();
    results[f] = { updated: d.updated || d.generated || null };
  } catch (e) { results[f] = { error: e.name === 'SyntaxError' ? 'not valid JSON' : e.message }; }
}
const bad = problems(results);
console.log(bad.length ? bad.map((p) => `${p.file}: ${p.why}`).join('\n') : 'health: all data fresh');

const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo } = process.env;
if (token && repo) {
  const api = (path, init = {}) => fetch(`https://api.github.com/repos/${repo}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } })
    .then(async (r) => { if (!r.ok) throw new Error(`GitHub ${r.status} on ${path}`); return r.json(); });
  const [open] = await api('/issues?state=open&labels=data-health&per_page=1');
  if (bad.length) {
    const body = `The daily check found data that is out of date or missing on ${SITE}:\n\n${bad.map((p) => `- \`${p.file}\`: ${p.why}`).join('\n')}\n\nSee docs/data-sources.md "When a source fails". This issue closes itself once everything is fresh.`;
    if (open) await api(`/issues/${open.number}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
    else await api('/issues', { method: 'POST', body: JSON.stringify({ title: 'Data health: some data is out of date', body, labels: ['data-health'] }) });
  } else if (open) {
    await api(`/issues/${open.number}/comments`, { method: 'POST', body: JSON.stringify({ body: 'All data is fresh again.' }) });
    await api(`/issues/${open.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed' }) });
  }
}
