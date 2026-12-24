/**
 * Planning: the coming three days' shots as cards, each a real moment, ranked by weather and
 * spectacle. A tap on a card flies there, already set to that minute. The same three days
 * give the panel its one line, the next shot (peek.js). The panel's other list, "This day",
 * is daylist.js; the tabs above them switch `data-mode` between plan and shoot.
 */
import { streetMoments } from '../lib/streets.ts';
import { sampleBody } from '../lib/bodyPosition.ts';
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { phaseName } from '../lib/moonPhase.ts';
import { getMoonIllumination } from 'suncalc';
import { dayEndOf, daysFrom, moonOfDay, openingList, wallMinute } from './dayMath.js';
import { streetMomentsOfDay, withoutContinued } from './dayShots.js';
import { GRADE_WEIGHT, moreStreets, PER_DAY, pickTop } from './spectacle.js';
import { shotCard } from './shotCard.js';
import { formatClock, formatDay, weekdayShort } from './time.js';
import { params } from './config.js';
import { cloudsAt, cloudsFor, forecastReach, visibilityAt } from './weather.js';
import { countdown, shotVerdict } from './verdict.js';
import { layers, switchedOff } from './chrome.js';
import { dateDayStart, dateInput, dayStart, setDay, setMinute } from './clock.js';
import { iconEl } from './icons.js';
import { moonSvg } from './bodies.js';
import { collectRows, emptyNote, filterHint, openShot, openStreetSpot, renderDayList, shotRow } from './daylist.js';
import { computeDayPaths, getViewshed, landmarkShedCount } from './plan.js';
import { renderPeek } from './peek.js';
import { onPeek } from './sheet.js';
import { renderSparkstrip } from './sparkstrip.js';
import { app, invalidate } from './state.js';

const panel = document.getElementById('plancards');
const strip = document.getElementById('sparkstrip');
const planHead = document.getElementById('plan-head');
const tabs = document.querySelectorAll('.tabs [data-mode]');
const DAYS = 3;

/** The days the plan speaks of, in the city's time: real today, not the day being explored. */
const svDate = (from) => new Date(from).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const realToday = () => dateDayStart(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }));

const moonDisc = document.getElementById('moon-head-disc');
const moonText = document.getElementById('moon-head-text');
let moonHeadDate = '';
/** The header's moon: today's phase as a little disc, and when it rises and sets tonight —
 * the plan's moon cards mean most when the moon is up and more than a sliver. */
function renderMoonHead() {
  const from = realToday();
  const sv = svDate(from);
  if (sv === moonHeadDate) return;
  moonHeadDate = sv;
  const mid = new Date(from + 43_200_000);
  const moon = getMoonIllumination(mid);
  // Tonight's moon, as it stands high in a dark sky: the phase is what this line is about.
  moonDisc.innerHTML = moonSvg({ fraction: moon.fraction, waxing: moon.waxing ?? moon.phase < 0.5, altitudeDeg: 40, sunAltitudeDeg: -18, size: 18, glow: false });
  // Berlin's day, midnight to midnight (dayMath.js): suncalc's own day is UTC's and misses a
  // rise or set in Berlin's first hour or two.
  const times = moonOfDay(sv);
  const rise = times.rise ? formatClock(times.rise) : '';
  const set = times.set ? formatClock(times.set) : '';
  const phase = `${phaseName(moon.fraction, moon.waxing)} ${Math.round(moon.fraction * 100)}%`;
  // Rise and set as the set's two signs, with the words for a screen reader.
  moonText.replaceChildren(phase);
  if (rise) moonText.append(' · ', iconEl('rise', { size: 14, label: 'rises' }), rise);
  if (set) moonText.append(' · ', iconEl('set', { size: 14, label: 'sets' }), set);
  if (!rise && !set) moonText.append(` · ${sampleMoonUp(mid) ? 'up all day' : 'down all day'}`);
  moonText.title = `${phase}${rise ? `, rises ${rise}` : ''}${set ? `, sets ${set}` : ''}`;
}
/** Whether the moon stands above the horizon at midday. */
function sampleMoonUp(when) {
  return sampleBody('moon', when, FERNSEHTURM.lat, FERNSEHTURM.lon).alt > 0;
}

/**
 * Which of the panel's two views is up: the coming three days (plan: the overview strips and
 * the best shots of each day) or this day (shoot: the day view with its timeline, and every
 * shot of the day). One timeline at a time.
 */
export function setPanelMode(mode) {
  document.body.dataset.mode = mode;
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.mode === mode));
  if (mode === 'plan') renderPlanCards();
  else renderDayList();
}
for (const tab of tabs) tab.addEventListener('click', () => setPanelMode(tab.dataset.mode));

