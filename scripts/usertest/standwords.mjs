/**
 * Home page cards say where to stand, in words (issue #23), on a phone and a laptop, in both
 * languages. Three runs: the street data arrives late (the cards must stand first and not move
 * when the names come in), the data is blocked (cards keep distance and direction), and data
 * saving is on (the street files are never asked for). The clock is fixed to a day with shots
 * (`?now=`), the city data comes from the live site through CACHE (adversarial/lib.mjs).
 * Exit 1 on a miss.
 *
 *   npm run build && npx astro preview --port 4471 &
 *   GPU=0 BASE=http://localhost:4471 OUT=/path CACHE=/path node scripts/usertest/standwords.mjs
 */
import { BASE, SIZES, open, shot, close } from '../adversarial/lib.mjs';

let failed = 0;
const check = (name, ok, detail) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` (${JSON.stringify(detail)})`}`);
};
const NOW = '2027-01-21T06:00';

async function visit(path, size, mode) {
  const { context, page, log } = await open({ device: SIZES[size], forecast: 'fixed', reducedMotion: true });
  const asked = [];
  page.on('request', (r) => /\/city\/(map\.json|roads\.bin)/.test(r.url()) && asked.push(r.url()));
  if (mode === 'saver') await context.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
  if (mode === 'blocked') await context.route(/\/city\/map\.json/, (route) => route.fulfill({ status: 500, body: 'nope' }));
  if (mode === 'late') {
    // Hold the street names back, so that the cards stand alone first.
    const hold = new Promise((resolve) => (globalThis.release = resolve));
    await context.route(/\/city\/map\.json/, async (route) => {
      await hold;
      route.fallback();
    });
  }
  await page.goto(`${BASE}${path}?now=${NOW}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('next-shots').dataset.state === 'ready', null, { timeout: 120_000 });
  return { context, page, log, asked };
}

const rects = (page) => page.evaluate(() => [...document.querySelectorAll('.home-hero, .home-grid a.shotcard')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y + scrollY), Math.round(r.width), Math.round(r.height)]; }));
const lines = (page) => page.evaluate(() => [...document.querySelectorAll('a.shotcard')].map((e) => ({ stand: e.querySelector('.home-stand')?.textContent ?? null, label: e.getAttribute('aria-label'), meta: e.querySelector('.sc-what')?.textContent })));

for (const path of ['/', '/de/']) {
  for (const size of ['phone', 'desktop']) {
    const name = `${path === '/' ? 'en' : 'de'}-${size}`;
    // 1. late
    {
      const { context, page, log } = await visit(path, size, 'late');
      await page.locator('[data-skip-toggle]').click().catch(() => {});
      await page.waitForTimeout(500);
      const before = await rects(page);
      const emptyBefore = (await lines(page)).every((l) => !l.stand);
      await shot(page, `${name}-before`, { fullPage: size === 'desktop' ? false : false });
      globalThis.release();
      await page.waitForFunction(() => [...document.querySelectorAll('.home-stand')].some((e) => e.textContent), null, { timeout: 60_000 });
      await page.waitForTimeout(600);
      const after = await rects(page);
      const found = await lines(page);
      await shot(page, `${name}-after`);
      check(`${name}: cards stand first, without names`, before.length > 0 && emptyBefore, { cards: before.length });
      check(`${name}: names come in and nothing moves`, JSON.stringify(before) === JSON.stringify(after), { before: before.slice(0, 3), after: after.slice(0, 3) });
      const named = found.filter((l) => l.stand);
      check(`${name}: cards name a street`, named.length > 0, found.length);
      check(`${name}: the screen reader label has the place`, named.every((l) => l.label.includes(l.stand) && l.label.includes(path === '/' ? 'Spot:' : 'Standort:')), named[0]);
      check(`${name}: every card still says what it was (body and distance or height)`, found.every((l) => /\d/.test(l.meta ?? '')), found.filter((l) => !/\d/.test(l.meta ?? '')));
      check(`${name}: German has no English joiners`, path === '/' || !named.some((l) => /\b(near|corner of)\b/.test(l.stand)), named.map((l) => l.stand));
      check(`${name}: no page error`, !log.some((l) => l.type === 'pageerror'), log);
      console.log(named.slice(0, 6).map((l) => `     ${l.meta} | ${l.stand}`).join('\n'));
      await context.close();
    }
    // 2. blocked and 3. data saving
    for (const mode of ['blocked', 'saver']) {
      const { context, page, log, asked } = await visit(path, size, mode);
      await page.waitForTimeout(2500);
      const found = await lines(page);
      check(`${name} ${mode}: cards show, none has a street name`, found.length > 0 && found.every((l) => !l.stand), found.slice(0, 2));
      check(`${name} ${mode}: distance and direction stay`, found.some((l) => /\d[.,]?\d*[\s\u00a0]k?m/.test(l.meta ?? '')), found.slice(0, 3).map((l) => l.meta));
      if (mode === 'saver') check(`${name} saver: the street files are never asked for`, asked.length === 0, asked);
      check(`${name} ${mode}: no page error`, !log.some((l) => l.type === 'pageerror'), log);
      if (mode === 'blocked') await shot(page, `${name}-blocked`);
      await context.close();
    }
  }
}
await close();
process.exit(failed ? 1 : 0);
