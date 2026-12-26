/**
 * The shots of one Berlin day: the rows that `/plan/` lists and the home page's grid shows.
 * One pipeline for both, and nothing here needs the 3D scene: no three.js, no DOM, so the
 * home page loads it without the planner and Node can test it.
 *
 *   computeDayPaths(from, shed)            the day's tower paths, checked against the buildings
 *   computeLandmarkPasses(from, sheds)     the day's passes behind the Siegessäule's Viktoria and
 *                                          the Brandenburger Tor's quadriga (landmarkShots.js)
 *   collectRows(paths, moments, from, f, passes)   every shot of the day, in time order
 *   dayShots(from, { shed, views, sheds })   all of it in one call, from the city data alone
 *   withoutContinued(rows, from, before)   a list of days side by side: drop a midnight repeat
 *   shotKey(row), findShot(rows, key, t)   a shot's name in a link, and the row it names
 *   streetStatus(row, t)                   the eye-level status line under a street shot
 *   shotStillHeld(row, stoodAt, here, t)   whether the ticket's card still names the view
 *
 * A row is a shot for `shotCard` (shotCard.js). It also says where to stand and look, as
 * numbers a link can carry and the planner can fly to: `at` (lat, lon), `look` (heading and
 * pitch, degrees), `lens`, `openAt` (the instant to open at), and for the antenna the bearing
 * and distance of the stretch (`standBearingDeg`, `standDistanceM`). Flying there is the
 * planner's business (`go`, added in daylist.js).
 */
import { getMoonIllumination } from 'suncalc';
import { sampleBody } from '../lib/bodyPosition.ts';
import { applyView, compassPoint, computeDayPath, MIN_MOON_ILLUMINATION } from '../lib/dailyPaths.ts';
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { offsetGeodetic } from '../lib/silhouette.ts';
import { streetMoments } from '../lib/streets.ts';
import { sampleViewshed, VIEW_VISIBLE, VIEW_WATER } from '../lib/viewshed.ts';
import { dayEndOf } from './dayMath.js';
import { formatClock } from './time.js';
import { computeLandmarkPasses, landmarkRows } from './landmarkShots.js';
import { berlinDayStart } from './berlinClock.js';
import { towerStreetAt } from '../lib/towerStreets.ts';

/**
 * The tower streets (public/streets/tower-streets.json), once loaded: a tower shot with a spot on
 * one has the tower down that street too, the best picture the planner can offer. Set by
 * towerStreetsLayer.js before the first rows; a call can pass its own as `flags.towerStreets`.
 */
let towerStreetList = [];
export function setTowerStreets(list) {
  towerStreetList = list ?? [];
}
/** How much a tower shot that is also a tower street counts over one that is not. */
export const TOWER_STREET_SCORE = 1.25;
import { litPercent, moonShows, paleMoon, TREES_BARE, TREES_BARE_NOTE, TREES_IN_WAY, TREES_IN_WAY_NOTE, TREES_IN_WAY_SCORE, TREES_UNCHECKED } from './spectacle.js';
import { bodyAgainstTower, discOverSphere, EYE_HEIGHT, SPHERE_CENTRE_AGL, SPHERE_TOP_AGL, TIP_AGL, towerSentence, visibleMoon } from './towerShots.js';

export { computeLandmarkPasses };

export const BODY_NAME = { sun: 'Sun', moon: 'Moon' };
const rad = (d) => (d * Math.PI) / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const distanceText = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
const bodyAt = (body, t) => sampleBody(body, new Date(t), FERNSEHTURM.lat, FERNSEHTURM.lon);

/** A path checked against the viewshed: each point clear or not, and whether water is why. */
export const pathInView = (path, shed) =>
  applyView(path, (lat, lon) => sampleViewshed(shed, lat, lon) === VIEW_VISIBLE, (lat, lon) => sampleViewshed(shed, lat, lon) === VIEW_WATER);

/**
 * The day's tower paths for the day that starts at `from` (a Berlin midnight, ms): where on
 * the ground the sun and the moon stand behind the tower's sphere, minute by minute, with each
 * point marked clear or not once the viewshed (`shed`, src/lib/viewshed.ts) is given.
 */
/** Whether the tree register puts crowns in a shot's frame from a place; null when that is not known. */
export const treesSeenFrom = (shed) => shed?.treesAt ?? null;
/**
 * The days a viewshed's scene mask and tree list were measured for, or null: `{ from, to }`,
 * Berlin days. Past `to` the lists know nothing of a row's spots, so rows there would open
 * onto unchecked places; none are listed (`collectRows`, flag `covered`).
 */
