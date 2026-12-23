/**
 * The home page's first screen on a cloudy day (issue #25), on a phone and a laptop, in both
 * languages: what it is, who makes it, what it costs, how old the forecast is, and the next
 * date instead of three empty boxes. The forecast is made up, so the run repeats; the clock is
 * the real one, since the forecast only reaches 16 days from the real today. Exit 1 on a miss.
 *
 *   npm run build && npx astro preview --port 4471 &
 *   BASE=http://localhost:4471 OUT=/path node scripts/usertest/firstscreen.mjs
 *
 * SHOTS=1 only takes the pictures (for a build from before the change).
 */
import { BASE, SIZES, open, shot, close } from '../adversarial/lib.mjs';

let failed = 0;
const check = (name, ok, detail) => {
  if (process.env.SHOTS) return;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` (${JSON.stringify(detail)})`}`);
};
const berlin = (days) => new Date(Date.now() + days * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });

/** Overcast on every day but those from `clearFrom` on; `failFrom` on, no answer. */
function weather(date, { clearFrom = Infinity, failFrom = Infinity }) {
  const day = Math.round((Date.parse(date) - Date.parse(berlin(0))) / 86_400_000);
  if (day >= failFrom) return null;
  const all = (v) => Array(24).fill(v);
  const cloud = day >= clearFrom ? 0 : 100;
  return { hourly: { cloud_cover_low: all(cloud), cloud_cover_mid: all(cloud), cloud_cover_high: all(0), precipitation_probability: all(0), precipitation: all(0), wind_speed_10m: all(4), wind_direction_10m: all(250), visibility: all(24_000) } };
}

async function visit(path, size, sky) {
  const { context, page, log } = await open({ device: { ...SIZES[size], deviceScaleFactor: 1 }, forecast: 'fixed', reducedMotion: true });
  const asked = [];
  await context.route(/api\.open-meteo\.com/, (route) => {
    const q = new URL(route.request().url()).searchParams;
    asked.push(q.get('start_date'));
    const point = weather(q.get('start_date'), sky);
    if (!point) return route.fulfill({ status: 500, body: 'nope' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(q.get('latitude').split(',').map(() => point)) });
  });
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('next-shots').dataset.state === 'ready' && document.getElementById('next-shots').dataset.forecast !== 'loading', null, { timeout: 30_000 });
  await page.waitForFunction(() => /^(found|none|failed|off)$/.test(document.getElementById('next-shots').dataset.ahead ?? ''), null, { timeout: process.env.SHOTS ? 1500 : 30_000 }).catch(() => {});
  return { context, page, log, asked };
}

const WORDS = {
  '/': { what: /photographers/, free: /free to use, no sign-up/i, forecast: /Forecast fetched/, next: /Next chance/i },
  '/de/': { what: /Fotograf/, free: /kostenlos und ohne Anmeldung/i, forecast: /Vorhersage abgerufen/, next: /Nächste Chance/i },
};

for (const path of ['/', '/de/']) {
  for (const size of ['phone', 'desktop']) {
    const w = WORDS[path];
    const name = `${path === '/' ? 'en' : 'de'}-${size}`;
    const { context, page, log } = await visit(path, size, { clearFrom: 5 });
    await shot(page, `cloudy-${name}`);
    if (!process.env.SHOTS) {
      // Words that are wholly on the first screen, before any scrolling.
      const seen = await page.evaluate(() => [...document.querySelectorAll('.next h1, .next p, .next h2, .home-upnext')].filter((e) => { const r = e.getBoundingClientRect(); return r.height && r.bottom <= innerHeight; }).map((e) => e.innerText).join('\n'));
      check(`${name}: the first screen says what it is and for whom`, w.what.test(seen), seen);
      check(`${name}: … what it costs`, w.free.test(seen), seen);
      check(`${name}: … who makes it, and where the press asks`, /Tobias Treppmann/.test(seen) && /@/.test(seen), seen);
      check(`${name}: … when the forecast was fetched`, w.forecast.test(seen), seen);
      check(`${name}: … that there is a next chance`, w.next.test(seen), seen);
      check(`${name}: … and that it can still change`, /can still change|kann sich noch ändern/.test(seen), seen);
      const href = await page.getAttribute('.home-hero', 'href').catch(() => null);
      check(`${name}: the next chance is the first clear day`, href?.includes(`date=${berlin(5)}`), href);
      check(`${name}: no empty boxes`, (await page.locator('.home-day, .home-line').count()) === 0);
      check(`${name}: nothing wider than the screen`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      check(`${name}: no page error`, !log.some((l) => l.type === 'pageerror'), log);
      await page.locator('[data-skip-toggle]').click();
      check(`${name}: the skipped shots still open`, (await page.locator('.home-day .shotcard').count()) > 0);
    }
    await context.close();
  }
}
if (!process.env.SHOTS) {
  {
    const { context, page } = await visit('/', 'phone', {});
    const href = await page.getAttribute('.home-hero', 'href').catch(() => null);
    check('16 grey days: the first day past the forecast, without a verdict', href?.includes(`date=${berlin(16)}`) && /No forecast yet/.test(await page.locator('.home-hero').innerText()), href);
    await shot(page, 'grey-16-days');
    await context.close();
  }
  {
    const { context, page } = await visit('/', 'phone', { failFrom: 4 });
    check('the forecast stops answering: no date is claimed', (await page.locator('.home-hero').count()) === 0 && (await page.getAttribute('#next-shots', 'data-ahead')) === 'failed');
    await shot(page, 'ahead-failed');
    await context.close();
  }
  {
    const { context, page } = await visit('/', 'phone', { failFrom: 0 });
    check('no forecast at all: no time of one is shown', await page.locator('[data-fetched]').isHidden());
    await shot(page, 'no-forecast');
    await context.close();
  }
  {
    const { context, page, asked } = await visit('/', 'phone', { clearFrom: 0 });
    check('a clear day asks for three days only and looks no further', new Set(asked).size === 3, asked);
    check('a clear day still has its days', (await page.locator('.home-day').count()) === 3);
    await shot(page, 'clear');
    await context.close();
  }
}
await close();
process.exit(failed ? 1 : 0);