for (const chip of planHead.querySelectorAll('[data-filter]')) {
  chip.addEventListener('click', () => {
    app.planFilter = chip.dataset.filter;
    renderPlanCards();
  });
}

// A link that names a spot or a look is someone arriving for a shot: that day's list, not
// the coming days. On a timeout, so the first paint (and the city fetches) are not stuck
// behind the three days of alignment math.
// `view=day` opens the day view outright (a link to one day's light; the measuring scripts).
// So does a link to the map on another day: with the coming days beside it, the map showed
// 21 January, the list this week, and nothing on the screen named the day of the map.
setTimeout(() => setPanelMode(openingList(params, dateInput.value, svDate(Date.now()))), 0);

/** Under the coming three days, when the map is on another day: which one, and a tap opens it. */
const otherDay = document.getElementById('other-day');
otherDay.addEventListener('click', () => setPanelMode('shoot'));
function showOtherDay() {
  const within = daysFrom(svDate(realToday()), DAYS).some((day) => day.date === dateInput.value);
  otherDay.hidden = within;
  if (!within) otherDay.textContent = `The map shows ${formatDay(dayStart())}. Open that day`;
}

// The afternoon moves under an open panel: today's now-marker drifts and shots pass, so
// re-grade on a slow beat, and keep the countdown honest in between.
setInterval(renderPlanCards, 5 * 60_000);
setInterval(showPeek, 30_000);
// Standing in the street the plan is out of sight and waits; back on the map it catches up.
new MutationObserver(() => {
  if (document.body.dataset.eye !== 'true') renderPlanCards();
}).observe(document.body, { attributes: true, attributeFilter: ['data-eye'] });

/** The next shot of the three days, kept so the countdown can tick without the maths. */
let next = null;
let nextSentence = undefined;
let peekDay = svDate(Date.now());
function showPeek() {
  const now = Date.now();
  // Past midnight "Wed 8:35 AM" is today's 8:35, and "Today" is another day: work it out anew
  // at once, not at the next five-minute round.
  if (svDate(now) !== peekDay) {
    peekDay = svDate(now);
    return renderPlanCards();
  }
  if (next && next.row.t <= now) return renderPlanCards();
  renderPeek(next, now, nextSentence);
}
// On a wide screen the line is a heading: a click shows that shot's day and minute.
onPeek(() => {
  if (!next) return;
  if (svDate(next.from) !== dateInput.value) setDay(svDate(next.from));
  setPanelMode('shoot');
  setMinute(next.row.t);
  invalidate();
});

/** The day's sky at an instant as a verdict in words; without a forecast, which kind of none. */
function verdictAt(day, from, row) {
  const date = svDate(from);
  const missing = !forecastReach(date).ok ? 'No forecast yet' : retryAfter.has(date) ? 'No forecast' : 'Forecast loading';
  return shotVerdict(day, from, row.t, { body: row.body, distanceM: row.distanceM, missing });
}

/** The same reading as a short note, in the weather line's words. */
function noteAt(day, from, t) {
  if (!day) return '';
  const minutes = wallMinute(t, svDate(from));
  const c = cloudsAt(day, minutes);
  const cover = Math.round(100 * Math.max(c.low, c.mid, c.high));
  const vis = visibilityAt(day, minutes);
  const view = vis < 20_000 ? ` · ${(Math.round(vis / 100) / 10).toFixed(1).replace(/\.0$/, '')} km view` : '';
  return ` · ${cover < 10 ? 'clear sky' : `${cover}% cloud${c.low > 0.6 ? ', low' : ''}`}${view}`;
}

/** Cloud forecasts by day, resolved once and kept; a late arrival redraws the cards. A failed
 * one is not asked for again for a minute and redraws nothing: a redraw would ask again at
 * once, and with the forecast service down that went round as fast as the network answered. */
const forecasts = new Map();
const retryAfter = new Map();
const RETRY_MS = 60_000;
function forecastFor(from) {
  const date = svDate(from);
  if (!forecasts.has(date) && (retryAfter.get(date) ?? 0) <= Date.now()) {
    forecasts.set(date, null);
    cloudsFor(date, from).then((day) => {
      if (day) {
        forecasts.set(date, day);
        renderPlanCards();
      } else {
        forecasts.delete(date);
        retryAfter.set(date, Date.now() + RETRY_MS);
      }
    });
  }
  return forecasts.get(date) ?? null;
}