export const coveredBy = (shed) => shed?.covered ?? null;
/** Whether the day that starts at `from` lies within a covered range (true when there is none). */
export const dayCovered = (from, covered) => !covered || (from >= berlinDayStart(covered.from) - 3_600_000 && from <= berlinDayStart(covered.to) + 3_600_000);
/**
 * A tag for a street's entry in the tree list: how high the body stands down it (to half a
 * degree) and how far off the street's line (to a quarter). The same street has the sun at one
 * degree one week and at four the next, and a quarter of a degree to the side is a different
 * row of crowns: by height alone, 5 of 60 rows on a contact sheet said the wrong thing.
 */
export const streetTreeTag = (bodyAlt, offDeg) => `${Math.round(bodyAlt * 2) / 2}:${Math.round(offDeg * 4) / 4}`;
/** Whether one can stand at a place and see the tower, by the viewshed (not from a building, nor open water); null without one (nothing is known). */
export const towerSeenFrom = (shed) => (shed ? (lat, lon) => sampleViewshed(shed, lat, lon) === VIEW_VISIBLE : null);

export function computeDayPaths(from, shed = null) {
  return ['sun', 'moon']
    .map((body) => computeDayPath({ body, start: new Date(from), end: new Date(dayEndOf(from)), landmark: FERNSEHTURM }))
    .filter((path) => path.body === 'sun' || path.illumination >= MIN_MOON_ILLUMINATION)
    .map((path) => (shed ? pathInView(path, shed) : path))
    .map(visibleMoon);
}

/**
 * Every chance of a day, in time order: the sun or moon behind the tower's sphere, moonrise
 * and moonset behind the antenna, the sun or moon behind the figures on the Siegessäule and
 * the Brandenburger Tor, and street henges. `paths` are `computeDayPaths`'s, `moments` the
 * day's street moments (`streetMoments`, src/lib/streets.ts), `from` the day's start, `passes`
 * `computeLandmarkPasses`'s. `flags` switch kinds and bodies off (`tower`, `landmarks`,
 * `streets`, `sun`, `moon`; all on by default), and `flags.seesTower(lat, lon)` says whether
 * the tower is seen from a place (`towerSeenFrom`); with it, a moon on the antenna is listed
 * only where it can be seen. Each row carries a spectacle score, so a list
 * can rank the big moon over a short henge; a short name (the place); the shot in a few words
 * (`brief`); and for tower and landmark rows where to stand (`stand`), which is all that tells
 * two of them apart.
 */
