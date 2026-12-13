// PTV stops for the suburb pages: downloads PTV's GTFS Schedule (data.vic / opendata.transport.vic.gov.au, CC BY 4.0,
// about 300 MB), keeps only stop names and positions per mode, and writes data/transport-vic.json { train, tram, bus }.
// Set GTFS_ZIP to use a file already on disk. Monthly: stops change rarely.
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseStops, MODE } from './lib/transport.mjs';

const UA = { 'User-Agent': 'SettleMap/1.0 (+https://safemapaustralia.github.io)' };
const dir = await mkdtemp(join(tmpdir(), 'gtfs-'));
try {
  let zip = process.env.GTFS_ZIP;
  if (!zip) {
    const pkg = (await (await fetch('https://discover.data.vic.gov.au/api/3/action/package_show?id=gtfs-schedule', { headers: UA })).json()).result;
    const res = await fetch(pkg.resources[0].url, { headers: UA, signal: AbortSignal.timeout(900e3) });
    if (!res.ok) throw new Error(`gtfs ${res.status}`);
    zip = join(dir, 'gtfs.zip');
    await pipeline(Readable.fromWeb(res.body), createWriteStream(zip));
  }
  const out = { train: [], tram: [], bus: [] };
  for (const [m, kind] of Object.entries(MODE)) {
    const inner = join(dir, `${m}.zip`);
    execFileSync('sh', ['-c', `unzip -p "$1" "$2/google_transit.zip" > "$3"`, 'sh', zip, m, inner]);
    out[kind].push(...parseStops(execFileSync('unzip', ['-p', inner, 'stops.txt'], { maxBuffer: 1 << 28 }).toString(), kind));
  }
  // Metro and regional trains share station names: keep one each.
  out.train = [...new Map(out.train.map((s) => [s[0], s])).values()];
  if (out.train.length < 150 || out.bus.length < 10000) throw new Error(`too few stops: ${out.train.length} train, ${out.bus.length} bus`);
  await writeFile(new URL('../data/transport-vic.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString(), ...out }));
  console.log(`transport: ${out.train.length} stations, ${out.tram.length} tram stops, ${out.bus.length} bus stops`);
} finally { await rm(dir, { recursive: true, force: true }); }
