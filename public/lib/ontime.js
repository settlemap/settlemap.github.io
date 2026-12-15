// /ontime/ table logic, kept pure for tests: which lines are ready to show, their names, and the sort orders.
// A line is shown, and ranked, only with enough counted: a handful of trips would rank a quiet route unfairly.
export const READY = { days: 7, n: 100 };
export const ready = (x) => !!x && x.days >= READY.days && x.n >= READY.n;

/** 'train:Upfield' -> { mode: 'train', id: 'Upfield' }. */
export const parse = (key) => { const i = key.indexOf(':'); return { mode: key.slice(0, i), id: key.slice(i + 1) }; };

/** lines -> { rows: [{ key, mode, id, ...x }], waiting } for one mode and search text; sorted by `by`. */
export function table(lines, mode, q = '', by = 'worst') {
  const all = Object.entries(lines || {}).map(([key, x]) => ({ key, ...parse(key), ...x })).filter((r) => r.mode === mode);
  const t = q.trim().toLowerCase();
  const hit = all.filter((r) => !t || r.id.toLowerCase().includes(t));
  const rows = hit.filter(ready), waiting = hit.length - rows.length;
  const name = (a, b) => a.id.localeCompare(b.id, 'en', { numeric: true });
  // Ties break on trips counted (more counted first), then name, so the order never depends on file order.
  const tie = (a, b) => b.n - a.n || name(a, b);
  const amOn = (r) => r.bands?.am?.on ?? 101;
  const sorts = { worst: (a, b) => a.on - b.on || tie(a, b), best: (a, b) => b.on - a.on || tie(a, b), am: (a, b) => amOn(a) - amOn(b) || tie(a, b), name };
  return { rows: rows.sort(sorts[by] || sorts.worst), waiting };
}

/** On-time share -> 'good' (90+), 'ok' (80–89) or 'bad', the same cut as the My place tags. */
export const grade = (on) => (on >= 90 ? 'good' : on >= 80 ? 'ok' : 'bad');