export function collectRows(paths, moments, from, flags = {}, passes = []) {
  const { tower = true, streets = true, sun = true, moon = true, landmarks = true, seesTower = null, treesAt = null, covered = null, towerStreets = towerStreetList } = flags;
  if (!dayCovered(from, covered)) return [];
  const shown = (item) => (item.body === 'moon' ? moon : sun);
  const rows = [];
  if (tower) {
    for (const path of paths.filter(shown)) {
      // Stretches of the path with a clear view of the tower, each a row. A building in the
      // way for more than three minutes ends a stretch: a row is one pass from one spot, and a
      // stretch joined across gaps read "3:43 PM-6:48 PM (with breaks) · 440 m E", three hours
      // at one distance. Kept only when long enough to get to. Open water does not end one: the
      // shot goes on over the river, and the row stands on a dry spot of it, if there is one.
      const windows = [];
      for (const segment of path.segments) {
        for (const p of segment) {
          if (p.clear === false && !p.water) continue;
          const last = windows[windows.length - 1];
          // (Unchecked paths come in three-minute steps: a gap is anything longer than one.)
          if (last && p.t - last.points[last.points.length - 1].t <= 200_000) last.points.push(p);
          else windows.push({ points: [p] });
        }
      }
      // The spot for an instant, worked out for that instant itself: the path's points between
      // its three-minute solutions are drawn straight and lie metres off.
      const spotAt = (t) => {
        const sky = bodyAt(path.body, t);
        const bearing = (sky.az + 180) % 360;
        const distanceM = (SPHERE_CENTRE_AGL - EYE_HEIGHT) / Math.tan(rad(sky.alt));
        const at = offsetGeodetic(FERNSEHTURM.lat, FERNSEHTURM.lon, 0, bearing, distanceM);
        return { t, sky, bearing, distanceM, lat: at.lat, lon: at.lon, eye: { x: Math.sin(rad(bearing)) * distanceM, y: EYE_HEIGHT, z: -Math.cos(rad(bearing)) * distanceM } };
      };
      const touches = (spot, t) => ['hidden', 'ring', 'edge'].includes(bodyAgainstTower(spot.eye, 0, bodyAt(path.body, t)).state);
      for (const w of windows) {
        if (w.points[w.points.length - 1].t - w.points[0].t < 4 * 60_000) continue;
        const dry = w.points.filter((p) => !p.water);
        if (!dry.length) continue;
        const first = dry[0];
        const lastPoint = dry[dry.length - 1];
        // The row's instant: the one nearest the middle of the stretch whose spot the viewshed
        // lets see the tower and the tree register shows no crowns from; the nearest that sees
        // the tower when trees stand in every one.
        const middle = (first.t + lastPoint.t) / 2;
        const spots = dry
          // Every second point is enough, but not where water leaves only a few.
          .filter((p, i) => i % 2 === 0 || dry.length < w.points.length)
          .sort((a, b) => Math.abs(a.t - middle) - Math.abs(b.t - middle))
          .map((p) => spotAt(p.t))
          .filter((spot) => spot.sky.alt >= 1 && (!seesTower || seesTower(spot.lat, spot.lon)));
        if (!spots.length) continue;
        // The row's own spots: up to eleven minutes of the pass, nearest its middle first. The
        // row stands on the first of them the tree register leaves clear; the planner tries the
        // rest; the sweep measures them all (scripts/adversarial/rows.mjs).
        const own = spots.filter((spot, i, all) => all.findIndex((o) => Math.abs(o.t - spot.t) < 60_000) === i).slice(0, 11);
        const treed = (spot) => treesAt?.(spot.lat, spot.lon, spot.t) ?? 0;
        const mid = own.find((spot) => treed(spot) === 0) ?? own.find((spot) => treed(spot) === 1) ?? own[0];
        const align = mid.t;
        const over = discOverSphere(mid.distanceM);
        const sky = mid.sky;
        // What the pass is from that spot at that instant, by the rule the eye-level line and
        // "From here" use (bodyAgainstTower): behind the sphere or a ring round it. One sentence
        // for it everywhere (towerSentence). The ground there is not known here and is taken
        // level with the tower's foot.
        const seen = bodyAgainstTower(mid.eye, 0, sky).state;
        const state = ['hidden', 'ring', 'edge'].includes(seen) && !(path.body === 'moon' && seen === 'hidden') ? seen : path.body === 'moon' || over > 1 ? 'ring' : 'hidden';
        // The stretch from that spot: the minutes the disc is on the sphere.
        // In whole minutes, as "From here" counts them from the same spot: the first and the
        // last whole minute the disc is on it (26 November 2026: the row began 8:29, at some
        // second of that minute, where "From here" began 8:30).
        const minute = Math.round(align / 60_000) * 60_000;
        let start = touches(mid, minute) ? minute : align;
        let end = start;
        while (align - start < 30 * 60_000 && touches(mid, start - 60_000)) start -= 60_000;
        while (end - align < 30 * 60_000 && touches(mid, end + 60_000)) end += 60_000;
        // Other spots serve other minutes: said when the stretch of them is long.
        const others = lastPoint.t - first.t > 20 * 60_000 ? ` · other spots ${formatClock(first.t)}–${formatClock(lastPoint.t)}` : '';
        rows.push({
          t: align,
          start,
          until: end,
          body: path.body,
          kind: 'tower',
          landmark: 'fernsehturm',
          short: 'TV tower',
          where: 'sphere',
          state,
          stand: `${distanceText(mid.distanceM)} ${compassPoint(mid.bearing)}`,
          brief: state === 'edge' ? `${BODY_NAME[path.body]} at TV tower’s edge` : path.body === 'moon' ? 'Moon behind TV tower' : state === 'ring' ? 'Sun ring at TV tower' : 'Sun behind TV tower',
          distanceM: mid.distanceM,
          // The closer the tower, the larger the body behind it: the spectacle, scored.
          // A pass that only touches the sphere's edge counts as From here counts it: 1.3 and 1.
          score: state === 'edge' ? (path.body === 'moon' ? 1.3 : 1) : path.body === 'moon' ? Math.min(2.4, 1.5 * over) : state === 'ring' ? 1.8 : 1.2,
          title: towerSentence(path.body, state, over),
          // Every row's small print starts with its own minute; its stretch follows.
          detail: `${formatClock(align)} · ${formatClock(start)}–${formatClock(end)} · ${distanceText(mid.distanceM)} ${compassPoint(mid.bearing)} of the tower · ${Math.round(sky.alt)}° up${others}`,
          openAt: align,
          at: [mid.lat, mid.lon],
          look: [sky.az, Math.max(0, sky.alt)],
          lens: 200,
          // Other minutes of the same pass, each with the spot the disc is behind the sphere
          // from at that minute: for the planner to try, tree-clear ones first and nearest in
          // time, when its full-detail check finds the row's own spot blocked (pointer.js).
          alternates: own
            .filter((spot) => spot !== mid)
            .sort((a, b) => treed(a) - treed(b))
            .map((spot) => ({ t: spot.t, at: [spot.lat, spot.lon] })),
          // For joining neighbours (below): the stretch of minutes its spots serve.
          span: [first.t, lastPoint.t],
        });
        // The tower down a street as well: a minute of the pass whose spot stands on a tower
        // street. The spot moves sideways across a street at up to 15 m a minute, so the pass
        // is walked in 20-second steps, out from the row's own minute both ways, as long as
        // the body stays up: the planner's unchecked paths run on through the night, and a
        // window of them can hold the next days' passes too (3 December 2026: the badge of the
        // 2:10 PM row opened the planner at 2:11 PM two days on). The nearest minute wins.
        if (towerStreets.length) {
          let best = null;
          for (const step of [-20_000, 20_000]) {
            for (let t = align; t >= first.t && t <= lastPoint.t; t += step) {
              const spot = spotAt(t);
              if (spot.sky.alt < 1) break;
              if (best && Math.abs(t - align) >= Math.abs(best.t - align)) break;
              if (seesTower && !seesTower(spot.lat, spot.lon)) continue;
              const street = towerStreetAt(spot.lat, spot.lon, towerStreets);
              if (street) {
                best = { street, spot, t };
                break;
              }
            }
          }
          if (best) {
            const row = rows[rows.length - 1];
            const t = Math.round(best.t / 60_000) * 60_000;
            row.towerStreet = { name: best.street.name, t, at: [best.spot.lat, best.spot.lon], look: [best.spot.sky.az, Math.max(0, best.spot.sky.alt)], fit: best.street.fit };
            row.score *= TOWER_STREET_SCORE;
            row.alternates.push({ t, at: row.towerStreet.at });
          }
        }
      }
    }
  }
  // Moonrise and moonset behind the antenna: the moon low, more than half lit, and visible
  // round the thin mast from a few kilometres out.
  if (tower && moon) {
    // Which days have the shot goes by the moon at the day's noon; what a row prints is the
    // moon of its own minute (litPercent), as every other list prints it.
    if (getMoonIllumination(new Date(from + 43_200_000)).fraction >= 0.5) {
      let open = null;
      const windows = [];
      // A pass across midnight is one shot: looked for from two hours before the day to two
      // after, whole, and listed on the day its opening minute falls in. Cut at midnight it
      // read "11:45 PM–12:00 AM" one day and came again the next (10 and 11 September 2027).
      const PAST_MIDNIGHT = 2 * 3_600_000;
      for (let t = from - PAST_MIDNIGHT; t <= dayEndOf(from) + PAST_MIDNIGHT; t += 5 * 60_000) {
        const p = bodyAt('moon', t);
        const low = p.alt >= 1 && p.alt <= 8;
        if (low && !open) windows.push((open = { start: t, end: t, samples: [] }));
        if (low) {
          open.end = t;
          open.samples.push({ t, ...p });
        } else open = null;
      }
      for (const w of windows) {
        if (w.samples.length < 2) continue;
        const rising = w.samples[w.samples.length - 1].alt > w.samples[0].alt;
        const middle = w.samples[Math.floor(w.samples.length / 2)];
        const reach = (h, alt) => Math.min(9000, (h - EYE_HEIGHT) / Math.tan(rad(alt)));
        const near = reach(SPHERE_TOP_AGL, Math.max(...w.samples.map((p) => p.alt)));
        const far = reach(TIP_AGL, Math.min(...w.samples.map((p) => p.alt)));
        // The minute to open at and the place to stand for it. At each minute the moon is behind
        // the antenna only from a stretch of the line through the tower (nearer, it stands over
        // the tip; further, behind the sphere), and the stretch moves out as the moon sinks. The
        // row opens at the minute nearest the middle of the pass that has a place on its stretch
        // from which the tower is seen (`seesTower`, the viewshed); a pass with none is not a
        // shot and is not listed. Before, the row opened at the middle of the pass on a spot found
        // along the whole line: 6.9 km out on 24 December 2026, facing a wall, the moon 1.3
        // degrees over the tip.
        let stand = null;
        for (const sample of [...w.samples].sort((a, b) => Math.abs(a.t - middle.t) - Math.abs(b.t - middle.t))) {
          const from = reach(SPHERE_TOP_AGL, sample.alt);
          const to = reach(TIP_AGL, sample.alt);
          if (to - from < 50) continue;
          const bearing = (sample.az + 180) % 360;
          const place = (d) => offsetGeodetic(FERNSEHTURM.lat, FERNSEHTURM.lon, 0, bearing, d);
          // On the mast, and off the sphere: what the eye-level line will call "behind the
          // antenna" (bodyAgainstTower), with the ground there taken 10 m either way since the
          // row does not know it. A spot near the stretch's inner end had the moon's edge on
          // the sphere: the row said antenna, the line "at the edge of the sphere".
          const onMast = (d, side = 0) => {
            const x = Math.sin(rad(bearing)) * d + Math.cos(rad(bearing)) * side;
            const z = -Math.cos(rad(bearing)) * d + Math.sin(rad(bearing)) * side;
            return [-10, 0, 10].every((lift) => bodyAgainstTower({ x, y: EYE_HEIGHT + lift, z }, 0, sample).state === 'antenna');
          };
          // From the middle of the stretch outward both ways, so the moon sits well on the mast.
          const spots = [];
          const aside = [];
          // Every 10 m: the places the tower shows from are often a gap a house wide, and at
          // 40 m the pass of 18 November 2027 (moonrise, 9:20 PM, 2.6 km WSW) had none.
          const STEP_M = 10;
          const steps = Math.floor((to - from) / 2 / STEP_M);
          for (let k = 0; k <= steps; k++) {
            for (const d of k ? [(from + to) / 2 - k * STEP_M, (from + to) / 2 + k * STEP_M] : [(from + to) / 2]) {
              if (!onMast(d)) continue;
              const spot = place(d);
              if (!seesTower || seesTower(spot.lat, spot.lon)) spots.push({ d, spot });
              // And five metres to either side of the line, where the moon still sits on the
              // mast: the gap the tower shows through is often beside the line, not on it
              // (18 November 2027, moonrise). Tried after the line's own.
              for (const side of [-5, 5]) {
                if (!onMast(d, side)) continue;
                const beside = offsetGeodetic(spot.lat, spot.lon, 0, (bearing + 90) % 360, side);
                if (!seesTower || seesTower(beside.lat, beside.lon)) aside.push({ d, spot: beside });
              }
            }
          }
          spots.push(...aside);
          if (!spots.length) continue;
          // The row's own spots: the one nearest the middle and up to eleven others, well
          // apart. The row stands on the first of them the tree register leaves clear; the
          // others are for the planner to try when its full-detail check finds that one blocked
          // (pointer.js): the viewshed knows buildings on a 5 m grid, the scene knows more.
          const own = [spots[0]];
          for (const c of spots.slice(1)) {
            if (own.length < 12 && own.every((o) => Math.abs(o.d - c.d) >= 120)) own.push(c);
          }
          // With few on the line, the ones beside it too.
          for (const c of aside) if (own.length < 6 && !own.includes(c) && own.every((o) => Math.hypot(o.d - c.d, 0) >= 30 || o === c)) own.push(c);
          const treed = (c) => treesAt?.(c.spot.lat, c.spot.lon, sample.t) ?? 0;
          own.sort((a, b) => treed(a) - treed(b));
          const ds = spots.map((c) => c.d);
          stand = { sample, bearing, range: [Math.min(...ds), Math.max(...ds)], out: own[0].d, spot: own[0].spot, others: own.slice(1) };
          break;
        }
        if (!stand || stand.sample.t < from || stand.sample.t >= dayEndOf(from)) continue;
        const { sample: mid, bearing } = stand;
        rows.push({
          // The row's time is the minute it opens at; the stretch itself is in the detail, and
          // the shot has passed only when the stretch has.
          t: mid.t,
          start: w.start,
          until: w.end,
          body: 'moon',
          kind: 'tower',
          landmark: 'fernsehturm',
          short: 'TV antenna',
          where: 'antenna',
          // Where the row opens, not where the stretch begins: "1.6 km+" stood on rows that open
          // 6 km out. The stretch is in the small print.
          stand: `${distanceText(stand.out)} ${compassPoint(bearing)}`,
          brief: `${rising ? 'Moonrise' : 'Moonset'} on TV antenna`,
          distanceM: stand.out,
          state: 'antenna',
          score: 2,
          title: `${rising ? 'Moonrise' : 'Moonset'} behind the TV tower\u2019s antenna`,
          detail: `${formatClock(mid.t)} \u00b7 ${formatClock(w.start)}\u2013${formatClock(w.end)} \u00b7 ${distanceText(stand.out)} ${compassPoint(bearing)} of the tower${distanceText(stand.range[0]) === distanceText(stand.range[1]) ? '' : ` (anywhere ${distanceText(stand.range[0])}\u2013${distanceText(stand.range[1])} on that line)`} \u00b7 ${litPercent(mid.t)}% lit`,
          openAt: mid.t,
          at: [stand.spot.lat, stand.spot.lon],
          look: [mid.az, Math.max(0, mid.alt)],
          lens: 400,
          standBearingDeg: bearing,
          standDistanceM: stand.out,
          // Where along the line the moon is behind the antenna at `openAt`, metres from the tower.
          standRange: stand.range,
          // Other spots on the same line at the same minute (lat, lon), for the planner to try
          // if this one turns out blocked.
          standOthers: stand.others.map((c) => [c.spot.lat, c.spot.lon]),
        });
      }
    }
  }
  // The sun or moon behind the Viktoria and the quadriga: rows of the tower's kind with their
  // own landmark, so every list, card and link takes them as it takes the tower's.
  if (landmarks) rows.push(...landmarkRows(passes, { sun, moon, treesAt }));
  if (streets) {
    const seen = new Set();
    // The longest views are the ones worth a trip; the rest still show on the map and slider.
    // Equal lengths (a street's two directions) go by time, so the twelve kept are the same
    // whatever order the moments come in: `/plan/` hands them over by time, `/map` by body.
    for (const m of [...moments].filter(shown).sort((a, b) => b.view.lengthM - a.view.lengthM || a.peak - b.peak || a.body.localeCompare(b.body))) {
      const key = `${m.view.name}${m.body}`;
      if (seen.has(key) || seen.size >= 12) continue;
      seen.add(key);
      rows.push({
        t: m.peak,
        until: m.to,
        body: m.body,
        kind: 'street',
        short: m.view.name,
        brief: `${BODY_NAME[m.body]} down ${m.view.name}`,
        compact: `${BODY_NAME[m.body]} \u00b7 ${m.view.name}`,
        distanceM: m.view.lengthM,
        score: Math.min(1.6, m.view.lengthM / 800),
        title: `${BODY_NAME[m.body]} down ${m.view.name}`,
        detail: `${formatClock(m.peak)} \u00b7 street henge: the ${BODY_NAME[m.body].toLowerCase()} down the street \u00b7 ${distanceText(m.view.lengthM)} long \u00b7 ${Math.round(m.bodyAlt)}\u00b0 up`,
        openAt: m.peak,
        at: m.view.from ? [m.view.from.lat, m.view.from.lon] : null,
        look: [m.view.bearingDeg, clamp(m.bodyAlt * 0.9, 0, 12)],
        treeTag: streetTreeTag(m.bodyAlt, ((((bodyAt(m.body, m.peak).az - m.view.bearingDeg) % 360) + 540) % 360) - 180),
        lens: 85,
        moment: m,
      });
    }
  }
  joinNeighbours(rows);
  const listed = rows.filter((row) => {
    // A moon the sky of its minute does not show is not a shot (spectacle.js `moonShows`).
    if (row.body === 'moon' && !moonShows(row.t)) return false;
    // A street whose near end lies outside the 9 km of the model opens onto nothing: its
    // houses are not there to be seen or checked.
    if (row.kind === 'street' && row.at && !inModel(row.at[0], row.at[1])) return false;
    return true;
  });
  for (const row of listed) {
    // The moon by day counts for less, whatever it is behind or down (spectacle.js).
    row.score *= paleMoon(row.body, row.t);
    // Trees: unchecked everywhere; where the register shows them across the shot, said, and in
    // leaf scored down. A street too: its own trees line it, and whether they cross the sun
    // from where the planner would stand is measured like any other shot (keyed by how high
    // the body stands down it). Out of leaf they are bare: said, and not scored, unless bare
    // they still cover most of the disc (src/lib/season.ts).
    const level = row.at ? (treesAt?.(row.at[0], row.at[1], row.openAt ?? row.t, row.treeTag) ?? 0) : 0;
    if (level === 2) {
      row.caution = TREES_IN_WAY;
      row.trees = true;
      row.detail = `${row.detail} \u00b7 ${TREES_IN_WAY_NOTE}`;
      row.score *= TREES_IN_WAY_SCORE;
    } else if (level === 1) {
      row.caution = TREES_BARE;
      row.bareTrees = true;
      row.detail = `${row.detail} \u00b7 ${TREES_BARE_NOTE}`;
    } else if (!row.caution) row.caution = TREES_UNCHECKED;
    // Last, after the joins and the trees: the street, and the minute its spot holds.
    if (row.towerStreet) row.detail = `${row.detail} \u00b7 tower down ${row.towerStreet.name} at ${formatClock(row.towerStreet.t)}`;
  }
  listed.sort((a, b) => a.t - b.t);
  return listed;
}

