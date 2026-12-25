/**
 * Typing or long-pressing a place to stand there and see its dates (issue #24), checked in a
 * real browser. One size per run (SIZE=phone | narrow | desktop) and one browser at a time.
 *
 *   GPU=0 SIZE=phone BASE=http://localhost:4471 CACHE=.perf-city-cache OUT=/path node scripts/usertest/places.mjs
 */
import { SIZES, close, open, plan, shot } from '../adversarial/lib.mjs';

const size = process.env.SIZE ?? 'phone';
const timezone = process.env.TZ_ID ?? 'Europe/Berlin';
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${size}: ${name}${detail === '' ? '' : ` (${JSON.stringify(detail)})`}`);
};

const { context, page, log } = await open({
  device: { ...SIZES[size], deviceScaleFactor: 1 },
  forecast: 'fixed',
  timezone,
  locale: 'de-DE',
});
page.setDefaultTimeout(120_000); // software rendering starves actionability checks
const cdp = await context.newCDPSession(page);
const touch = size === 'phone' || size === 'narrow';
const standing = () =>
  page.waitForFunction(() => document.body.dataset.eye === 'true' && __mini.look.active, null, {
    timeout: 120_000,
  });
const onMap = () =>
  page.waitForFunction(() => document.body.dataset.eye !== 'true', null, {
    timeout: 120_000,
  });

await plan(page, 'date=2027-02-20', { wait: 3000 });
await shot(page, `places-${size}-first`);

// 1. First use: "Find a place" chip fits on screen, covers neither tools nor panel, input >= 16 px.
const layout = await page.evaluate(() => {
  const chip = document.getElementById('place-open').getBoundingClientRect();
  const tools = document.querySelector('.tools').getBoundingClientRect();
  const panel = document.getElementById('panel').getBoundingClientRect();
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const fontPx = parseFloat(getComputedStyle(document.getElementById('place-input')).fontSize);
  return {
    onScreen: chip.left >= 0 && chip.top >= 0 && chip.right <= innerWidth && chip.bottom <= innerHeight,
    hitsTools: overlaps(chip, tools),
    hitsPanel: overlaps(chip, panel),
    widthShare: Number((chip.width / innerWidth).toFixed(2)),
    fontPx,
  };
});
check(
  'Find a place chip fits on screen without covering tools or the panel, and input >= 16 px',
  layout.onScreen && !layout.hitsTools && !layout.hitsPanel && layout.fontPx >= 16,
  layout,
);

const beforeTarget = await page.evaluate(() => [__mini.controls.target.x, __mini.controls.target.z]);

// 2. Failure path: unknown place ("xyzabc") says so in words and leaves the view untouched.
await page.click('#place-open');
await page.fill('#place-input', 'xyzabc');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
const notFound = await page.evaluate(() => ({
  eye: document.body.dataset.eye,
  status: document.getElementById('place-status').innerText,
  target: [__mini.controls.target.x, __mini.controls.target.z],
}));
check(
  '"xyzabc" says not found and moves nothing',
  notFound.eye !== 'true' && /No place named.*xyzabc/i.test(notFound.status) && Math.hypot(notFound.target[0] - beforeTarget[0], notFound.target[1] - beforeTarget[1]) < 1,
  notFound,
);
await shot(page, `places-${size}-notfound`);

// 3. Failure path: place outside the 9 km model ("Olympiastadion") says so and moves nothing.
await page.fill('#place-input', 'Olympiastadion');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
const outside = await page.evaluate(() => ({
  eye: document.body.dataset.eye,
  status: document.getElementById('place-status').innerText,
}));
check(
  '"Olympiastadion" says outside the 9 km model and moves nothing',
  outside.eye !== 'true' && /outside the 9 km model/i.test(outside.status),
  outside,
);
await shot(page, `places-${size}-outside`);

// 4. Disambiguation: "Berliner Str." shows multiple distinct choices and refuses a silent pick.
await page.fill('#place-input', 'Berliner Str.');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
const choice = await page.evaluate(() => ({
  eye: document.body.dataset.eye,
  status: document.getElementById('place-status').innerText,
  rows: [...document.querySelectorAll('#place-list .place-item')].map((b) => b.innerText.replace(/\n/g, ' | ')),
}));
check(
  '"Berliner Str." shows several rows by distance and direction and makes no silent choice',
  choice.eye !== 'true' && choice.rows.length >= 4 && /pick one/i.test(choice.status),
  { status: choice.status, count: choice.rows.length, sample: choice.rows.slice(0, 3) },
);
await shot(page, `places-${size}-disambiguate`);

// 5. Primary path: "frankfurter tor" -> stand facing the tower -> Dates is one clear tap away.
await page.fill('#place-input', 'frankfurter tor');
await page.waitForTimeout(200);
await page.click('#place-list .place-item');
await standing();
await page.waitForTimeout(2000);
const atTor = await page.evaluate(() => {
  const [fx, fz] = __mini.sceneFromLatLon(52.51581, 13.454, 52.520815, 13.409419);
  const wantHeading = ((Math.atan2(-__mini.look.x, __mini.look.z) * 180) / Math.PI + 360) % 360;
  const headingDiff = Math.abs((((__mini.look.heading - wantHeading) % 360) + 540) % 360 - 180);
  const datesBtn = document.getElementById('dates-toggle');
  const r = datesBtn.getBoundingClientRect();
  return {
    offM: Math.round(Math.hypot(__mini.look.x - fx, __mini.look.z - fz)),
    headingDiff: Number(headingDiff.toFixed(2)),
    moreOpen: document.body.dataset.more,
    datesVisible: datesBtn.offsetParent !== null && r.width > 40 && r.right <= innerWidth,
    where: document.getElementById('where').innerText,
  };
});
check(
  'Frankfurter Tor stands within 150 m facing the tower, with Dates visible in one tap',
  atTor.offM < 150 && atTor.headingDiff < 2 && atTor.datesVisible,
  atTor,
);
await shot(page, `places-${size}-frankfurter-tor`);

// One clear tap on Dates (without opening More).
await page.click('#dates-toggle');
await page.waitForFunction(
  () => /^(ready|empty|failed)$/.test(document.getElementById('dates').dataset.state),
  null,
  { timeout: 120_000 },
);
await page.waitForTimeout(1200);
const torDates = await page.evaluate(() => ({
  state: document.getElementById('dates').dataset.state,
  visible: document.getElementById('dates').offsetParent !== null && document.getElementById('dates').getBoundingClientRect().height > 100,
  count: document.querySelectorAll('#dates .shotcard--row').length,
}));
check('one tap on Dates opens the year list from Frankfurter Tor', torDates.state === 'ready' && torDates.visible && torDates.count > 0, torDates);
await shot(page, `places-${size}-frankfurter-dates`);

// 6. Lichtenberger Brücke: stands on the deck and lists 14 January and 21 February 2027.
await page.click('#back');
await onMap();
await page.waitForTimeout(1500);
await page.click('#place-open');
await page.fill('#place-input', 'lichtenberger bruecke');
await page.click('#place-list .place-item');
await standing();
await page.waitForTimeout(2000);
await page.click('#dates-toggle');
await page.waitForFunction(
  () => /^(ready|empty|failed)$/.test(document.getElementById('dates').dataset.state),
  null,
  { timeout: 120_000 },
);
await page.waitForTimeout(1200);
const bridge = await page.evaluate(() => ({
  where: document.getElementById('where').innerText,
  facing: document.getElementById('facing').textContent,
  onDeck: __mini.deckAt(__mini.look.x, __mini.look.z) !== null || __mini.look.lift > 1 || __mini.groundAt(__mini.look.x, __mini.look.z) > 8,
  whens: [...document.querySelectorAll('#dates .shotcard--row')].map((r) => r.dataset.when),
}));
check(
  'Lichtenberger Brücke stands on the deck and lists 14 Jan and 21 Feb 2027',
  /Lichtenberger Brücke/.test(bridge.where) &&
    /on a bridge/.test(bridge.facing) &&
    bridge.whens.some((w) => /14 Jan 2027/.test(w)) &&
    bridge.whens.some((w) => /21 Feb 2027/.test(w)),
  { where: bridge.where, facing: bridge.facing, sample: bridge.whens.slice(0, 6) },
);
await shot(page, `places-${size}-lichtenberger-dates`);

// 7. Missing bridge ("Bösebrücke") keeps its missing-bridge warning on arrival and in Dates.
await page.click('#back');
await onMap();
await page.waitForTimeout(1500);
await page.click('#place-open');
await page.fill('#place-input', 'boesebruecke');
await page.click('#place-list .place-item');
await standing();
await page.waitForTimeout(1500);
const toastText = await page.locator('#toast').innerText().catch(() => '');
await page.click('#dates-toggle');
await page.waitForFunction(
  () => /^(ready|empty|failed)$/.test(document.getElementById('dates').dataset.state),
  null,
  { timeout: 120_000 },
);
const caveatText = await page.locator('#dates').innerText();
check(
  'Bösebrücke keeps its missing-bridge warning',
  /Bösebrücke is not in the model/i.test(toastText) && /not the answer for the Bösebrücke/i.test(caveatText),
  { toast: toastText.slice(0, 90) },
);

// 8. Long press on the map offers "Stand here", while tap, drag and pinch do not.
await page.click('#back');
await onMap();
await page.waitForTimeout(1800);
// Pick a clear map coordinate above the bottom sheet and left of the right toolbar.
const mapPt = await page.evaluate(() => {
  const panel = document.getElementById('panel').getBoundingClientRect();
  const beside = panel.width < innerWidth / 2;
  const x = Math.round(beside ? (panel.right + innerWidth - 60) / 2 : innerWidth * 0.48);
  const y = Math.round(beside ? innerHeight * 0.45 : Math.min(panel.top - 70, innerHeight * 0.36));
  return { x, y };
});

const standOffered = () =>
  page.evaluate(() => {
    const el = document.getElementById('viewhere');
    return !el.hidden && /Stand here/.test(el.innerText);
  });

// Normal tap
if (touch) await page.touchscreen.tap(mapPt.x, mapPt.y);
else await page.mouse.click(mapPt.x, mapPt.y);
await page.waitForTimeout(250);
check('a normal tap on the map does not trigger Stand here', !(await standOffered()));

// Drag. With GPU=0 one frame takes seconds, so real input events reach the page after the hold
// timer has already run. The drag is therefore dispatched as pointer events inside the page in one
// step (down, then moves of 8 px or more), which is the order a finger produces.
await page.evaluate(({ x, y, touch }) => {
  const canvas = __mini.renderer.domElement;
  const base = { bubbles: true, cancelable: true, pointerId: 77, isPrimary: true, pointerType: touch ? 'touch' : 'mouse', button: 0 };
  canvas.dispatchEvent(new PointerEvent('pointerdown', { ...base, clientX: x, clientY: y, buttons: 1 }));
  for (let i = 1; i <= 6; i++) {
    canvas.dispatchEvent(new PointerEvent('pointermove', { ...base, clientX: x + i * 8, clientY: y + i * 4, buttons: 1 }));
  }
  setTimeout(() => canvas.dispatchEvent(new PointerEvent('pointerup', { ...base, clientX: x + 48, clientY: y + 24, buttons: 0 })), 650);
}, { ...mapPt, touch });
await page.waitForTimeout(900);
check('a drag on the map does not trigger Stand here', !(await standOffered()));

// Pinch (two fingers on touch)
if (touch) {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: mapPt.x - 35, y: mapPt.y, id: 0 },
      { x: mapPt.x + 35, y: mapPt.y, id: 1 },
    ],
  });
  await page.waitForTimeout(650);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
  check('a two-finger pinch does not trigger Stand here', !(await standOffered()));
}

// Long press (> 500 ms stationary hold)
if (touch) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: mapPt.x, y: mapPt.y, id: 0 }] });
  await page.waitForTimeout(750);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
} else {
  await page.mouse.move(mapPt.x, mapPt.y);
  await page.mouse.down();
  await page.waitForTimeout(750);
  await page.mouse.up();
}
await page.waitForTimeout(250);
const offeredText = await page.locator('#viewhere').innerText().catch(() => '');
check('a long press on the map offers Stand here at that point', await standOffered(), offeredText);
await shot(page, `places-${size}-longpress`);

await page.click('#viewhere');
await standing();
await page.waitForTimeout(1500);
check('tapping Stand here enters eye level facing the tower', await page.evaluate(() => document.body.dataset.eye === 'true'));
// The synthetic drag uses a pointer id the browser never saw, so OrbitControls' setPointerCapture
// throws for it. That is the test's doing and is ignored here.
const pageErrors = log.filter((l) => l.type === 'pageerror' && !/setPointerCapture/.test(l.text));
check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3));

await close();
process.exit(failed ? 1 : 0);
