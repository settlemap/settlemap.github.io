// Copies today's files into a checkout of the data-archive branch (path in argv[2]), as archivePlan says.
// The workflow then commits and pushes that branch. Prints how many files it copied.
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { archivePlan } from './lib/archive-plan.mjs';

const dest = process.argv[2];
if (!dest) throw new Error('usage: node scripts/archive.mjs <archive checkout>');
const data = new URL('../data/', import.meta.url).pathname;
const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [relative(dest, p)]; }) : []);
const have = new Set(['records', 'monthly'].flatMap((d) => walk(join(dest, d))));
const present = new Set(existsSync(data) ? readdirSync(data) : []);
const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' });
const plan = archivePlan({ have, present, day });
for (const [from, to] of plan) { mkdirSync(dirname(join(dest, to)), { recursive: true }); copyFileSync(join(data, from), join(dest, to)); }
console.log(`archive: ${plan.length} file(s) for ${day}`);