/**
 * Two sphere rows that are one pass told twice: the same body, the same words for the place,
 * and stretches that touch. They arise where a minute or two between them is blocked, thirty
 * metres apart (1 November 2027: 11:31 and 11:45, both "500 m N"). One row stays: the one that
 * scores higher, else the earlier; the other's spots become its alternates and the stretch of
 * minutes they serve between them is said as its "other spots".
 */
function joinNeighbours(rows) {
  const spheres = rows.filter((row) => row.where === 'sphere').sort((a, b) => a.t - b.t);
  for (let i = 0; i + 1 < spheres.length; i++) {
    const a = spheres[i];
    const b = spheres[i + 1];
    if (a.body !== b.body || a.stand !== b.stand || a.state !== b.state) continue;
    if (b.start > a.until + 5 * 60_000) continue;
    const [keep, drop] = b.score > a.score ? [b, a] : [a, b];
    keep.alternates = [...(keep.alternates ?? []), { t: drop.openAt, at: drop.at }, ...(drop.alternates ?? [])];
    if (drop.towerStreet && !keep.towerStreet) {
      keep.towerStreet = drop.towerStreet;
      keep.score *= TOWER_STREET_SCORE;
    }
    keep.span = [Math.min(keep.span[0], drop.span[0]), Math.max(keep.span[1], drop.span[1])];
    const others = ` \u00b7 other spots ${formatClock(keep.span[0])}\u2013${formatClock(keep.span[1])}`;
    keep.detail = keep.detail.includes(' \u00b7 other spots ') ? keep.detail.replace(/ \u00b7 other spots [^\u00b7]*$/, others) : `${keep.detail}${others}`;
    rows.splice(rows.indexOf(drop), 1);
    spheres.splice(spheres.indexOf(drop), 1);
    i--;
  }
}

