/**
 * The "Find a place" control on the map, and standing at a chosen spot facing the TV tower.
 *
 * Uses only local data (map.json and /streets/places.json): nothing typed is sent anywhere or
 * stored in localStorage or the URL until the visitor chooses to stand at a spot.
 */
import { mapDataUrl } from '../lib/mapDataUrl.ts';
import * as THREE from 'three';
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { missingBridgeAt } from './bridgesMissing.js';
import { setDates } from './dates.js';
import { EYE_HEIGHT, latLonFromScene } from './eye.js';
import { enterEye, fullFrame } from './eyeLevel.js';
import {
  KIND_WORDS,
  MODEL_HALF_M,
  buildPlaceIndex,
  fromTowerWords,
  outsideMessage,
  resolveSubmit,
  searchPlaces,
} from './places.js';
import { cityUniforms } from './shading.js';
import { toast } from './share.js';
import { deckAt, fineAlong, standLift, standY, standable } from './sightlines.js';
import { app, invalidate, toDirection } from './state.js';
import { SPHERE_CENTRE_AGL } from './towerShots.js';

const modelHalf = () => (cityUniforms.uHalf.value || 9400) - 100;

let mapSource = null;
let placesSource = null;
let placeIndex = buildPlaceIndex();

function rebuildIndex() {
  placeIndex = buildPlaceIndex({
    map: mapSource,
    placesDoc: placesSource,
    half: modelHalf(),
  });
}

export const placesReady = fetch(mapDataUrl('streets', 'places.json'))
  .then((response) => (response.ok ? response.json() : null))
  .then((doc) => {
    placesSource = doc;
    rebuildIndex();
    if (!box.hidden && input.value.trim()) renderResults();
    return doc;
  })
  .catch(() => null);

export function setPlaceMap(mapData) {
  mapSource = mapData;
  rebuildIndex();
  if (!box.hidden && input.value.trim()) renderResults();
}

/**
 * Stand at (x, z) facing the TV tower. Loads full-detail buildings at the spot first so bridge
 * decks (such as the Lichtenberger Brücke) are recognised before standable() runs, and preserves
 * missing-bridge warnings where the 3D model lacks a bridge's deck.
 */
export async function standFacingTower(x, z, { label = '' } = {}) {
  const half = modelHalf();
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > half || Math.abs(z) > half) {
    const where = Number.isFinite(x) && Number.isFinite(z) ? ` is ${fromTowerWords(x, z)},` : ' is';
    toast(`${label || 'That spot'}${where} outside the ${Math.round(half / 1000)} km model.`, 4500);
    return false;
  }
  const heading0 = (THREE.MathUtils.radToDeg(Math.atan2(-x, z)) + 360) % 360;
  await fineAlong(x, z, toDirection(new THREE.Vector3(), heading0, 0), 120);

  const [lat, lon] = latLonFromScene(x, z, FERNSEHTURM.lat, FERNSEHTURM.lon);
  const missing = deckAt(x, z) === null ? missingBridgeAt(lat, lon) : null;
  const candidate = standable(new THREE.Vector3(x, app.groundAt(x, z), z));
  const keepOriginal =
    missing &&
    !missingBridgeAt(...latLonFromScene(candidate.x, candidate.z, FERNSEHTURM.lat, FERNSEHTURM.lon));
  const sx = keepOriginal ? x : candidate.x;
  const sz = keepOriginal ? z : candidate.z;

  if (document.body.dataset.dates === 'open') setDates(false);

  const distance = Math.hypot(sx, sz) || 1;
  const heading = (THREE.MathUtils.radToDeg(Math.atan2(-sx, sz)) + 360) % 360;
  const rawPitch = THREE.MathUtils.radToDeg(
    Math.atan2(
      app.groundAt(0, 0) + SPHERE_CENTRE_AGL - (app.groundAt(sx, sz) + standLift(sx, sz)) - EYE_HEIGHT,
      distance,
    ),
  );
  const pitch = THREE.MathUtils.clamp(
    Number.isFinite(rawPitch) ? rawPitch : THREE.MathUtils.radToDeg(Math.atan2(200 - standY(sx, sz), distance)),
    0,
    35,
  );
  enterEye(sx, sz, { heading, pitch, lens: fullFrame(50) });
  return true;
}

const root = document.getElementById('place-search');
const openBtn = document.getElementById('place-open');
const box = document.getElementById('place-box');
const input = document.getElementById('place-input');
const closeBtn = document.getElementById('place-close');
const statusEl = document.getElementById('place-status');
const listEl = document.getElementById('place-list');

let currentResults = [];
let activeIdx = -1;

function setStatus(text) {
  statusEl.textContent = text;
  statusEl.hidden = !text;
}

export function closePlaceSearch({ restoreFocus = false } = {}) {
  if (root.dataset.open !== 'true') return;
  root.dataset.open = 'false';
  openBtn.hidden = false;
  openBtn.setAttribute('aria-expanded', 'false');
  box.hidden = true;
  listEl.hidden = true;
  listEl.replaceChildren();
  setStatus('');
  currentResults = [];
  activeIdx = -1;
  input.value = '';
  input.removeAttribute('aria-activedescendant');
  if (restoreFocus) openBtn.focus({ preventScroll: true });
  invalidate();
}

