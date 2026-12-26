/**
 * The home page's grid of the next three days' shots: one hero card for the next shot worth
 * taking, with a countdown, then a grid per day. It answers "is anything worth shooting
 * soon?" without the 3D scene: the shots come from the planner's own dayShots.js, the verdicts from the planner's
 * own `shotVerdict` and forecast (`cloudsFor`), and every card is the planner's `shotCard`.
 * The logic of days, order and empty days is in grid.js.
 *
 * Markup it fills: `#next-shots` in src/pages/index.astro. For testing, `?now=2027-06-21T05:30`
 * fixes the clock (grid.js `parseNow`); the forecast still only reaches 16 days from the real
 * today, so further dates show their shots without a verdict.
 */
import { mapDataUrl } from '../lib/mapDataUrl.ts';
import { loadStreets } from '../lib/streets.ts';
import { FIGURE_TARGETS } from '../lib/landmarkStands.ts';
import { loadViewshed } from '../lib/viewshed.ts';
import { drawShotFrame, shotCard } from '../miniature/shotCard.js';
import { formatClock } from '../miniature/time.js';
import { countdown, shotVerdict } from '../miniature/verdict.js';
import { cloudsFor, forecastReach } from '../miniature/weather.js';
import { answer, berlinDate, countsLine, dayLine, dayLink, groupDay, lookAhead, nextWorth, parseNow, planLink, threeDays, withoutContinued } from './grid.js';
import { dayShots, setTowerStreets, towerStreetShot } from '../miniature/dayShots.js';
import { sampleBody } from '../lib/bodyPosition.ts';
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { bestOf, isNight } from './grid.js';
import { WORDS, deCard, deClock, deCountdown, langOf } from './words.js';
import { bodyState } from '../miniature/bodyAt.js';
import { CITY, CITY_VERSION } from '../miniature/config.js';
import { makeNamer } from '../miniature/spotWords.js';
import { standWords, withStand } from './stand.js';

const root = document.getElementById('next-shots');
const answerEl = root.querySelector('[data-answer]');
const fetchedEl = root.querySelector('[data-fetched]');
const list = root.querySelector('[data-list]');
const toggle = root.querySelector('[data-skip-toggle]');
// The page's language: `/` is English, `/de/` German (src/home/words.js).
const lang = langOf(document.documentElement.lang);
const words = WORDS[lang];
const say = words.page;
const etaOf = (t, now) => (lang === 'de' ? deCountdown(t, now) : countdown(t, now));

// The clock: the real one, or one that starts at `?now=` and runs on from there.
const fixed = parseNow(location.search);
const opened = Date.now();
const clock = () => (fixed === null ? Date.now() : fixed + (Date.now() - opened));

// Dark by Berlin's night, as the planner is (grid.js `isNight`), not by the device's setting.
// The page's first script has already guessed it from the hour; this is the sun itself.
const showNight = () => (document.documentElement.dataset.theme = isNight(sampleBody('sun', new Date(clock()), FERNSEHTURM.lat, FERNSEHTURM.lon).alt) ? 'dark' : 'light');
showNight();
setInterval(showNight, 60_000);

/** What is known so far: the data the shots are computed from, the shots, and the forecasts. */
const state = {
  openDays: new Set(), // dates whose every shot is shown, not the best few
  days: [],
  shots: new Map(), // date -> rows of dayShots
  forecasts: new Map(), // date -> the day's forecast, null (failed), or 'none' (out of reach)
  fetchedAt: new Map(), // date -> when its forecast arrived, on the real clock
  ahead: null, // the search past the three days when they have nothing (grid.js `lookAhead`), or null
  shed: undefined, // undefined while loading, null when it failed
  sheds: {}, // the Siegessäule's and the Brandenburger Tor's viewsheds, by id; one that failed is absent
  views: undefined,
  showSkipped: false,
  hero: null,
  namer: null, // the street namer once map.json and roads.bin are in, else null
};

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** The verdict of a shot from its day's forecast, or which kind of none there is. */
function rate(day, forecast = state.forecasts.get(day.date)) {
  // In English: verdict.js reads these, and the German card puts its own words on them.
  const missing = forecast === 'none' ? 'No forecast yet' : forecast === null ? 'No forecast' : 'Forecast loading';
  return (shot) => shotVerdict(forecast && forecast !== 'none' ? forecast : null, day.from, shot.t, { body: shot.body, distanceM: shot.distanceM, missing });
}

/** The three days' forecast as one word: 'loading' until all are in, 'failed' if none came. */
function forecastState() {
  const all = state.days.map((day) => state.forecasts.get(day.date));
  if (all.some((f) => f === undefined)) return 'loading';
  return all.some((f) => f && f !== 'none') ? 'ok' : all.some((f) => f === null) ? 'failed' : 'none';
}

