/**
 * A place's best dates into the calendar (issue #31), in the browser: from the Lichtenberger
 * Brücke, search the year, take the file, and open one of its links. Exit 1 when a check fails.
 * One size per run: SIZE=phone (default), narrow or desktop.
 *
 *   GPU=0 SIZE=phone BASE=http://localhost:4471 CACHE=.perf-city-cache OUT=/path node scripts/usertest/calendar.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { OUT, SIZES, open, plan, shot, close } from '../adversarial/lib.mjs';

const size = process.env.SIZE ?? 'phone';
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${size}: ${name}${detail === '' ? '' : ` (${JSON.stringify(detail)})`}`);
};
const { page, log } = await open({ device: { ...SIZES[size], deviceScaleFactor: 1 }, forecast: 'fixed', locale: 'de-DE' });
const standing = () => page.waitForFunction(() => document.body.dataset.eye === 'true' && __mini.look.active, null, { timeout: 100_000 });

await plan(page, 'at=52.511101,13.499183&look=280.1,1.8&lens=400&cam=ff', { wait: 1500 });
await standing();
await page.evaluate(() => {
  if (document.body.dataset.more !== 'open') document.getElementById('ticket-more').click();
  document.getElementById('dates-toggle').click();
});
await page.waitForFunction(() => /^(ready|empty|failed)$/.test(document.getElementById('dates').dataset.state), null, { timeout: 100_000 });
await page.waitForTimeout(1500);
const answer = await page.evaluate(() => ({ state: document.getElementById('dates').dataset.state, says: document.getElementById('dates').innerText.slice(0, 400) }));
if (answer.state !== 'ready') {
  check('the year is searched and has dates', false, answer);
  await shot(page, `calendar-${size}-list`);
  await close();
  process.exit(1);
}
const box = page.locator('.fh-cal');
await box.evaluate((e) => e.scrollIntoView({ block: 'center' }));
await shot(page, `calendar-${size}-list`);
const cut = await box.evaluate((e) => [...e.children].filter((c) => c.getBoundingClientRect().right > e.getBoundingClientRect().right + 1).length);
check('the button and the number fit', cut === 0, await box.innerText());
const take = async () => {
  const [file] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('.fh-cal .pill').click())]);
  return readFileSync(await file.path(), 'utf8');
};
const ics = await take();
writeFileSync(join(OUT, `calendar-${size}.ics`), ics);
const flat = ics.replace(/\r\n /g, '');
const field = (name) => [...flat.matchAll(new RegExp(`^${name}:(.*)\\r$`, 'gm'))].map((m) => m[1]);
const checks = field('SUMMARY').filter((s) => s.startsWith('Check the weather'));
const n = Number(await page.locator('.fh-cal select').inputValue());
check('as many dates as chosen, the later ones with a weather check', field('SUMMARY').length - checks.length === n && checks.length > 0, { n, checks: checks.length });
check('each stands on the bridge, by name', field('LOCATION').every((l) => l.startsWith('Lichtenberger Brücke')), field('LOCATION')[0]);
await shot(page, `calendar-${size}-toast`);
const uids = (text) => [...text.replace(/\r\n /g, '').matchAll(/^UID:(.*)\r$/gm)].map((m) => m[1]);
check('taken again: the same ids, none twice', JSON.stringify(uids(ics)) === JSON.stringify(uids(await take())) && new Set(uids(ics)).size === uids(ics).length);
await page.locator('.fh-cal select').selectOption('3');
check('three when three are asked for', uids(await take()).filter((u) => !u.includes('-weather')).length === 3);

// A link out of the file, as a tap in the calendar opens it.
const link = field('URL').at(-1);
const wanted = field('SUMMARY').at(-1).replace(/\\/g, '');
await page.goto(`${link}&nointro`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 300_000 });
await standing();
await page.waitForTimeout(2500);
const card = await page.locator('#ticket-shot').innerText();
const [clock, where] = await page.evaluate(() => [document.getElementById('clock').value, document.getElementById('where').textContent]);
check('the link opens that shot at its minute, on the bridge', card.trim() !== '' && clock.startsWith(wanted.match(/(\d\d:\d\d)$/)[1]) && where.startsWith('Lichtenberger Brücke'), { wanted, clock, where, card });
await shot(page, `calendar-${size}-opened`);
check('no errors on the page', !log.some((l) => l.type === 'pageerror'), log.filter((l) => l.type === 'pageerror').slice(0, 3));
await close();
process.exit(failed ? 1 : 0);