/** The model reaches 9 km from the tower each way (scripts/miniature/build_city.mjs). */
const MODEL_HALF_M = 9000;
function inModel(lat, lon) {
  const north = rad(lat - FERNSEHTURM.lat) * 6_371_000;
  const east = rad(lon - FERNSEHTURM.lon) * 6_371_000 * Math.cos(rad(FERNSEHTURM.lat));
  return Math.abs(north) <= MODEL_HALF_M && Math.abs(east) <= MODEL_HALF_M;
}

/**
 * A day's rows without those that only continue a pass from the evening before. Rows are
 * collected a day at a time, so a moon that is low across midnight is one row late in the
 * evening and a second at 00:00 the next day: side by side in a list of days that reads as two
 * shots. A row that starts at its day's very start is dropped when the day before has the same shot
 * (place, body, kind) still running at midnight (`until`). For lists of several days only: a
 * day looked at alone keeps its 00:00 row, which is all it has of that pass.
 */
export function withoutContinued(rows, from, dayBefore = []) {
  return rows.filter((row) => (row.start ?? row.t) !== from || !dayBefore.some((b) => b.kind === row.kind && b.body === row.body && b.short === row.short && (b.until ?? b.t) >= from - 60_000));
}

/**
 * A shot's name in a link (`?shot=`): which kind and body, and for a street its name.
 * "sphere-sun", "sphere-moon", "antenna-moon", "viktoria-sun", "quadriga-moon",
 * "street-sun:Sonnenallee".
 */