/** When the oldest forecast shown was fetched: "2:05 PM", with its day once that has passed. */
function fetchedLine() {
  const times = state.days.map((day) => state.fetchedAt.get(day.date)).filter(Boolean);
  if (!times.length) return '';
  const t = Math.min(...times);
  const day = berlinDate(t) === berlinDate(Date.now()) ? '' : `${words.date(t)}, `;
  return say.fetched(day + (lang === 'de' ? deClock(t) : formatClock(t)));
}

/** Nothing in the three days: look for the next day that could work, one at a time. */
async function searchAhead() {
  const search = (state.ahead = { status: 'searching' });
  let before = state.shots.get(state.days.at(-1).date);
  const found = await lookAhead({
    now: clock(),
    lang,
    shotsOf: (day) => {
      const rows = dayShots(day.from, { shed: state.shed, views: state.views ?? [], sheds: state.sheds });
      const own = withoutContinued(rows, day.from, before);
      before = rows;
      return own;
    },
    forecastOf: async (day) => {
      await nextFrame();
      return forecastReach(day.date).ok ? cloudsFor(day.date, day.from) : 'none';
    },
    rateOf: rate,
  });
  // The days or the forecast were loaded anew meanwhile: that search counts, not this one.
  if (state.ahead !== search) return;
  state.ahead = found;
  render();
}

/** A shot's card, as a link into the planner at that shot. */
function card(rated, day, { hero = false, now, tag = say.upNext } = {}) {
  const { shot, verdict } = rated;
  // A link: the card names itself (its day, time, shot and verdict) for a screen reader.
  const node = shotCard(shot, verdict, { size: 'card', tag: 'a', day: day.name, onStreet: (s) => location.assign(planLink(towerStreetShot(s))) });
  node.href = planLink(shot);
  if (lang === 'de') germanCard(node, shot, verdict, day);
  addStand(node, shot);
  if (hero) {
    node.classList.add('home-hero');
    // A wider frame for the hero, drawn by the card's own drawing.
    const canvas = node.querySelector('canvas');
    canvas.width = 1120;
    canvas.height = 840;
    drawShotFrame(canvas, shot, verdict);
    node.querySelector('.sc-verdict').prepend(el('em', 'home-upnext', tag));
    const time = node.querySelector('.sc-time');
    time.textContent = `${day.i === 0 ? '' : `${day.name} `}${lang === 'de' ? deCard(shot, verdict).time : formatClock(shot.t)}`;
    time.append(el('small', 'home-eta', etaOf(shot.t, now)));
  }
  return node;
}

/**
 * The planner's card with German words (words.js `deCard`): the same parts, so the card's look
 * and its frame stay the planner's own.
 */
function germanCard(node, shot, verdict, day) {
  const altitudeDeg = shot.kind === 'street' ? bodyState(shot.body, shot.t).altitudeDeg : null;
  const de = deCard(shot, verdict, { day: day.name, altitudeDeg });
  node.lang = 'de';
  const word = node.querySelector('.sc-verdict > b');
  if (word && word.lastChild?.nodeType === Node.TEXT_NODE) word.lastChild.textContent = de.word;
  const why = node.querySelector('.sc-why');
  if (why) why.textContent = de.reason;
  const badge = node.querySelector('.sc-badge');
  if (badge) {
    if (badge.lastChild?.nodeType === Node.TEXT_NODE) badge.lastChild.textContent = de.badge;
    badge.title = de.badgeTitle;
  }
  const name = node.querySelector('.sc-name');
  if (name && de.name) name.textContent = de.name;
  const what = node.querySelector('.sc-what');
  if (what?.lastChild?.nodeType === Node.TEXT_NODE) what.lastChild.textContent = de.what;
  const time = node.querySelector('.sc-time');
  if (time) time.textContent = de.time;
  // The title shows on the hero card only; the planner's English small print is not shown on
  // a card and goes, so the German card reads German to a screen reader too.
  const title = node.querySelector('.sc-title');
  if (title) title.textContent = de.title;
  const detail = node.querySelector('.sc-detail');
  if (detail) detail.textContent = '';
  node.setAttribute('aria-label', de.label);
}

/**
 * The line that says where to stand. It is there from the first paint, empty, so that filling it
 * in later moves nothing; the street data comes after the cards (`loadStreetNames`).
 */
const stands = new WeakMap();
function addStand(node, shot) {
  if (!shot.at) return;
  const line = el('span', 'home-stand');
  stands.set(node, { shot, line, label: node.getAttribute('aria-label') ?? '' });
  node.querySelector('.sc-meta').append(line);
  fillStand(node);
}

