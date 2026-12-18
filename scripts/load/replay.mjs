/**
 * Load test for a LOCAL copy of the container: replays the request list of a recorded cold
 * first visit (scripts/load/first-visit.mjs) as many visitors at once, and reports finished
 * visits per minute, bytes per second and request latency. The numbers behind
 * docs/capacity-2026-12.md.
 *
 *   docker run -d --rm --name ue-load --cpus=4 -p 18080:80 \
 *     -v <dir with the city files>:/usr/share/nginx/html/city:ro <image>
 *   node scripts/load/replay.mjs http://127.0.0.1:18080 first-visit-phone.json \
 *     [--visitors=40] [--seconds=60] [--procs=4] [--conns=6]
 *
 * Never point this at the live site: it is a load test.
 *
 * Each visitor fetches the visit's same-origin URLs in the recorded order, home first, with
 * `--conns` requests in flight (a browser's six connections per host), and starts the next
 * visit as soon as one ends. Requests ask for gzip like a browser; bodies are counted, not
 * decompressed. `--procs` spreads the visitors over several Node processes so the client is
 * not the limit.
 */
import http from 'node:http';
import { fork } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const flag = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=') ?? d;
const base = args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:18080';
if (/oratio\.co|sslip\.io/.test(base)) throw new Error('replay.mjs is a load test: run it against a local container only');
const visitFile = args.find((a) => a.endsWith('.json'));
const visitors = Number(flag('visitors', 40));
const seconds = Number(flag('seconds', 60));
const procs = Number(flag('procs', 4));
const conns = Number(flag('conns', 6));

if (process.env.REPLAY_CHILD) {
  const { urls } = JSON.parse(readFileSync(visitFile, 'utf8'));
  // Only what a cold visit really downloads: skip requests the browser answered from its own
  // cache (wire 0 on the second page), keep the ones the server answered.
  const list = urls.filter((u) => u.wire > 0).map((u) => u.url);
  const mine = Number(process.env.REPLAY_VISITORS);
  const agent = new http.Agent({ keepAlive: true, maxSockets: mine * conns });
  const target = new URL(base);
  const lat = [];
  let bytes = 0, done = 0, errors = 0, reqs = 0;
  const end = Date.now() + seconds * 1000;
  const get = (path) =>
    new Promise((resolve) => {
      const t = performance.now();
      const req = http.get({ host: target.hostname, port: target.port, path, agent, headers: { 'accept-encoding': 'gzip' } }, (res) => {
        res.on('data', (c) => (bytes += c.length));
        res.on('end', () => {
          if (res.statusCode >= 400) errors++;
          reqs++;
          lat.push(performance.now() - t);
          resolve();
        });
      });
      req.on('error', () => { errors++; resolve(); });
    });
  const visit = async () => {
    let i = 0;
    const lane = async () => { while (i < list.length && Date.now() < end) await get(list[i++]); };
    await Promise.all(Array.from({ length: conns }, lane));
    return i >= list.length;
  };
  const visitTimes = [];
  const runner = async () => {
    while (Date.now() < end) {
      const t = performance.now();
      if (await visit()) { done++; visitTimes.push(performance.now() - t); }
    }
  };
  await Promise.all(Array.from({ length: mine }, runner));
  process.send({ bytes, done, errors, reqs, lat, visitTimes }, () => process.exit(0));
  await new Promise(() => {}); // wait for the send to flush; exit happens in its callback
}

const per = Array.from({ length: procs }, (_, k) => Math.floor(visitors / procs) + (k < visitors % procs ? 1 : 0)).filter(Boolean);
const t0 = Date.now();
const parts = await Promise.all(
  per.map((n) => new Promise((resolve) => {
    const child = fork(fileURLToPath(import.meta.url), process.argv.slice(2), { env: { ...process.env, REPLAY_CHILD: '1', REPLAY_VISITORS: String(n) } });
    child.on('message', resolve);
  })),
);
const secs = (Date.now() - t0) / 1000;
const all = parts.reduce((a, p) => ({ bytes: a.bytes + p.bytes, done: a.done + p.done, errors: a.errors + p.errors, reqs: a.reqs + p.reqs, lat: a.lat.concat(p.lat), visitTimes: a.visitTimes.concat(p.visitTimes) }), { bytes: 0, done: 0, errors: 0, reqs: 0, lat: [], visitTimes: [] });
const pct = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; };
const r = {
  visitors,
  seconds: Math.round(secs),
  visitsPerMinute: Math.round((all.done / secs) * 60),
  mbitPerSecond: Math.round((all.bytes * 8) / secs / 1e6),
  requestsPerSecond: Math.round(all.reqs / secs),
  errors: all.errors,
  requestMs: { p50: Math.round(pct(all.lat, 0.5)), p95: Math.round(pct(all.lat, 0.95)), p99: Math.round(pct(all.lat, 0.99)) },
  visitSeconds: { p50: +(pct(all.visitTimes, 0.5) / 1000).toFixed(1), p95: +(pct(all.visitTimes, 0.95) / 1000).toFixed(1) },
};
console.log(JSON.stringify(r));
