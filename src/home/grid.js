/**
 * The home grid's logic: which three days, which shots are still to come, which are worth
 * taking, which one is next, and what an empty day says. Pure: no DOM, testable in Node.
 *
 * A "rated" shot is `{ shot, verdict }`: a row of `dayShots` (shots.js) and what `shotVerdict`
 * (src/miniature/verdict.js) says of it. A verdict's grade is 'good' (Go), 'fair' (Maybe),
 * 'poor' (Skip) or null (no forecast). Skip is hidden until asked for; a shot without a
 * forecast is shown, since nothing says it is not worth taking.
 */
import { shotKey, withoutContinued } from '../miniature/dayShots.js';
import { berlinDayStart, wallMinutesOf } from '../miniature/berlinClock.js';
import { dayPicks } from '../miniature/spectacle.js';
import { WORDS, langOf, weekdayName } from './words.js';

export const DAYS = 3;

/**
 * Night in Berlin: the sun more than 3 degrees under the horizon, the planner's own line
 * (src/miniature/lighting.js `app.night`). Both pages are dark by it and by nothing else: the
 * planner at the minute its clock shows, this page now. The device's dark setting is not asked,
 * so the two never disagree at noon. `sunAltitudeDeg` is the sun's altitude at the instant.
 */
export const NIGHT_BELOW_DEG = -3;
export const isNight = (sunAltitudeDeg) => sunAltitudeDeg < NIGHT_BELOW_DEG;
const ZONE = 'Europe/Berlin';

/** The Berlin date of an instant, as 2026-11-24. */
export const berlinDate = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: ZONE });

/** The date `n` days after a date, both as 2026-11-24. */
export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * A fixed "now" from the address, for testing, or null: `?now=2027-06-21T05:30` is that time
 * on the Berlin clock; with a zone (`Z`, `+02:00`) or as milliseconds it is that instant.
 */
export function parseNow(search) {
  const value = new URLSearchParams(search).get('now');
  if (!value) return null;
  if (/^\d{11,}$/.test(value)) return Number(value);
  const wall = value.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{1,2}):(\d{2}))?$/);
  if (wall) return berlinDayStart(wall[1]) + (Number(wall[2] ?? 12) * 60 + Number(wall[3] ?? 0)) * 60_000;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

/** Today, tomorrow and the day after on the Berlin calendar: date, bounds, and its names in `lang`. */
export function threeDays(now, lang = 'en') {
  return Array.from({ length: DAYS }, (_, i) => dayAhead(now, i, lang));
}

/** The day `i` days from now, 0 being today. Past the three days its name is its date: "Tue 29 Dec". */
export function dayAhead(now, i, lang = 'en') {
  const w = WORDS[langOf(lang)];
  const date = addDays(berlinDate(now), i);
  const from = berlinDayStart(date);
  const weekday = weekdayName(from, lang);
  return { i, date, from, to: berlinDayStart(addDays(date, 1)), weekday, name: i === 0 ? w.today : i === 1 ? w.tomorrow : i < DAYS ? weekday : w.date(from) };
}

/** How many days on the search for the next chance goes: past the 16 of the forecast, and an end. */
export const AHEAD_DAYS = 30;

/**
 * When the three days have nothing worth taking: the first day after them that could work, and
 * its next shot. `shotsOf(day)` gives a day's rows, `forecastOf(day)` (async) its forecast,
 * 'none' past the forecast's reach, or null when it did not load; `rateOf(day, forecast)` the
 * rating function of `groupDay`. Returns `{ status, rated, day }`:
 * - 'found': a shot of grade Go or Maybe, or the first one past the forecast, without a grade.
 * - 'failed': a forecast on the way did not load. Which day is next is then not known, and no
 *   later day is named in its place.
 * - 'none': nothing in `AHEAD_DAYS` days.
 */
