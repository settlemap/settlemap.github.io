// What changed in each version and notes from the person who makes the site, from content/updates.json.
// /updates/ and /notes/ are pages of the About section on the map (public/app.js renderAboutSub), which reads
// /updates.json; the newest note also pops up once on the home page (public/lib/theme.js).
import { readFileSync } from 'node:fs';

export const readUpdates = () => JSON.parse(readFileSync(new URL('../content/updates.json', import.meta.url), 'utf8'));
