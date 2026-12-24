/**
 * More dates for where you stand, over the next twelve months: when the sun or moon lines up
 * with the street you are in ("Down this street"), and when it passes behind the TV tower from
 * this very spot ("Behind the tower from here"). Each date is checked against the buildings
 * before it is listed. Picking one sets the day and time and turns you to face it.
 *
 * This file searches and words the dates; fromHereView.js shows them ("From here": the best
 * as shot cards, the year by month).
 */
import * as THREE from 'three';
import { getMoonIllumination } from 'suncalc';
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { LIGHT_PHASE_NAMES, lightPhaseOf } from '../lib/lightPhases.ts';
import { EYE_HEIGHT, latLonFromScene } from './eye.js';
import { formatClock, formatDay, formatSeconds } from './time.js';
import { discOverSphere, gridConvergenceDeg } from './towerShots.js';
import { setDay, setFine, setMinute } from './clock.js';
import * as fromHere from './fromHereView.js';
import { look, turnTo } from './eyeLevel.js';
import { TARGETS } from './targets.js';
import { berlinDayEnd } from './berlinClock.js';
import { coveredBy } from './dayShots.js';
import { getViewshed } from './plan.js';
import { treeLevel, treeMeasures } from './shotVisibility.js';
import { clearView, deckAt, fineAlong } from './sightlines.js';
import { app, toDirection } from './state.js';
import { place } from './share.js';
import { missingBridgeAt, missingBridgeSearch } from './bridgesMissing.js';

const YEAR_MS = 365 * 86_400_000;
const MAX_ROWS = 40;
/** The street you stand in, as one of the things searched (the landmarks go by their ids). */
const STREET = 'street';
/** Standing this close to a street's centre line counts as standing in it, metres. */
const IN_STREET_M = 30;
/** Walking further than this makes the list out of date, metres. */
const MOVED_M = 25;

const toggle = document.getElementById('dates-toggle');
const list = document.getElementById('dates');
let worker = null;
let nextId = 1;
const pending = new Map();
let searched = null;
let watch = 0;

/** A worker that has said nothing for this long is taken for lost, ms: a year's search posts every few hundred. */
const SILENT_MS = 15_000;
let silence = 0;

/** The worker is gone (it did not load, it threw, it went silent): every search waiting on it fails, and the next starts a new one. */
function lost(why) {
  clearTimeout(silence);
  worker?.terminate();
  worker = null;
  for (const [id, done] of pending) {
    pending.delete(id);
    done.reject(new Error(why));
  }
}

function search(job) {
  if (!worker) {
    worker = new Worker(new URL('./dates.worker.js', import.meta.url), { type: 'module' });
    // A worker whose file does not arrive (offline, blocked) only ever says so here.
    worker.onerror = (event) => {
      // Handled here, in words on the list: not also an uncaught error on the page.
      event?.preventDefault?.();
      lost(event?.message || 'the search could not be loaded');
    };
    worker.onmessageerror = () => lost('the search\u2019s answer could not be read');
  }
  const listen = () => {
    clearTimeout(silence);
    if (pending.size) silence = setTimeout(() => lost('the search did not answer'), SILENT_MS);
  };
  worker.onmessage = ({ data }) => {
    // The year's search says how far it is while it runs.
    if (data.progress !== undefined) return listen(), fromHere.progress(data.progress);
    const done = pending.get(data.id);
    pending.delete(data.id);
    listen();
    if (data.error) done?.reject(new Error(data.error));
    else done?.resolve(data.result);
  };
  const id = nextId++;
  worker.postMessage({ id, ...job });
  const answer = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
  listen();
  return answer;
}