/** The collected rows of one day, kept per day and data state so a redraw only re-grades. */
const rowsMemo = new Map();
function rowsFor(from, now) {
  const shed = getViewshed();
  const key = [
    svDate(from),
    shed ? 'shed' : 'raw',
    app.views.length,
    layers.tower ? 1 : 0,
    layers.streets ? 1 : 0,
    layers.sun ? 1 : 0,
    layers.moon ? 1 : 0,
    layers.landmarks === false ? 0 : 1,
    landmarkShedCount(),
  ].join('|');
  if (!rowsMemo.has(key)) {
    const views = app.views ?? [];
    const to = dayEndOf(from);
    // The selected day's paths are already built for the map; only the other days need solving.
    const paths = from === dayStart() && app.dayPaths.length ? app.dayPaths : computeDayPaths(from, shed);
    const moments = streetMomentsOfDay(views, from);
    rowsMemo.set(key, collectRows(paths, moments, from, { tower: layers.tower, streets: layers.streets, moon: layers.moon }));
    // Keep the memo from growing across day changes and layer flips.
    if (rowsMemo.size > 8) rowsMemo.delete(rowsMemo.keys().next().value);
  }
  const rows = rowsMemo.get(key);
  // Still to come: a shot with a stretch counts until the stretch ends.
  return now === null ? rows : rows.filter((row) => (row.until ?? row.t) > now);
}

const weekday = (from) => weekdayShort(from);
const dayName = (from, i) =>
  i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(from).toLocaleDateString('en-GB', { timeZone: 'Europe/Berlin', weekday: 'long' });

/** The cards: three days, each its best few moments, the best weather and the biggest
 * spectacle first. */
