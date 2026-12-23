/**
 * One browser session a test user drives by looking and tapping: screenshots in, finger
 * positions out, no selectors and no view of the code. For the user test with agents
 * (docs/beta/FINDINGS.md); each tester gets a session, a persona and tasks, nothing else.
 *
 *   npm run build && npx astro preview --port 4471 &
 *   GPU=0 BASE=http://localhost:4471 CACHE=.perf-city-cache OUT=/path/for/tester-1 PORT=4501 \
 *     node scripts/usertest/session.mjs phone &
 *   curl -s localhost:4501 -d 'tap 195 400'
 *
 * Coordinates are CSS pixels, as in the screenshots (which are taken at one pixel per CSS pixel).
 * Every command answers with the screenshot's path, the address and anything that left the page
 * (a mail, a map, a file). OUT/log.jsonl keeps every step: the taps can be counted afterwards.
 */
import { createServer } from 'node:http';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, OUT, SIZES, open } from '../adversarial/lib.mjs';

const size = process.argv[2] ?? 'phone';
// One pixel per CSS pixel: a software rasteriser draws a quarter of the work, the layout is the same.
const { context, page, log } = await open({ device: { ...SIZES[size], deviceScaleFactor: Number(process.env.DPR) || 1 }, forecast: process.env.FORECAST ?? 'live', timezone: process.env.TZ_ID ?? 'Europe/Berlin', locale: process.env.LOCALE ?? 'de-DE' });
await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
let left = [];
page.on('download', async (d) => {
  const path = join(OUT, d.suggestedFilename());
  await d.saveAs(path).catch(() => {});
  left.push(`file saved: ${path}`);
});
context.on('page', (p) => p.waitForLoadState('commit').catch(() => {}).then(() => { left.push(`new tab: ${p.url()}`); if (p !== page) p.close().catch(() => {}); }));
// A mail link opens nothing in a headless browser: say what it would have opened.
await page.addInitScript(() => addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="mailto:"]');
  if (a) { window.__mail = a.href; e.preventDefault(); }
}));

// The map keeps drawing (clouds, light) while a tester thinks, which starves a machine without a
// GPU. Frames run only during a command, with a breath between two of them.
await page.addInitScript((gap) => {
  const next = window.requestAnimationFrame.bind(window);
  const held = new Map();
  let id = 1e6, last = 0;
  window.__awake = true;
  window.requestAnimationFrame = (f) => {
    const mine = ++id;
    const run = () => {
      if (!held.has(mine)) return;
      if (!window.__awake) return void held.set(mine, setTimeout(run, 100));
      const rest = last + gap - performance.now();
      if (rest > 0) return void held.set(mine, setTimeout(run, rest));
      next((t) => { if (held.delete(mine)) { f(t); setTimeout(() => (last = performance.now())); } });
    };
    held.set(mine, 0);
    run();
    return mine;
  };
  window.cancelAnimationFrame = (mine) => { clearTimeout(held.get(mine)); held.delete(mine); };
}, Number(process.env.GAP) || 250);
const awake = (on) => page.evaluate((v) => { window.__awake = v; }, on).catch(() => {});

const cdp = await context.newCDPSession(page);
const touch = size === 'phone' || size === 'narrow';
const points = (...xy) => xy.map(([x, y], id) => ({ x, y, id }));
const pause = (ms) => page.waitForTimeout(ms);
async function drag(from, to, steps = 6) {
  if (!touch) {
    await page.mouse.move(...from); await page.mouse.down();
    await page.mouse.move(...to, { steps }); await page.mouse.up();
    return;
  }
  const at = (i) => from.map((p, k) => [p[0] + ((to[k][0] - p[0]) * i) / steps, p[1] + ((to[k][1] - p[1]) * i) / steps]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(...from) });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(...at(i)) }); await pause(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const COMMANDS = {
  look: () => {},
  open: (path) => page.goto(new URL(path || '/', BASE).href, { waitUntil: 'domcontentloaded' }),
  tap: (x, y) => (touch ? page.touchscreen.tap(+x, +y) : page.mouse.click(+x, +y)),
  hold: async (x, y) => {
    if (!touch) return page.mouse.move(+x, +y);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points([+x, +y]) });
    await pause(900);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  },
  drag: (x1, y1, x2, y2) => (touch ? drag([[+x1, +y1]], [[+x2, +y2]]) : drag([+x1, +y1], [+x2, +y2])),
  scroll: (dy) => page.mouse.wheel(0, +dy),
  zoom: (x, y, factor) => (touch
    ? drag([[+x - 40, +y], [+x + 40, +y]], [[+x - 40 * factor, +y], [+x + 40 * factor, +y]])
    : page.mouse.move(+x, +y).then(() => page.mouse.wheel(0, factor > 1 ? -400 : 400))),
  type: (...words) => page.keyboard.type(words.join(' ')),
  // The phone's own date or time picker is not drawn in a headless browser: this is its answer.
  pick: (...words) => ((value) => page.evaluate((v) => {
    const field = document.activeElement;
    if (!field?.matches('input, select')) throw new Error('no field is active: tap one first');
    const option = [...(field.options ?? [])].find((o) => o.text.trim() === v);
    field.value = option ? option.value : v;
    for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }));
  }, value))(words.join(' ')),
  key: (k) => page.keyboard.press(k),
  back: () => page.goBack({ waitUntil: 'domcontentloaded' }),
  wait: (s) => pause(Math.min(60, +s) * 1000),
};

for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
let n = 0;
let queue = Promise.resolve();
createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    queue = queue.then(async () => {
      const [name, ...args] = body.trim().split(/\s+/);
      let error;
      const t0 = Date.now();
      await awake(true);
      if (!COMMANDS[name]) error = `unknown; there are: ${Object.keys(COMMANDS).join(', ')}`;
      else await Promise.resolve(COMMANDS[name](...args)).catch((e) => { error = String(e).split('\n')[0]; });
      await pause(900);
      const mail = await page.evaluate(() => { const m = window.__mail; window.__mail = null; return m; }).catch(() => null);
      if (mail) left.push(`mail program: ${mail}`);
      const file = join(OUT, `${String(++n).padStart(3, '0')}-${name}.png`);
      await page.screenshot({ path: file, scale: 'css', timeout: 120_000 }).catch((e) => { error ??= String(e).split('\n')[0]; });
      await awake(false);
      const answer = { n, did: body.trim(), screenshot: file, address: page.url(), ...(left.length ? { left } : {}), ...(error ? { error } : {}) };
      left = [];
      appendFileSync(join(OUT, 'log.jsonl'), JSON.stringify({ ...answer, ms: Date.now() - t0, console: log.splice(0) }) + '\n');
      res.end(JSON.stringify(answer) + '\n');
    }).catch((e) => res.end(String(e)));
  });
}).listen(Number(process.env.PORT ?? 4501), '127.0.0.1', () => console.log('ready'));
