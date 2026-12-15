# Residents' answers (Cloudflare Worker + D1)

Stores the six questions and the aircraft noise question from suburb pages, and serves the counts back.
Free tier: D1 allows 5 million reads and 100,000 writes a day; Workers 100,000 requests a day.

What is stored: the suburb, the chosen answers, how long the person has lived there, the time, and a salted
hash of their IP address (to keep one set of answers per person per suburb and at most 5 sends a day).
No names, emails, IP addresses or free text. Results show only once a suburb has 10 answers.

Live at https://settlemap-feedback.settlemap.workers.dev (account subdomain `settlemap`; the old one named after a personal account must not be used).

## Setup (once)

1. `cd ops/feedback`
2. `npx wrangler d1 create settlemap-feedback` and put the id it prints into `wrangler.toml`.
3. `npx wrangler d1 execute settlemap-feedback --remote --file schema.sql`
4. `npx wrangler secret put SALT` and `npx wrangler secret put ADMIN_TOKEN` (long random strings; never commit them).
5. `npx wrangler deploy`, then put the Worker's address in `FEEDBACK` in `public/suburb/page.js` and add it to
   `connect-src` in `public/suburb/template.html`.

## Local test

`.dev.vars` (gitignored) holds local SALT and ADMIN_TOKEN. Then:
`npx wrangler d1 execute settlemap-feedback --local --file schema.sql` and `npx wrangler dev --local --port 8799`.