export async function lookAhead({ now, lang = 'en', shotsOf, forecastOf, rateOf }) {
  for (let i = DAYS; i < AHEAD_DAYS; i++) {
    const day = dayAhead(now, i, lang);
    const forecast = await forecastOf(day);
    if (!forecast) return { status: 'failed' };
    const rated = nextWorth([groupDay(day, shotsOf(day), rateOf(day, forecast), now)]);
    if (rated) return { status: 'found', rated, day };
  }
  return { status: 'none' };
}

// A list of days side by side drops the midnight repeat of a pass: the rule is the planner's too.
export { withoutContinued };

/** Whether a rated shot is worth taking: anything but Skip. */
export const worthTaking = (rated) => rated.verdict?.grade !== 'poor';

/**
 * One day of the grid: its shots still to come, in time order, split into those worth taking
 * and those skipped, with the counts for its heading. `rate(shot)` gives the verdict.
 */
export function groupDay(day, shots, rate, now) {
  const all = shots
    .filter((shot) => (shot.until ?? shot.t) > now && shot.t >= day.from && shot.t < day.to)
    .sort((a, b) => a.t - b.t)
    .map((shot) => ({ shot, verdict: rate(shot) }));
  const worth = all.filter(worthTaking);
  const skipped = all.filter((r) => !worthTaking(r));
  const count = (grade) => all.filter((r) => (r.verdict?.grade ?? null) === grade).length;
  return {
    ...day,
    // How many line up on the day at all, passed ones included: tells "none left" from "none".
    lined: shots.filter((shot) => shot.t >= day.from && shot.t < day.to).length,
    all,
    worth,
    skipped,
    counts: { go: count('good'), maybe: count('fair'), skipped: skipped.length, unrated: count(null) },
  };
}

/** The next shot worth taking across the days, or null. */
export function nextWorth(groups) {
  // The planner's rule (spectacle.js `dayPicks`): the earliest of the few each day shows, not
  // the earliest of everything, so "Up next" here and the planner's one line name one shot.
  return (
    groups
      .flatMap((g) => dayPicks(g.worth.map((r) => ({ row: r.shot, grade: r.verdict?.grade }))).map((pick) => ({ ...g.worth.find((r) => r.shot === pick.source), day: g })))
      .sort((a, b) => a.shot.t - b.shot.t)[0] ?? null
  );
}


/** Why a day's skipped shots are skipped, each reason once, the commonest first. */
export function skipReasons(group) {
  const tally = new Map();
  for (const r of group.skipped) if (r.verdict?.reason) tally.set(r.verdict.reason, (tally.get(r.verdict.reason) ?? 0) + 1);
  return [...tally].sort((a, b) => b[1] - a[1]).map(([reason]) => reason);
}

/** Why skipped, as words joined into a list in `lang`: "rain likely and overcast". */
const whyOf = (reasons, w) => w.reasons(reasons.map(w.reason));

/** A day's heading, small print: "2 go · 1 maybe · 3 skipped". */
export function countsLine(group, lang = 'en') {
  const { go, maybe, skipped, unrated } = group.counts;
  const c = WORDS[langOf(lang)].counts;
  const parts = [[go, c.go], [maybe, c.maybe], [unrated, c.unrated], [skipped, c.skipped]];
  return parts.filter(([n]) => n).map(([n, word]) => `${n} ${word(n)}`).join(' · ');
}

/**
 * What a day says beside or in place of its cards, or null when every shot is shown:
 * `{ text, hidden }`, `hidden` the number of skipped shots a tap would show.
 */
export function dayLine(group, showSkipped = false, lang = 'en') {
  const w = WORDS[langOf(lang)];
  if (!group.all.length) return { text: group.lined ? w.noneLeft(group.i === 0) : w.noneLined, hidden: 0 };
  if (showSkipped || !group.skipped.length) return null;
  const why = whyOf(skipReasons(group), w);
  const hidden = group.skipped.length;
  if (!group.worth.length) return { text: w.nothingWorth(why), hidden };
  return { text: w.moreHidden(hidden, why), hidden };
}

