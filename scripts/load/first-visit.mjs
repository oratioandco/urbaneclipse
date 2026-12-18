/**
 * One cold first visit, as a new reader would make it: the home page, then a tap through to
 * /plan/, in one fresh browser (empty cache). Records every request and the bytes that crossed
 * the wire, per origin and per kind. The numbers behind docs/capacity-2026-12.md.
 *
 *   node scripts/load/first-visit.mjs https://urbaneclipse.oratio.co [phone|desktop] [--out=<json>]
 *       [--settle=<ms after ready>]
 *
 * This is one visit by one browser, the same as a reader's. It is not a load test.
 * Also writes the list of same-origin URLs fetched, so a local container can be load-tested
 * with the same request mix (scripts/load/replay.mjs).
 */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const base = (args.find((a) => a.startsWith('http')) ?? 'https://urbaneclipse.oratio.co').replace(/\/$/, '');
const device = args.includes('desktop') ? 'desktop' : 'phone';
const out = flag('out') ?? `first-visit-${device}.json`;
const settle = Number(flag('settle') ?? 8000);

const DEVICES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
};

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const context = await browser.newContext(DEVICES[device]);
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });

const requests = new Map();
let step = 'home';
cdp.on('Network.requestWillBeSent', (e) => {
  if (!requests.has(e.requestId)) requests.set(e.requestId, { url: e.request.url, step, wire: 0, status: 0, fromCache: false });
});
cdp.on('Network.responseReceived', (e) => {
  const r = requests.get(e.requestId);
  if (!r) return;
  r.status = e.response.status;
  r.type = e.type;
  r.encoding = e.response.headers['content-encoding'] ?? e.response.headers['Content-Encoding'] ?? '';
  r.cacheControl = e.response.headers['cache-control'] ?? e.response.headers['Cache-Control'] ?? '';
  r.fromCache = Boolean(e.response.fromDiskCache || e.response.fromServiceWorker);
});
cdp.on('Network.dataReceived', (e) => {
  const r = requests.get(e.requestId);
  if (r) r.body = (r.body ?? 0) + e.dataLength;
});
cdp.on('Network.loadingFinished', (e) => {
  const r = requests.get(e.requestId);
  if (r) r.wire = e.encodedDataLength;
});
cdp.on('Network.requestServedFromCache', (e) => {
  const r = requests.get(e.requestId);
  if (r) r.fromCache = true;
});

const t0 = Date.now();
await page.goto(`${base}/`, { waitUntil: 'load', timeout: 120_000 });
await page.waitForTimeout(5000); // clips, stills and the three-day cards
const homeMs = Date.now() - t0;

step = 'plan';
const t1 = Date.now();
// The reader taps through; the browser keeps what home put in its cache.
await page.goto(`${base}/plan/`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
let ready = true;
await page.waitForFunction(() => window.__ready === true, null, { timeout: 180_000 }).catch(() => (ready = false));
const readyMs = Date.now() - t1;
await page.waitForTimeout(settle); // trees and the detail levels for the first view
await browser.close();

const origin = new URL(base).origin;
const rows = [...requests.values()].filter((r) => !r.url.startsWith('data:') && !r.url.startsWith('blob:'));
const sum = (list) => ({ requests: list.length, wire: list.reduce((s, r) => s + r.wire, 0) });
const kind = (r) => {
  const u = new URL(r.url);
  if (u.origin !== origin) return `other: ${u.host}`;
  const p = u.pathname;
  if (p.startsWith('/city/tiles/') || /\/city\/.*tile/.test(p)) return 'city tiles';
  if (p.startsWith('/city/') && /tree/.test(p)) return 'trees';
  if (p.startsWith('/city/')) return 'city start-up files';
  if (p.startsWith('/viewshed/')) return 'viewshed';
  if (p.startsWith('/media/')) return 'media (clips, stills)';
  if (/\.(js|mjs)$/.test(p)) return 'JavaScript';
  if (/\.(css)$/.test(p)) return 'CSS';
  if (/\.(woff2?|ttf|otf)$/.test(p)) return 'fonts';
  if (/\.(png|jpe?g|webp|avif|svg|ico)$/.test(p)) return 'images';
  if (/\.(mp4|webm)$/.test(p)) return 'media (clips, stills)';
  if (p.endsWith('/') || p.endsWith('.html')) return 'HTML';
  return `other same-origin (${p.split('/')[1] || p})`;
};
const byKind = {};
for (const r of rows) {
  const k = `${r.step} · ${kind(r)}`;
  byKind[k] ??= { requests: 0, wire: 0 };
  byKind[k].requests += 1;
  byKind[k].wire += r.wire;
}
const same = rows.filter((r) => new URL(r.url).origin === origin);
const result = {
  base,
  device,
  date: new Date().toISOString(),
  homeMs,
  planReady: ready,
  planReadyMs: readyMs,
  total: sum(rows),
  sameOrigin: sum(same),
  home: sum(same.filter((r) => r.step === 'home')),
  plan: sum(same.filter((r) => r.step === 'plan')),
  notCompressed: same.filter((r) => !r.encoding && r.wire > 50_000).map((r) => ({ url: r.url, wire: r.wire })).slice(0, 20),
  byKind: Object.fromEntries(Object.entries(byKind).sort()),
  urls: same.map((r) => ({ url: new URL(r.url).pathname + new URL(r.url).search, step: r.step, status: r.status, wire: r.wire, encoding: r.encoding, cacheControl: r.cacheControl })),
};
writeFileSync(out, JSON.stringify(result, null, 2));
const mb = (b) => `${(b / 1e6).toFixed(2)} MB`;
console.log(`${device}: home ${result.home.requests} req ${mb(result.home.wire)}, plan ${result.plan.requests} req ${mb(result.plan.wire)}, all origins ${result.total.requests} req ${mb(result.total.wire)}; plan ready=${ready} in ${readyMs} ms`);
for (const [k, v] of Object.entries(result.byKind)) console.log(`  ${k.padEnd(48)} ${String(v.requests).padStart(5)}  ${mb(v.wire)}`);
