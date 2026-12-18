/**
 * Copies the /city/ files that recorded visits fetched (scripts/load/first-visit.mjs) from the
 * live site into a local folder, unpacked, so a local container can serve them for
 * scripts/load/replay.mjs. Read-only, one request per file, files already there are skipped.
 *
 *   node scripts/load/fetch-city.mjs https://urbaneclipse.oratio.co /tmp/ue/city /tmp/ue/phone.json [/tmp/ue/desktop.json]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [origin, dir, ...visits] = process.argv.slice(2);
const urls = new Set();
for (const file of visits) for (const u of JSON.parse(readFileSync(file, 'utf8')).urls) if (u.url.startsWith('/city/')) urls.add(u.url);
let fetched = 0, bytes = 0;
for (const url of urls) {
  const path = join(dir, url.split('?')[0].slice('/city/'.length));
  if (existsSync(path)) continue;
  const response = await fetch(`${origin}${url}`, { headers: { 'accept-encoding': 'identity' } });
  if (!response.ok) { console.error(`${response.status} ${url}`); continue; }
  const body = Buffer.from(await response.arrayBuffer());
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
  fetched++;
  bytes += body.length;
}
console.log(`${urls.size} files, ${fetched} fetched, ${(bytes / 1e6).toFixed(1)} MB`);