/**
 * The answer to "is anything worth shooting in the next three days?", in a sentence.
 * `forecast` is 'ok', 'loading' or 'failed' for the three days together.
 */
export function answer(groups, forecast = 'ok', lang = 'en') {
  const w = WORDS[langOf(lang)];
  const a = w.answer;
  const total = groups.reduce((sum, g) => sum + g.all.length, 0);
  if (!total) return a.none;
  if (forecast === 'loading') return `${a.lined(total)} ${a.loading}`;
  const rated = groups.reduce((sum, g) => sum + g.counts.go + g.counts.maybe + g.counts.skipped, 0);
  if (!rated) return `${a.lined(total)} ${a.unrated}`;
  const go = groups.reduce((sum, g) => sum + g.counts.go, 0);
  const maybe = groups.reduce((sum, g) => sum + g.counts.maybe, 0);
  if (!go && !maybe) {
    const why = whyOf(skipReasons({ skipped: groups.flatMap((g) => g.skipped) }).slice(0, 3), w);
    return a.nothingWorth(why);
  }
  const days = groups.filter((g) => g.counts.go + g.counts.maybe > 0).map(a.day);
  const what = [go ? `${go} ${w.counts.go(go)}` : '', maybe ? `${maybe} ${w.counts.maybe(maybe)}` : ''].filter(Boolean).join(', ');
  return a.yes(what, days.length === DAYS ? a.allDays : w.listed(days));
}

/**
 * The address that opens a shot in `/plan/`: its day, its time on the Berlin clock (minutes,
 * to five seconds, as the planner writes its own links), and the standing point with the
 * look and the lens, which the planner opens at eye level (src/miniature/link.js).
 */
export function planLink(shot) {
  const t = shot.openAt ?? shot.t;
  const date = berlinDate(t);
  const time = String(Math.round(wallMinutesOf(date, t) * 12) / 12).replace(/(\.\d{3})\d+$/, '$1');
  let query = `date=${date}&time=${time}`;
  if (shot.at && shot.look) {
    const heading = Math.round((((shot.look[0] % 360) + 360) % 360) * 10) / 10;
    query += `&at=${shot.at[0].toFixed(6)},${shot.at[1].toFixed(6)}&look=${heading},${Math.round(shot.look[1] * 10) / 10}&lens=${Math.round(shot.lens ?? 50)}&cam=ff`;
  }
  // Which shot it is, so the planner opens it as its own card would (link.js): it searches for
  // a clear spot and shows the shot's card. `at` and `look` stay, for a planner that finds no such row.
  // A tower-street spot (dayShots.js `towerStreetShot`) is the spot to stand on, not a start for a search.
  if (shot.streetSpot && shot.at) query += '&here=1';
  if (shot.kind) query += `&shot=${encodeURIComponent(shotKey(shot)).replace(/%3A/g, ':').replace(/%20/g, '+')}`;
  return `/plan/?${query}`;
}

/** How many cards a day shows before "Show all": the page was 47 to 58 cards, 13,000 px on a phone. */
export const DAY_BEST = 4;
/**
 * A day's best few, in time order: the `count` highest scores (a shot's `score` is its
 * spectacle, dayShots.js), a later one winning a tie no more than an earlier one. All of them
 * when there are no more than `count`.
 */
export function bestOf(rated, count = DAY_BEST) {
  if (rated.length <= count) return rated;
  const kept = new Set([...rated].sort((a, b) => (b.shot.score ?? 0) - (a.shot.score ?? 0) || a.shot.t - b.shot.t).slice(0, count));
  return rated.filter((r) => kept.has(r));
}

/** The address that opens a day in `/plan/`, at noon. */
export const dayLink = (date) => `/plan/?date=${date}&time=720`;