export const shotKey = (row) => (row.kind === 'street' ? `street-${row.body}:${row.short}` : `${row.where ?? 'sphere'}-${row.body}`);

/**
 * The row a link's `shot` names among a day's rows, or null: the one of that kind, body and
 * street whose minute is nearest the linked instant `t`, within three hours (a tower shot can
 * come twice a day; the link's time says which).
 */
export function findShot(rows, key, t) {
  let best = null;
  for (const row of rows) {
    if (shotKey(row) !== key) continue;
    const off = Math.min(Math.abs(row.t - t), Math.abs((row.openAt ?? row.t) - t));
    if (off <= 3 * 3_600_000 && (!best || off < best.off)) best = { row, off };
  }
  return best ? best.row : null;
}

/**
 * A tower row's shot from its tower-street spot (`row.towerStreet`), for a tap on the badge:
 * the same pass, at the minute and on the spot where the tower stands down that street too.
 * Its `streetSpot` tells a link to stand there (grid.js `planLink`, `here=1`) rather than
 * search from the row's own spot. Null for a row without one.
 */
export function towerStreetShot(row) {
  const street = row?.towerStreet;
  if (!street) return null;
  return {
    ...row,
    t: street.t,
    openAt: street.t,
    start: Math.min(row.start ?? street.t, street.t),
    until: Math.max(row.until ?? street.t, street.t),
    at: street.at,
    look: street.look ?? row.look,
    stand: `on ${street.name}`,
    alternates: [],
    streetSpot: true,
  };
}

