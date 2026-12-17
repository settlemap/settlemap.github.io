// Cloudflare Worker that starts the "Update and deploy" workflow on a timer.
// GitHub's own schedule for this repo does not fire, so this asks GitHub to run the workflow
// (workflow_dispatch) every 15 minutes instead. Only the timer calls it; it has no public URL.
// Secret GH_TOKEN: a fine-grained token for this one repository with "Actions: read and write".

const REPO = 'settlemap/settlemap.github.io';
const WORKFLOW = 'pages.yml';

export default {
  async scheduled(_event, env) {
    const api = (path, init = {}) => fetch(`https://api.github.com/repos/${REPO}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'safemap-trigger', 'x-github-api-version': '2022-11-28', ...init.headers },
    });
    // Skip when a run is already queued or running: runs share one concurrency group and would only stack up.
    const busy = await api(`/actions/workflows/${WORKFLOW}/runs?per_page=5`).then((r) => r.json()).catch(() => null);
    if (busy?.workflow_runs?.some((r) => r.status === 'queued' || r.status === 'in_progress')) return;
    const res = await api(`/actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main' }) });
    if (res.status !== 204) throw new Error(`dispatch failed: HTTP ${res.status} ${await res.text()}`); // shows in the Worker's logs
  },
};
