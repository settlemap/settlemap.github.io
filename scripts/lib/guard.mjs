// Count guard for the fetch scripts: a run that reads far less than usual (one page of many, a state missing, an
// empty feed) stops before writing, so the last good file stays on the site and the job is logged as failed.
export function atLeast(what, n, min) {
  if (n < min) throw new Error(`${what}: only ${n}, expected at least ${min}; previous file kept`);
}