/** Fill a card's line once the names are known; with no name close by it stays as it was. */
function fillStand(node) {
  const entry = stands.get(node);
  if (!entry || !state.namer) return;
  const words = standWords(state.namer.atLatLon(...entry.shot.at), lang);
  if (!words) return;
  entry.line.textContent = words;
  entry.line.title = words;
  entry.line.dataset.filled = '';
  node.setAttribute('aria-label', withStand(entry.label, words, lang));
}

/**
 * The street names, fetched only after the cards are drawn, and not at all when the visitor
 * has asked for less data. The same two files the planner reads (browser-cached, shared).
 * Any failure leaves the cards as they are: distance and direction, no street.
 */
let namesStarted = false;
async function loadStreetNames() {
  if (namesStarted || navigator.connection?.saveData) return;
  namesStarted = true;
  try {
    const get = (name) => fetch(`${CITY}${name}${CITY_VERSION}`).then((response) => (response.ok ? response : Promise.reject(new Error(name))));
    const [map, bytes] = await Promise.all([get('map.json').then((r) => r.json()), get('roads.bin').then((r) => r.arrayBuffer())]);
    state.namer = makeNamer(map, new Int16Array(bytes));
    for (const node of list.querySelectorAll('a.shotcard')) fillStand(node);
  } catch {
    // The cards keep distance and direction.
  }
}

function button(text, onClick, className = 'home-chip') {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

function setSkipped(value) {
  state.showSkipped = value;
  render();
}
toggle.addEventListener('click', () => setSkipped(!state.showSkipped));

function render() {
  const now = clock();
  const ready = state.shed !== undefined && state.views !== undefined && state.days.every((day) => state.shots.has(day.date));
  if (!ready) return;
  const groups = state.days.map((day) => groupDay(day, state.shots.get(day.date), rate(day), now));
  const forecast = forecastState();
  const next = nextWorth(groups);
  root.dataset.state = 'ready';
  root.dataset.forecast = forecast;
  // Without the viewshed and the streets nothing is known: that is not "nothing lines up".
  const blind = state.shed === null && state.views === null;
  // Only once every forecast is in: until then a day may still turn out to be worth it.
  const empty = !blind && !next && forecast !== 'loading';
  if (empty && !state.ahead) searchAhead();
  const ahead = empty ? state.ahead : null;
  root.dataset.ahead = ahead?.status ?? 'off';
  state.hero = next ?? ahead?.rated ?? null;
  // The names come after the cards have been painted.
  setTimeout(loadStreetNames, 0);
  fetchedEl.textContent = fetchedLine();
  fetchedEl.hidden = !fetchedEl.textContent;
  answerEl.textContent = blind ? say.blind : answer(groups, forecast === 'none' ? 'failed' : forecast, lang);

  const skipped = groups.reduce((sum, g) => sum + g.skipped.length, 0);
  toggle.hidden = !skipped;
  toggle.setAttribute('aria-pressed', String(state.showSkipped));
  toggle.textContent = state.showSkipped ? say.hideSkipped : say.showSkipped;

  const nodes = [];
  // What could not be loaded is said in words, with a way to try again.
  if (blind) {
    // The forecast has nothing to rate.
  } else if (forecast === 'failed') {
    const note = el('p', 'home-note', say.forecastFailed);
    note.append(button(say.tryAgain, loadForecasts));
    nodes.push(note);
  } else if (forecast === 'none') {
    nodes.push(el('p', 'home-note', say.beyondForecast));
  }
  if (state.shed === null || state.views === null) {
    const note = el('p', 'home-note', blind ? say.cityBlind : state.shed === null ? say.sphereMissing : say.streetsMissing);
    note.append(button(say.tryAgain, loadCity));
    nodes.push(note);
  }
  if (next) nodes.push(card(next, next.day, { hero: true, now }));

  if (ahead?.status === 'found') {
    // Above the card: under it, a laptop's first screen showed the green "Go" without the caveat.
    nodes.push(el('p', 'home-ahead', ahead.rated.verdict.grade ? say.aheadRated : say.aheadUnrated));
    nodes.push(card(ahead.rated, ahead.day, { hero: true, now, tag: say.nextChance }));
  } else if (ahead?.status === 'searching') nodes.push(el('p', 'home-note', say.aheadSearching));
  else if (ahead?.status === 'failed') {
    const note = el('p', 'home-note', say.aheadFailed);
    note.append(button(say.tryAgain, loadForecasts));
    nodes.push(note);
  }

  // Three days with nothing are said once, in the answer above, not in three empty boxes.
  for (const group of blind || (empty && !state.showSkipped) ? [] : groups) {
    const section = el('section', 'home-day');
    const heading = el('h3', 'home-day-name', group.name);
    const small = el('small', '', [group.name === group.weekday ? '' : group.weekday, countsLine(group, lang)].filter(Boolean).join(' · '));
    heading.append(small);
    section.append(heading);
    // The shot that is "Up next" above is not shown a second time as its day's first card.
    const shown = (state.showSkipped ? group.all : group.worth).filter((rated) => rated.shot !== next?.shot);
    if (shown.length) {
      // The day's best few; the rest behind "Show all", a day at a time.
      const open = state.openDays.has(group.date);
      const best = open ? shown : bestOf(shown);
      const grid = el('div', 'home-grid');
      grid.append(...best.map((rated) => card(rated, group)));
      section.append(grid);
      if (shown.length > best.length || open) {
        const more = el('p', 'home-line home-more');
        // The day's whole count, the "Up next" card included, so it agrees with the line above
        // ("10 go"); it said 9 when the tenth was the hero.
        const total = (state.showSkipped ? group.all : group.worth).length;
        const upNext = shown.length < total;
        more.append(button(open ? say.bestOnly : say.showAll(total, group, upNext), () => {
          if (open) state.openDays.delete(group.date);
          else state.openDays.add(group.date);
          render();
        }));
        section.append(more);
      }
    }
    const line = dayLine(group, state.showSkipped, lang);
    if (line) {
      const row = el('p', 'home-line');
      row.append(el('span', '', line.text));
      if (line.hidden) row.append(button(say.showSkipped, () => setSkipped(true)));
      else {
        const link = el('a', 'home-chip', say.openDay);
        link.href = dayLink(group.date);
        row.append(link);
      }
      section.append(row);
    }
    nodes.push(section);
  }
  list.replaceChildren(...nodes);
}

/** The forecast of each of the three days; a failed day says so and can be tried again. */
function loadForecasts() {
  state.ahead = null;
  for (const day of state.days) {
    const had = state.forecasts.get(day.date);
    if (had && had !== 'none') continue;
    if (!forecastReach(day.date).ok) {
      state.forecasts.set(day.date, 'none');
      continue;
    }
    state.forecasts.delete(day.date);
    cloudsFor(day.date, day.from).then((forecast) => {
      state.forecasts.set(day.date, forecast ?? null);
      if (forecast) state.fetchedAt.set(day.date, Date.now());
      render();
    });
  }
  render();
}

// Three days of alignment maths take a moment on a phone: one day per frame, so the page
// stays responsive and the header is painted first.
const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 0));
async function computeShots() {
  state.days = threeDays(clock(), lang);
  let before = [];
  for (const day of state.days) {
    const rows = dayShots(day.from, { shed: state.shed, views: state.views ?? [], sheds: state.sheds });
    state.shots.set(day.date, withoutContinued(rows, day.from, before));
    before = rows;
    await nextFrame();
  }
}

