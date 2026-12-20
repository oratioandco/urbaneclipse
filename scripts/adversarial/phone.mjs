/**
 * The phone pass, as far as a desk can take it (docs/phone-test.md has the part that needs a
 * real phone). The home page, the map and eye level at phone sizes, in Chrome as an
 * Android phone and in WebKit, the engine of Safari. Checks what breaks on phones: the sheet's
 * drag, long-press tips, fields Safari would zoom into, buttons off the screen, the share menu,
 * the calendar file, and standing at one's own position.
 *
 *   npm run build && npx astro preview --port 4471 &
 *   GPU=0 node scripts/adversarial/phone.mjs chrome
 *   node scripts/adversarial/phone.mjs webkit        # WEBKIT=<path> for a browser of one's own
 *
 * WebKit on Linux is not Safari on an iPhone: no address bar, no notch, no share sheet.
 * Writes phone-<engine>-*.png and phone-<engine>.json to OUT.
 */
import { webkit, devices } from '@playwright/test';
import { BASE, OUT, open, plan, shot, save, close, use } from './lib.mjs';

const engine = process.argv[2] === 'webkit' ? 'webkit' : 'chrome';
if (engine === 'webkit') use(await webkit.launch({ executablePath: process.env.WEBKIT }));
const device = devices[engine === 'webkit' ? 'iPhone 13' : 'Pixel 7'];
const sideways = devices[engine === 'webkit' ? 'iPhone 13 landscape' : 'Pixel 7 landscape'];
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`);
};
const settle = (page) => page.waitForTimeout(700);

/** A finger, as pointer events on what lies under it: the same in both engines. */
const finger = (page, points, { hold = 0 } = {}) => page.evaluate(async ({ points, hold }) => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const fire = (type, [x, y], el) => (el ?? document.elementFromPoint(x, y)).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }));
  const el = document.elementFromPoint(...points[0]);
  // Made-up pointers cannot be captured; the page's own handlers do not need it.
  const { setPointerCapture } = Element.prototype;
  Element.prototype.setPointerCapture = () => {};
  fire('pointerdown', points[0], el);
  if (hold) await wait(hold);
  for (const p of points.slice(1)) {
    await wait(16);
    fire('pointermove', p, el);
  }
  if (points.length > 1) await wait(200);
  fire('pointerup', points.at(-1), el);
  Element.prototype.setPointerCapture = setPointerCapture;
}, { points, hold });
const line = (x, y0, y1, n = 16) => Array.from({ length: n + 1 }, (_, i) => [x, y0 + ((y1 - y0) * i) / n]);
const middle = (page, selector) => page.locator(selector).evaluate((e) => {
  const r = e.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2];
});

/** Controls that stick out of the screen, and fields iOS would zoom into. */
const layout = (page) => page.evaluate(() => {
  const seen = (e) => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden';
  const off = [...document.querySelectorAll('.tools button, .topleft button, #ticket-more, #sheet-step, .credit')].filter(seen).filter((e) => {
    const r = e.getBoundingClientRect();
    return r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5;
  }).map((e) => e.id || e.className);
  const zooms = [...document.querySelectorAll('input:not([type=range]):not([type=checkbox]), select, textarea')].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => `${e.id} ${getComputedStyle(e).fontSize}`);
  return { off, zooms, wider: document.documentElement.scrollWidth > innerWidth };
});
async function checkLayout(page, where) {
  const l = await layout(page);
  check(`${where}: every control on the screen`, !l.off.length && !l.wider, l);
  if (engine === 'webkit') check(`${where}: no field Safari zooms into`, !l.zooms.length, l.zooms);
}

// The home pages: nothing wider than the screen.
for (const path of ['/', '/de/']) {
  const { context, page } = await open({ device, forecast: 'fixed' });
  await page.goto(`${BASE}${path}`);
  await page.locator('.home-grid .sc-why').nth(1).waitFor({ timeout: 60_000 });
  const width = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('.next *')].map((e) => e.getBoundingClientRect().right)));
  check(`home ${path}: nothing wider than the screen`, width <= device.viewport.width, `${Math.round(width)} of ${device.viewport.width} px`);
  await page.locator('.home-day').first().screenshot({ path: `${OUT}/phone-${engine}-home${path.replaceAll('/', '-')}.png` });
  await context.close();
}

// Upright, the map.
{
  const { context, page, log } = await open({ device, forecast: 'fixed', geolocation: { latitude: 52.5163, longitude: 13.3777, accuracy: 12 } });
  await plan(page, 'sheet=half');
  await shot(page, `phone-${engine}-map`);
  await checkLayout(page, 'map');
  const heightOf = () => page.evaluate(() => document.body.dataset.sheet);
  const [gx, gy] = await middle(page, '#sheet-grab');
  await finger(page, line(gx, gy, 60));
  await settle(page);
  check('the sheet drags up to full', (await heightOf()) === 'full', await heightOf());
  await shot(page, `phone-${engine}-sheet-full`);
  const [hx, hy] = await middle(page, '#sheet-grab');
  await finger(page, line(hx, hy, device.viewport.height - 10));
  await settle(page);
  check('the sheet drags down to peek', (await heightOf()) === 'peek', await heightOf());

  for (const id of ['photographer', 'locate', 'compass']) {
    await finger(page, [await middle(page, `#${id}`)], { hold: 800 });
    const s = await page.evaluate((i) => ({ shown: document.getElementById(i).hasAttribute('data-tip-shown'), eye: document.body.dataset.eye, toast: !document.getElementById('toast').hidden }), id);
    check(`a long press on ${id} only shows its tip`, s.shown && s.eye !== 'true' && !s.toast, s);
    if (id === 'photographer') await shot(page, `phone-${engine}-stand-here`);
    await settle(page);
  }

  await page.locator('#layers').tap();
  const menu = await page.locator('#layers-menu').boundingBox();
  check('the layers menu fits the screen', menu && menu.x >= 0 && menu.y + menu.height <= device.viewport.height, menu);
  await page.locator('#layers').tap();

  await page.locator('#locate').tap();
  await page.waitForFunction(() => document.body.dataset.eye === 'true', null, { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(4000);
  check('My location stands one there', await page.evaluate(() => Math.hypot(__mini.look.x + 2150, __mini.look.z - 500) < 200), await page.evaluate(() => `${Math.round(__mini.look.x)}, ${Math.round(__mini.look.z)} m from the tower`));
  await shot(page, `phone-${engine}-eye`);
  await checkLayout(page, 'eye level');
  const before = await page.evaluate(() => __mini.look.heading);
  await finger(page, Array.from({ length: 12 }, (_, i) => [100 + i * 12, 300]));
  check('a drag looks around', await page.evaluate((h) => Math.abs(__mini.look.heading - h) > 0.5, before));

  await page.locator('#share').tap();
  await shot(page, `phone-${engine}-go-there`);
  const href = await page.locator('#directions').getAttribute('href');
  check('directions open the phone’s own maps', engine === 'webkit' ? /maps\.apple\.com/.test(href) : /google\.com\/maps/.test(href), href);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 30_000 }).catch(() => null), page.locator('#calendar').tap()]);
  check('the calendar file arrives', file && /\.ics$/.test(file.suggestedFilename()), file?.suggestedFilename() ?? 'no download');
  check('no errors on the page', !log.some((l) => l.type === 'pageerror'), log.filter((l) => l.type === 'pageerror').map((l) => l.text));
  await context.close();
}

// Sideways.
{
  const { context, page } = await open({ device: sideways, forecast: 'fixed' });
  await plan(page, 'sheet=half');
  await shot(page, `phone-${engine}-sideways`);
  await checkLayout(page, 'sideways, map');
  await context.close();
}
save(`phone-${engine}.json`, results);
await close();
process.exitCode = results.every((r) => r.ok) ? 0 : 1;