export function openPlaceSearch() {
  if (document.body.dataset.eye === 'true') return;
  rebuildIndex();
  root.dataset.open = 'true';
  openBtn.hidden = true;
  openBtn.setAttribute('aria-expanded', 'true');
  box.hidden = false;
  setStatus('');
  listEl.hidden = true;
  input.focus({ preventScroll: true });
  if (input.value.trim()) renderResults();
  invalidate();
}

function choosePlace(place) {
  if (!place.inside) {
    const msg = outsideMessage(place, placeIndex.half ?? MODEL_HALF_M);
    setStatus(msg);
    return;
  }
  closePlaceSearch();
  standFacingTower(place.x, place.z, { label: place.name });
}

function syncActive() {
  const buttons = [...listEl.querySelectorAll('.place-item')];
  buttons.forEach((btn, idx) => {
    const on = idx === activeIdx;
    btn.setAttribute('aria-selected', String(on));
    if (on) {
      input.setAttribute('aria-activedescendant', btn.id);
      btn.scrollIntoView?.({ block: 'nearest' });
    }
  });
  if (activeIdx < 0) input.removeAttribute('aria-activedescendant');
}

function renderResults(notice = '') {
  const q = input.value.trim();
  if (!q) {
    currentResults = [];
    activeIdx = -1;
    listEl.hidden = true;
    listEl.replaceChildren();
    setStatus('');
    return;
  }
  currentResults = searchPlaces(placeIndex, q, { limit: 8 });
  activeIdx = -1;
  listEl.replaceChildren();

  if (!currentResults.length) {
    listEl.hidden = true;
    setStatus(`No place named \u201c${q}\u201d found.`);
    return;
  }

  const exact = currentResults.filter((r) => r.exact);
  if (notice) {
    setStatus(notice);
  } else if (exact.length > 1) {
    setStatus(`${exact.length} places named ${exact[0].name} \u2014 pick one:`);
  } else {
    setStatus('');
  }

  currentResults.forEach((place, idx) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.id = `place-opt-${idx}`;
    item.className = 'place-item';
    item.dataset.inside = String(place.inside);
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', 'false');

    const title = document.createElement('b');
    title.textContent = place.name;
    const meta = document.createElement('small');
    const kindWord = KIND_WORDS[place.kind] ?? 'place';
    meta.textContent = place.inside
      ? `${kindWord} \u00b7 ${place.fromTower}`
      : `outside the ${Math.round((placeIndex.half ?? MODEL_HALF_M) / 1000)} km model \u00b7 ${place.fromTower}`;
    item.append(title, meta);
    item.addEventListener('click', () => choosePlace(place));
    listEl.append(item);
  });
  listEl.hidden = false;
}

openBtn.addEventListener('click', openPlaceSearch);
closeBtn.addEventListener('click', () => {
  if (input.value) {
    input.value = '';
    renderResults();
    input.focus({ preventScroll: true });
  } else {
    closePlaceSearch({ restoreFocus: true });
  }
});

input.addEventListener('input', () => renderResults());

input.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') {
    if (!currentResults.length) return;
    event.preventDefault();
    activeIdx = (activeIdx + 1) % currentResults.length;
    syncActive();
  } else if (event.key === 'ArrowUp') {
    if (!currentResults.length) return;
    event.preventDefault();
    activeIdx = activeIdx <= 0 ? currentResults.length - 1 : activeIdx - 1;
    syncActive();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    closePlaceSearch({ restoreFocus: true });
  }
});

box.addEventListener('submit', (event) => {
  event.preventDefault();
  const q = input.value.trim();
  if (!q) return;
  if (activeIdx >= 0 && currentResults[activeIdx]) {
    choosePlace(currentResults[activeIdx]);
    return;
  }
  const results = searchPlaces(placeIndex, q, { limit: 8 });
  const decision = resolveSubmit(results, q, placeIndex.half ?? MODEL_HALF_M);
  if (decision.action === 'stand') {
    choosePlace(decision.place);
  } else if (decision.action === 'choose') {
    renderResults(decision.message);
  } else {
    currentResults = results;
    if (!results.length) {
      listEl.hidden = true;
      listEl.replaceChildren();
    }
    setStatus(decision.message);
  }
});

addEventListener('pointerdown', (event) => {
  if (root.dataset.open === 'true' && !root.contains(event.target)) {
    closePlaceSearch();
  }
});

addEventListener('keydown', (event) => {
  if (
    event.key === '/' &&
    root.dataset.open !== 'true' &&
    document.body.dataset.eye !== 'true' &&
    !document.querySelector('dialog[open]') &&
    !(event.target instanceof HTMLElement && event.target.matches('input, select, textarea'))
  ) {
    event.preventDefault();
    openPlaceSearch();
  }
});