/** The viewshed and the streets, then the shots. Either may fail without taking the other along. */
async function loadCity() {
  root.dataset.state = 'loading';
  state.ahead = null;
  const [shed, views, towerStreets, ...landmarks] = await Promise.allSettled([
    loadViewshed(),
    loadStreets(),
    fetch(mapDataUrl('streets', 'tower-streets.json')).then((response) => response.json()),
    ...FIGURE_TARGETS.map((target) => loadViewshed(target.id)),
  ]);
  // A tower shot with a spot on a tower street says so (dayShots.js); without the list it just doesn't.
  if (towerStreets.status === 'fulfilled') setTowerStreets(towerStreets.value.views);
  state.shed = shed.status === 'fulfilled' ? shed.value : null;
  state.views = views.status === 'fulfilled' ? views.value : null;
  // A landmark whose viewshed did not load has no shots: unchecked ones are not offered.
  state.sheds = Object.fromEntries(FIGURE_TARGETS.map((target, i) => [target.id, landmarks[i].status === 'fulfilled' ? landmarks[i].value : null]).filter(([, value]) => value));
  state.shots.clear();
  await computeShots();
  render();
}

// The countdown runs; a shot that passes, or midnight, brings the grid up to date.
setInterval(() => {
  const now = clock();
  const hero = state.hero;
  const newDay = state.days.length && now >= state.days[0].to;
  if (newDay) {
    state.shots.clear();
    computeShots().then(loadForecasts);
  } else if (hero && hero.shot.t <= now) render();
  else if (hero) {
    const eta = list.querySelector('.home-eta');
    if (eta) eta.textContent = etaOf(hero.shot.t, now);
  }
}, 15_000);

state.days = threeDays(clock(), lang);
loadForecasts();
loadCity();
