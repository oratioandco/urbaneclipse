/**
 * "The map shows 21 January, the list this week, and no date anywhere" (found on 24 December
 * 2026 by planning a shot and changing its date): held in the browser. Exit 1 when a check
 * fails. First argument: phone (default), narrow or desktop. Second: the visitor's time zone.
 *
 *   GPU=0 BASE=http://localhost:4471 CACHE=.perf-city-cache OUT=/path node scripts/usertest/datechange.mjs phone America/New_York
 */
import { SIZES, open, plan, shot, close } from '../adversarial/lib.mjs';

const [size = 'phone', timezone = 'Europe/Berlin'] = process.argv.slice(2);
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${size} ${timezone}: ${name}${detail === '' ? '' : ` (${JSON.stringify(detail)})`}`);
};
const { page } = await open({ device: { ...SIZES[size], deviceScaleFactor: 1 }, forecast: 'fixed', locale: 'en-GB', timezone });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
/** The panel as it stands: its list, the date it shows (null when none is on the screen), the note. */
const panel = () =>
  page.evaluate(() => {
    const seen = (el) => Boolean(el?.offsetParent);
    const date = document.querySelector('input[type=date]');
    const note = document.getElementById('other-day');
    return {
      list: document.body.dataset.mode,
      date: seen(date) ? date.value : null,
      dateCut: (({ scrollWidth, clientWidth }) => scrollWidth > clientWidth)(document.getElementById('day-label')),
      note: seen(note) ? note.textContent : null,
      noteFits: !seen(note) || (note.getBoundingClientRect().right <= innerWidth && note.scrollWidth <= note.clientWidth),
      wide: document.documentElement.scrollWidth > innerWidth,
    };
  });
const mode = (want) => page.waitForFunction((m) => document.body.dataset.mode === m, want, { timeout: 60_000 });
const tab = (name) => page.evaluate((n) => [...document.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.trim() === n).click(), name);

await plan(page, 'date=2027-01-21', { wait: 3000 });
const linked = await panel();
check('a link to a day to come opens on that day, and says it', linked.list === 'shoot' && linked.date === '2027-01-21', linked);
check('the whole date can be read', !linked.dateCut, linked);
await shot(page, `date-${size}-link`);

await tab('3 days');
await mode('plan');
await page.waitForTimeout(4000);
const coming = await panel();
check('beside the coming days, a line says which day the map shows', /^The map shows Thu, 21 Jan 2027\. Open that day$/.test(coming.note ?? ''), coming);
check('the line fits', coming.noteFits && !coming.wide, coming);
await shot(page, `date-${size}-coming`);
await page.evaluate(() => document.getElementById('other-day').click());
await mode('shoot');
check('a tap on the line opens that day', (await panel()).date === '2027-01-21', await panel());

// Which list opens does not depend on the size: once, on the phone.
if (size === 'phone') {
  for (const [what, query] of [['no date', ''], ['a day that does not exist', 'date=2027-02-30']]) {
    await plan(page, query, { wait: 3000 });
    const plain = await panel();
    check(`${what}: the coming days, without the line`, plain.list === 'plan' && plain.note === null, plain);
  }
  await plan(page, 'date=2026-12-01', { wait: 3000 });
  const past = await panel();
  check('a day gone by: the coming days, with the line', past.list === 'plan' && /1 Dec/.test(past.note ?? ''), past);
}
check('no error on the page', errors.length === 0, errors);
await close();
process.exit(failed ? 1 : 0);