/** How far one may walk from where a shot's card was put up, and how long before or after it, and it is still that shot. */
export const SHOT_HELD_M = 40;
export const SHOT_HELD_MS = 10 * 60_000;
/**
 * Whether the card on the eye-level ticket still names what is on screen: `row` is the shot,
 * `stoodAt` where one stood when its card went up and `here` where one stands now (scene
 * metres, { x, z }), `t` the clock. Walk further than 40 m or move the clock more than ten
 * minutes outside the shot's stretch, and it is another view: the ticket, the address and the
 * calendar entry must stop calling it that shot.
 */
export function shotStillHeld(row, stoodAt, here, t) {
  if (Math.hypot(here.x - stoodAt.x, here.z - stoodAt.z) > SHOT_HELD_M) return false;
  const start = row.kind === 'street' ? (row.moment?.from ?? row.t) : (row.start ?? row.t);
  const end = row.until ?? row.t;
  return t >= Math.min(start, row.t) - SHOT_HELD_MS && t <= Math.max(end, row.t) + SHOT_HELD_MS;
}

/**
 * What the eye-level status line says of a street shot at the instant `t`: the body down the
 * street now, in so many minutes, or so many minutes ago. `row` is a street row; the result is
 * the words, the line's state ('now' or 'soon') and the instant a tap on it goes to (the
 * peak), or null for a row that is not a street's. The line under a street shot spoke only
 * of the tower ("Nothing lines up with the tower from here") while the sun stood in the street.
 */
