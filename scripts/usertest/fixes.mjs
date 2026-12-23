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
// The Oberbaumbrücke, on the day the clocks change.
{
  const { context, page } = await open({ device, forecast: 'fixed', locale: 'de-DE' });
  await plan(page, 'date=2027-03-28&sheet=peek', { wait: 5000 });
  const hours = await page.evaluate(() => __mini.taps().filter((t) => t.kind === 'path' && t.label).map((r) => [r.label, new Date(r.t).toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit' })]));
  const wrong = hours.filter(([hour, clock]) => parseInt(hour) !== parseInt(clock));
  check('28 March: every hour line is the hour the clock shows', hours.length > 0 && !wrong.length, { lines: hours.length, wrong: wrong.slice(0, 3) });
  await plan(page, 'date=2027-03-28&at=52.5017,13.4457&look=330,3&lens=200&cam=ff', { wait: 5000 });
  await page.waitForFunction(() => document.body.dataset.eye === 'true' && __mini.look.active, null, { timeout: 120_000 });
  await page.evaluate(() => document.getElementById('dates-toggle').click());
  await page.waitForFunction(() => /^(ready|empty)$/.test(document.getElementById('dates').dataset.state), null, { timeout: 200_000 }).catch(() => {});
  const said = await page.locator('#dates').innerText();
  check('a bridge the model lacks: the answer says it is not the bridge’s', /not the answer for the Oberbaumbrücke/.test(said), said.slice(0, 200));
  await shot(page, 'fix-bridge');
  await page.evaluate(() => { document.getElementById('dates-toggle').click(); document.getElementById('takeoff').click(); });
  await page.waitForTimeout(6000);
  const flying = await page.evaluate(() => document.getElementById('format').value);
  await page.evaluate(() => document.getElementById('back').click());
  await page.waitForFunction(() => document.body.dataset.eye === 'false', null, { timeout: 120_000 });
  const back = await page.evaluate(() => __mini.look.mode);
  await page.touchscreen.tap(356, 294);
  await page.waitForFunction(() => document.body.dataset.eye === 'true', null, { timeout: 120_000 });
  const cam = await page.evaluate(() => document.getElementById('format').value);
  check('after a flight the camera is one’s own again', /^drone/.test(flying) && cam === 'ff', { flying, back, cam });
  await context.close();
}
await close();
process.exit(failed ? 1 : 0);