/** The street you stand in, facing the way you look if both directions are near. */
function streetHere() {
  let best = null;
  for (const view of app.views) {
    const [ax, az] = view.a;
    const [bx, bz] = view.b;
    const dx = bx - ax;
    const dz = bz - az;
    const f = THREE.MathUtils.clamp(((look.x - ax) * dx + (look.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const d = Math.hypot(ax + dx * f - look.x, az + dz * f - look.z);
    if (d > IN_STREET_M) continue;
    const turn = Math.abs(((((view.bearingDeg - look.heading) % 360) + 540) % 360) - 180);
    if (!best || turn < best.turn) best = { view, turn };
  }
  return best?.view ?? null;
}

const dayOf = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const dateLabel = formatDay;

/** A pass as its span on the clock: "19:32\u201319:35", or one time when it is a single minute. */
export const passText = (s) => (s.end > s.start ? `${formatClock(s.start)}\u2013${formatClock(s.end)}` : formatClock(s.peak));
/** When the body crosses the landmark's axis, to the second, where the search found it. */
const crossingText = (s) => (Number.isFinite(s.align) && s.end > s.start ? ` \u00b7 on the axis ${formatSeconds(s.align)}` : '');

/**
 * A date as fromHereView.js takes it: when (`title`, the date and the time), the small print,
 * `go`, and under `shot` what tells the card which picture it is.
 */
const row = ({ body, t, title, detail, go, distanceM = null, shot }) => ({ body, t, when: title, detail, go, distanceM, ...shot });

/** What one search found, gathered before it is shown: its dates, and what there is to say. */
function section(heading, note) {
  return {
    heading,
    shots: [],
    /** Dates that line up here, but behind a building: "nothing" would be wrong for them. */
    hidden: 0,
    notes: note ? [note] : [],
    append(item) {
      (typeof item === 'string' ? this.notes : this.shots).push(item);
    },
  };
}

const paragraph = (text) => text;

const describeLight = (body, t, lat, lon) => {
  const parts = [LIGHT_PHASE_NAMES[lightPhaseOf(t, lat, lon)]];
  if (body === 'moon') parts.push(`${Math.round(getMoonIllumination(new Date(t)).fraction * 100)}% lit`);
  return parts.join(' · ');
};

/** Search from where you stand and fill the list. */
async function refresh() {
  const spot = { x: look.x, z: look.z, lift: look.lift ?? 0 };
  searched = spot;
  const [lat, lon] = latLonFromScene(spot.x, spot.z, FERNSEHTURM.lat, FERNSEHTURM.lon);
  // From the whole minute: the search steps a minute at a time from its start, so a start on
  // the second of the click moved every row's minute with it (adversarial finding 3).
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const street = streetHere();
  // Under a bridge the model lacks, the year is the ground's, not the deck's: that stays with the answer.
  const missing = spot.lift < 1 ? missingBridgeAt(lat, lon) : null;
  fromHere.begin([...(street ? [{ id: STREET, heading: `Down ${street.name}` }] : []), ...TARGETS.map((target) => ({ id: target.id, heading: target.heading }))], refresh, missing ? missingBridgeSearch(missing) : null, { lat, lon, place: place(), fly: look.mode === 'drone' ? spot.lift : 0 });

  const base = app.groundAt(0, 0);
  const eye = { x: spot.x, y: app.groundAt(spot.x, spot.z) + EYE_HEIGHT + spot.lift, z: spot.z };
  // The sun and moon are worked out where you stand, from true north; the scene's north is
  // the tower's, so the search is told how far the two differ here.
  const northOffsetDeg = gridConvergenceDeg(lat, lon, FERNSEHTURM.lon);
  // No further than the days the shots are checked for (dayShots.js `coveredBy`), as every list.
  const covered = coveredBy(getViewshed());
  const searchEnd = covered ? Math.min(now + YEAR_MS, berlinDayEnd(covered.to)) : now + YEAR_MS;
  const towerJob = search({ kind: 'tower', eye, base, lat, lon, northOffsetDeg, start: now, end: searchEnd });
  const streetJob = street
    ? search({ kind: 'street', view: { bearingDeg: street.bearingDeg, skylineDeg: street.skylineDeg, toleranceDeg: street.toleranceDeg, from: { lat, lon } }, start: now, end: searchEnd })
    : null;
  // Their answers are read further down, after the buildings along the sightlines are loaded.
  // A search that fails before then (the worker did not load) is told there, in words on the
  // list; marked as looked after here, so it is not also an unhandled rejection on the page.
  towerJob.catch(() => {});
  streetJob?.catch(() => {});

  // Full detail for the checks: toward each landmark, and down the street.
  const direction = new THREE.Vector3();
  for (const target of TARGETS) {
    const dx = target.x - spot.x;
    const dz = target.z - spot.z;
    const flat = Math.hypot(dx, dz);
    await fineAlong(spot.x, spot.z, toDirection(direction, 0, 0).set(dx, 0, dz).normalize(), Math.max(20, flat - 40));
  }
  if (street) await fineAlong(spot.x, spot.z, toDirection(new THREE.Vector3(), street.bearingDeg, 0), 1500);
  // On a bridge the detail just loaded has its own deck, up to a metre off the one stood on so far:
  // from the old height the sight ran into the new deck, and the Lichtenberger Brücke got
  // "Buildings hide all 12 dates" from a spot that sees the tower (24 December 2026). 0 lets the
  // check stand on the deck as it is now; in the air or on a roof the height is one's own.
  const checkLift = look.mode !== 'drone' && deckAt(spot.x, spot.z) !== null ? 0 : spot.lift;

  if (streetJob) {
    streetJob.then(
      (passes) => {
        if (searched !== spot) return;
        const open = passes.filter((p) => clearView(spot.x, spot.z, toDirection(direction, p.bodyAz, p.bodyAlt), 3000, checkLift));
        const box = section(`Down ${street.name}`);
        if (!passes.length) box.append(paragraph('Neither the sun nor a well-lit moon lines up with this direction of the street in the next 12 months. Try facing the other way.'));
        box.hidden = passes.length - open.length;
        if (passes.length && !open.length) box.append(paragraph(`All ${passes.length} dates are hidden by buildings from this spot. Try further along the street.`));
        for (const p of open.slice(0, MAX_ROWS)) {
          box.append(
            row({
              shot: { kind: 'street', view: { heading: street.bearingDeg, pitch: THREE.MathUtils.clamp(p.bodyAlt * 0.9, 0, 12), t: p.peak }, place: street.name, lengthM: street.lengthM, altDeg: p.bodyAlt },
              body: p.body,
              t: p.peak,
              title: `${dateLabel(p.peak)} · ${formatClock(p.peak)}`,
              detail: `${p.body === 'sun' ? 'Sun' : 'Moon'} down the street · ${Math.round(p.bodyAlt)}° up · ${describeLight(p.body, p.peak, lat, lon)}`,
              go: () => {
                setDay(dayOf(p.peak));
                setMinute(p.peak);
                setFine(true);
                turnTo(street.bearingDeg, THREE.MathUtils.clamp(p.bodyAlt * 0.9, 0, 12));
              },
            }),
          );
        }
        if (open.length > MAX_ROWS) box.append(paragraph(`The next ${MAX_ROWS} of ${open.length} dates.`));
        if (open.length && open.length < passes.length) box.append(paragraph(`${passes.length - open.length} more hidden by buildings from this spot.`));
        fromHere.result(STREET, box);
      },
      (error) => searched === spot && fromHere.result(STREET, { heading: `Down ${street.name}`, failed: error.message }),
    );
  }

  towerJob.then(
    (shots) => {
      if (searched !== spot) return;
      for (const target of TARGETS) {
        const mine = shots.filter((s) => s.target === target.id);
        const dx = target.x - spot.x;
        const dz = target.z - spot.z;
        const flat = Math.hypot(dx, dz);
        // Stop the check short of the landmark, which would otherwise count as in the way.
        const open = mine.filter((s) => clearView(spot.x, spot.z, toDirection(direction, s.az, s.alt), Math.max(20, flat - 40) / Math.cos(THREE.MathUtils.degToRad(s.alt)), checkLift));
        const box = section(target.heading);
        if (!mine.length) box.append(paragraph(typeof target.none === 'function' ? target.none(flat) : target.none));
        box.hidden = mine.length - open.length;
        if (mine.length && !open.length) box.append(paragraph(`Buildings hide it from here. Try a few steps along, or take off.`));
        for (const s of open.slice(0, MAX_ROWS)) {
          const what = s.body === 'moon' && s.state === 'ring' && target.id === 'fernsehturm' ? `Big moon behind the TV tower, ${discOverSphere(flat).toFixed(1)}× the sphere` : target.stateText[s.body][s.state];
          box.append(
            row({
              // The tree register's trees from this very spot on that date, as a day's row says them (shotVisibility.js).
              shot: { kind: 'tower', view: { heading: s.az, pitch: Math.max(0, s.alt), t: s.align ?? s.peak }, target: target.id, state: s.state, what, altDeg: s.alt, until: s.end, trees: treeLevel(treeMeasures({ body: s.body, kind: 'tower', where: s.state === 'antenna' ? 'antenna' : 'sphere', ...(target.figure ? { target: target.id } : {}), t: s.align ?? s.peak }, eye, base, s.align ?? s.peak), s.peak), fromDeg: (THREE.MathUtils.radToDeg(Math.atan2(-dx, dz)) + 360) % 360, at: [lat, lon], look: [s.az, Math.max(0, s.alt)] },
              body: s.body,
              t: s.peak,
              // A pass lasts two to four minutes: the row says so, and gives the moment the
              // body crosses the landmark's axis to the second (audit defect 4).
              title: `${dateLabel(s.peak)} · ${passText(s)}`,
              distanceM: flat,
              detail: `${what}${crossingText(s)} · ${Math.round(s.alt)}° up · ${describeLight(s.body, s.peak, lat, lon)}`,
              go: () => {
                setDay(dayOf(s.peak));
                // Open at the moment the body crosses the landmark's axis, which the search knows to the second.
                setMinute(s.align ?? s.peak);
                setFine(true);
                turnTo(s.az, Math.max(0, s.alt));
              },
            }),
          );
        }
        if (open.length > MAX_ROWS) box.append(paragraph(`The next ${MAX_ROWS} of ${open.length} dates.`));
        if (open.length && open.length < mine.length) box.append(paragraph(`${mine.length - open.length} more hidden by buildings from this spot.`));
        fromHere.result(target.id, box);
      }
    },
    (error) => {
      if (searched !== spot) return;
      for (const target of TARGETS) fromHere.result(target.id, { heading: target.heading, failed: error.message });
    },
  );
}

/** While open, offer a new search once you have walked or flown away from the searched spot. */
function watchSpot() {
  const moved = searched && Math.hypot(look.x - searched.x, look.z - searched.z, (look.lift ?? 0) - searched.lift) > MOVED_M;
  const button = list.querySelector('.dates-again');
  if (moved && !button) {
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'dates-again';
    again.textContent = 'You have moved: search from here';
    again.addEventListener('click', refresh);
    list.prepend(again);
  }
  // Until then the list is the last spot's: drawn back, so its count is not read as this one's.
  list.toggleAttribute('data-stale', Boolean(moved));
}

export function setDates(open) {
  document.body.dataset.dates = open ? 'open' : 'closed';
  toggle.setAttribute('aria-expanded', String(open));
  clearInterval(watch);
  if (!open) return;
  if (!searched || Math.hypot(look.x - searched.x, look.z - searched.z, (look.lift ?? 0) - searched.lift) > 5) refresh();
  watch = setInterval(watchSpot, 500);
}

toggle.addEventListener('click', () => setDates(document.body.dataset.dates !== 'open'));
// On touch screens the keyboard hint is hidden, which leaves room beside the heading: the
// button goes there rather than taking a line of its own.
if (matchMedia('(pointer: coarse)').matches) document.getElementById('facing').after(toggle);
