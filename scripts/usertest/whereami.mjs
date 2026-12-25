/**
 * "Tapping a shot did not tell me where it was, and the map did not come back to it" (Tobias,
 * 23 December 2026): held in the browser. Exit 1 when a check fails. One size per run, so that
 * a run stays short: SIZE=phone (default), narrow or desktop.
 *
 *   GPU=0 SIZE=phone BASE=http://localhost:4471 CACHE=.perf-city-cache OUT=/path node scripts/usertest/whereami.mjs
 */
import { readFileSync } from 'node:fs';
import { SIZES, open, plan, shot, close } from '../adversarial/lib.mjs';

const size = process.env.SIZE ?? 'phone';
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${size}: ${name}${detail === '' ? '' : ` (${JSON.stringify(detail)})`}`);
};
const { page } = await open({ device: { ...SIZES[size], deviceScaleFactor: 1 }, forecast: 'fixed', locale: 'de-DE' });
const eye = (open) => page.waitForFunction((want) => document.body.dataset.eye === String(want) && (!want || __mini.look.active), open, { timeout: 100_000 });
const words = () => page.locator('#where').innerText();
/** Where the camera marker is on the screen, and the part of the map no panel covers. */
const marker = () =>
  page.evaluate(() => {
    const t = __mini.taps().find((tap) => tap.kind === 'photographer');
    const p = document.getElementById('panel').getBoundingClientRect();
    const beside = p.width < innerWidth / 2;
    const free = { left: beside ? p.right : 0, right: innerWidth, top: 0, bottom: beside ? innerHeight : p.top };
    const at = t && { x: t.x + t.w / 2, y: t.y + t.h };
    return { at, free, seen: Boolean(at) && at.x > free.left + 20 && at.x < free.right - 20 && at.y > 40 && at.y < free.bottom - 20, high: __mini.controls.getDistance() };
  });

await plan(page, 'date=2027-02-20', { wait: 3000 });
const before = await marker();
// In a day's row the first tap moves the time to the shot, the second opens it.
for (const pause of [1500, 0]) {
  await page.evaluate(() => [...document.querySelectorAll('#panel button.shotcard')].find((b) => b.offsetParent && /Transvaal|down/i.test(b.textContent)).click());
  await page.waitForTimeout(pause);
}
await eye(true);
await page.waitForTimeout(2500);
const said = await words();
check('an opened shot names its street and its way from the tower', /(straße|allee|damm|weg|platz|brücke|ufer|chaussee|str)/i.test(said) && /(km|m) [NESW]+ of the TV tower/.test(await page.locator('#where').textContent()), said);
await shot(page, `where-${size}-shot`);
await page.evaluate(() => document.getElementById('share').click());
check('the Go-there menu says the same place', (await page.locator('#share-where').innerText()).startsWith(said.split('\n')[0]), await page.locator('#share-where').innerText());
await shot(page, `where-${size}-menu`);
const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('calendar').click())]);
const ics = readFileSync(await file.path(), 'utf8').replace(/\r\n /g, '');
check('so does the calendar entry, as its place', ics.match(/LOCATION:(.*)\r/)[1].replace(/\\/g, '').startsWith(said.split('\n')[0]), ics.match(/LOCATION:(.*)\r/)[1]);
await page.evaluate(() => document.getElementById('back').click());
await eye(false);
await page.waitForTimeout(2000);
const back = await marker();
check('the map comes back to the spot, in view beside or above the panel', back.seen, back);
check('and closer than a view of the whole city', back.high < before.high, [Math.round(before.high), Math.round(back.high)]);
await shot(page, `where-${size}-map`);

// Closer than that already: the height one chose stays. And a place without a street name.
await page.evaluate(() => {
  const { controls } = __mini;
  controls.object.position.sub(controls.target).setLength(900).add(controls.target);
  controls.update();
  const [x, z] = __mini.sceneFromLatLon(52.4735, 13.402, 52.520815, 13.409419);
  __mini.enterEye(x, z);
});
await eye(true);
await page.waitForTimeout(1500);
const field = await words();
check('on the airfield, no street: only the way from the tower', /^[\d.]+ km S[SEW]* of the TV tower\s*$/.test(field), field);
await shot(page, `where-${size}-noname`);
await page.evaluate(() => document.getElementById('where').click());
await eye(false);
await page.waitForTimeout(1500);
const near = await marker();
check('a tap on the place goes to the map there, as close as it was left', near.seen && Math.abs(near.high - 900) < 60, near);
await close();
process.exit(failed ? 1 : 0);