export function renderPlanCards() {
  // Not before the city's streets and the day's paths are in (three days of alignment maths
  // would run twice), and not while standing in the street, where the plan is out of sight.
  if (!app.dayReady || document.body.dataset.eye === 'true') return;
  const now = Date.now();
  const days = daysFrom(svDate(realToday()), DAYS);
  renderMoonHead();
  const filter = app.planFilter ?? 'all';
  for (const chip of planHead.querySelectorAll('[data-filter]')) {
    chip.setAttribute('aria-pressed', String(chip.dataset.filter === filter));
  }
  const blocks = [];
  let total = 0;
  for (let i = 0; i < DAYS; i++) {
    // Each day from its own midnight: a day is 23 or 25 hours when the clocks change.
    const { from, to } = days[i];
    // Days side by side: a pass that runs across midnight is one shot, shown on the evening
    // it starts (dayShots.js `withoutContinued`). "This day" keeps its 00:00 row.
    const rows = withoutContinued(rowsFor(from, i === 0 ? now : null), from, i > 0 ? rowsFor(days[i - 1].from, null) : []).filter((row) => filter === 'all' || row.body === filter);
    const day = forecastFor(from);
    // A poor sky is not a shot: over 75% cloud or grey soup hides the disc entirely. The
    // strip still shows those days — light and cloud are exactly what a covered week is for
    // glancing at — but they earn no cards and no ticks.
    // The day's few: henges on parallel streets as one, kinds mixed where scores are close
    // (spectacle.js `pickTop`). A henge that stands for others says so in its small print.
    const picks = pickTop(
      rows
        .map((row) => {
          const verdict = verdictAt(day, from, row);
          return { ...row, verdict, grade: verdict.grade };
        })
        .filter((row) => row.grade !== 'poor'),
      PER_DAY,
      (row) => GRADE_WEIGHT[row.grade ?? 'fair'] * row.score,
      // By the clock: the list's first row is then the next shot, as the one line above it says.
      true,
    );
    total += picks.length;
    blocks.push({ from, to, i, picks, day, rows: rows.length, name: dayName(from, i), now: i === 0 ? now : null, cards: picks.length > 0 });
  }
  // The one line: the earliest of the picks, whichever day it falls on.
  const first = blocks.flatMap((block) => block.picks.map((row) => ({ row, from: block.from, verdict: row.verdict, day: block.i === 0 ? '' : block.name, dayShort: block.i === 0 ? '' : weekday(block.from) }))).sort((a, b) => a.row.t - b.row.t)[0];
  next = first ?? null;
  nextSentence = blocks.some((block) => block.rows > 0)
    ? 'Skip the next three days: too much cloud for a shot'
    : switchedOff() ? `No shots to show: ${switchedOff()} switched off` : 'Nothing lines up in the next three days';
  renderPeek(next, now, nextSentence);
  if (document.body.dataset.mode !== 'plan') return;
  showOtherDay();
  const flyTo = (row, from, open = openShot) => {
    // The flight presets the slider to the shot's minute, on the shot's day: bring the day
    // along first, or setMinute clamps a Tomorrow shot into tonight.
    if (svDate(from) !== dateInput.value) setDay(svDate(from));
    setPanelMode('shoot');
    open(row, row.verdict);
  };
  // The "Tower street" badge: the same, from the shot's spot on the tower street.
  const toStreet = (row, from) => () => flyTo(row, from, openStreetSpot);
  const stripHandlers = {
    onTick: flyTo,
    // A day's name opens that day: its own light, weather and shots, on the day view.
    onDay: (from) => {
      if (svDate(from) !== dateInput.value) setDay(svDate(from));
      setPanelMode('shoot');
      invalidate();
    },
  };
  // The strip keeps its three days even when nothing is shootable: the light and the cloud
  // are the answer to "when, then?".
  renderSparkstrip(strip, blocks, stripHandlers);
  if (!total) {
    // Two different nothings: the geometry has none, or the cloud hides what there is.
    const what = filter === 'all' ? 'shots' : `${filter} shots`;
    const cloudy = blocks.some((block) => block.rows > 0);
    const text = cloudy
      ? `Skip: too much cloud for the ${blocks.reduce((sum, block) => sum + block.rows, 0)} ${what} that line up in the next three days. Open a day above to see them, or tap a ring on the map to stand at one of today's spots.`
      : `No ${what} line up in the next three days. Try another day.`;
    panel.replaceChildren(cloudy ? Object.assign(document.createElement('p'), { className: 'muted', textContent: text }) : emptyNote(text));
    return;
  }
  // The cards, as on the home page (the November panel spec, "Home: a grid of shots"): the
  // next shot wide, with its countdown, then each day's best few as a grid of frames. A tap on a
  // card flies there; the "Tower street" badge flies to the street spot.
  const card = (row, from, name, { hero = false } = {}) => {
    const shot = { ...row, detail: row.detail + noteAt(blocks.find((b) => b.from === from)?.day, from, row.t) };
    const node = shotCard(shot, row.verdict, { size: 'card', day: name, onStreet: toStreet(row, from), ...(hero ? { pixels: [960, 600] } : {}) });
    node.addEventListener('click', () => flyTo(row, from));
    if (hero) {
      node.classList.add('plan-hero');
      node.querySelector('.sc-verdict').prepend(Object.assign(document.createElement('em'), { className: 'plan-upnext', textContent: 'Up next' }));
      const time = node.querySelector('.sc-time');
      time.textContent = `${name === 'Today' ? '' : `${name} `}${formatClock(row.t)}`;
      time.append(Object.assign(document.createElement('small'), { className: 'plan-eta', textContent: countdown(row.t, now) }));
    }
    return node;
  };
  // A henge that stands for others on parallel streets: the others are a tap away, as rows.
  const others = (row, from, day) => {
    if (!row.others?.length) return [];
    const more = Object.assign(document.createElement('button'), { type: 'button', className: 'more-streets', textContent: moreStreets(row) });
    more.setAttribute('aria-expanded', 'false');
    const list = Object.assign(document.createElement('div'), { className: 'more-streets-list', hidden: true });
    more.addEventListener('click', () => {
      if (!list.childElementCount) list.append(...row.others.map((other) => shotRow({ ...other, detail: other.detail + noteAt(day, from, other.t) }, verdictAt(day, from, other), () => flyTo({ ...other, verdict: verdictAt(day, from, other) }, from), toStreet({ ...other, verdict: verdictAt(day, from, other) }, from))));
      list.hidden = !list.hidden;
      more.setAttribute('aria-expanded', String(!list.hidden));
    });
    return [more, list];
  };
  const hero = next ? card(next.row, next.from, blocks.find((b) => b.from === next.from).name, { hero: true }) : null;
  panel.replaceChildren(
    ...(hero ? [hero, ...others(next.row, next.from, blocks.find((b) => b.from === next.from).day)] : []),
    ...blocks
      .filter((block) => block.cards)
      .flatMap(({ from, picks, day, name }) => {
        // The shot "Up next" above is not shown a second time in its day.
        const shown = picks.filter((row) => row !== next?.row);
        if (!shown.length) return [];
        const heading = Object.assign(document.createElement('div'), { className: 'plan-day', textContent: name });
        heading.dataset.date = svDate(from);
        const grid = Object.assign(document.createElement('div'), { className: 'plan-grid' });
        grid.append(...shown.map((row) => card(row, from, name)));
        return [heading, grid, ...shown.flatMap((row) => others(row, from, day))];
      }),
    ...filterHint(),
  );
}