export function streetStatus(row, t) {
  const m = row?.kind === 'street' ? row.moment : null;
  if (!m) return null;
  const what = `${BODY_NAME[m.body]} down ${m.view.name}`;
  if (t >= m.from - 30_000 && t <= m.to + 30_000) return { text: `${what} now`, state: 'now', body: m.body, jumpTo: null };
  const minutes = Math.max(1, Math.round(Math.abs((t < m.from ? m.from : m.to) - t) / 60_000));
  const span = minutes >= 120 ? `${Math.round(minutes / 60)} h` : `${minutes} min`;
  return {
    text: t < m.from ? `${what} in ${span} (${formatClock(m.peak)})` : `${BODY_NAME[m.body]} was down ${m.view.name} ${span} ago (${formatClock(m.peak)})`,
    state: 'soon',
    body: m.body,
    jumpTo: m.peak,
  };
}

/**
 * The street henges of the day that starts at `from`, sun and moon, by time. A henge that runs
 * across midnight is one moment: it is looked for from two hours before the day to two after,
 * whole, and belongs to the day its peak falls in. Cut at midnight it was a row at 23:59 on
 * one day and the same street again at 00:00 on the next (12 and 13 February 2027).
 */
export function streetMomentsOfDay(views, from) {
  const to = dayEndOf(from);
  const pad = 2 * 3_600_000;
  return ['sun', 'moon']
    .flatMap((body) => streetMoments(views, body, from - pad, to + pad, FERNSEHTURM.lat, FERNSEHTURM.lon))
    .filter((m) => m.peak >= from && m.peak < to)
    .sort((a, b) => a.peak - b.peak);
}

/**
 * Every shot of the day that starts at `from`, from the city data alone: `shed` is the tower's
 * viewshed (src/lib/viewshed.ts), `views` the street views (src/lib/streets.ts), `sheds` the
 * other landmarks' viewsheds by id (`siegessaeule`, `brandenburger-tor`). Without a viewshed
 * nothing says where a landmark can be seen from, so no rows are given for it: an unchecked
 * standing point is not offered as a shot.
 */
export function dayShots(from, { shed = null, views = [], sheds = {}, treesAt = treesSeenFrom(shed), covered = coveredBy(shed) } = {}) {
  const moments = streetMomentsOfDay(views, from);
  return collectRows(shed ? computeDayPaths(from, shed) : [], moments, from, { tower: Boolean(shed), seesTower: towerSeenFrom(shed), treesAt, covered }, computeLandmarkPasses(from, sheds));
}
