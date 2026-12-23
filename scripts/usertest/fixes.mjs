/**
 * What the user test of 23 December 2026 found and had fixed, held in the browser: run it on a
 * build and it says which of them are (still) there. Exit 1 when one is. See docs/beta/FINDINGS.md.
 *
 *   GPU=0 BASE=http://localhost:4471 CACHE=.perf-city-cache OUT=/path node scripts/usertest/fixes.mjs
 */
import { BASE, SIZES, open, plan, shot, close } from '../adversarial/lib.mjs';

const device = { ...SIZES.phone, deviceScaleFactor: 1 };
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${JSON.stringify(detail)})`}`);
};

for (const path of ['/', '/de/']) {
  const { context, page } = await open({ device, forecast: 'fixed' });
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const cut = await page.$$eval('.hero-text *', (all) => all.filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).map((e) => e.className || e.tagName));
  check(`home ${path}: the first screen's words are not cut at the edge`, !cut.length, cut);
  await page.locator('.hero').scrollIntoViewIfNeeded();
  await shot(page, `fix-hero${path.replaceAll('/', '-')}`);
  await context.close();
}

for (const [timezone, away] of [['America/New_York', true], ['Europe/Berlin', false]]) {
  const { context, page } = await open({ device, forecast: 'fixed', timezone });
  await plan(page, 'date=2027-02-20&sheet=peek', { wait: 3000 });
  const credit = await page.locator('.credit').innerText();
  check(`${timezone}: ${away ? 'says that times are Berlin’s' : 'says nothing of time zones'}`, /Berlin/.test(credit) === away, credit);
  const peek = await page.locator('#peek-line').innerText();
  check('the line over a chosen day says it is the next shot', /^\s*(Next:|Skip the next|Nothing|No shots)/.test(peek), peek);
  await shot(page, `fix-map-${away ? 'new-york' : 'berlin'}`);
  if (!away) {
    // By coordinates and as a finger: a click made by script would go to the button itself.
    const box = await page.locator('#photographer').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction(() => document.body.dataset.eye === 'true', null, { timeout: 120_000 });
    await page.waitForTimeout(3000);
    check('one tap on Stand here opens the street and nothing over it', await page.locator('#layers-menu').isHidden());
    await shot(page, 'fix-stand-here');
    const at = await page.locator('#layers').boundingBox();
    await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
    await page.waitForTimeout(1500);
    check('the next tap on Map layers still opens it', await page.locator('#layers-menu').isVisible());
  }
  await context.close();
}
await close();
process.exit(failed ? 1 : 0);
