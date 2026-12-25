/**
 * The planner: a white miniature of Berlin with real geometry, real shadows and the map drawn
 * into it. This file loads the city and runs the frame loop; the rest lives in modules:
 *
 * - config, state, render: settings, shared state, and the renderer, scene and cameras
 * - tiles, sightlines: the buildings, and what they hide
 * - trees, landmarks: the tree register, and the landmarks LoD2 gets wrong, modelled by hand
 * - clouds: the forecast's clouds over the map
 * - clock, lighting: the moment, and the light, sky and shadows it makes
 * - plan, forecast, daylist: the day's paths, streets, clouds and the list of chances
 * - camera, eyeLevel, walk, eclipse: moving round, standing in the street, flying, the tower
 * - pointer, chrome, link: the map's taps and hovers, the tool buttons, the address
 *
 * Frames are only drawn when something changed, and the shadow map only re-renders when the
 * light or the view moves.
 */
import * as THREE from 'three';
import { currentRows, shotSpots } from './daylist.js';
import './tips.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { decodeStreets } from '../lib/streets.ts';
import { cityUniforms, makeTerrainTexture } from './shading.js';
import { makeHighlights, paintGroundMap, ribbonUniforms } from './map.js';
import { drawOverlay, resizeOverlay, setLabels } from './overlay.js';
import { setStreets, showWhere } from './whereabouts.js';
import { setPlaceMap, standFacingTower } from './placeSearch.js';
import { skyUniforms } from './sky.js';
import { drawMinimap, setMinimapGround } from './minimap.js';
import { frameRect, sceneFromLatLon, setViewArea } from './eye.js';
import { DISC_RADIUS_DEG } from './towerShots.js';
import { orbitTo, stepFlight, stepOrbit } from './camera.js';
import { rowSeen } from './rowCheck.js';
import { shotRays, shotShare, treeLevel, treeMeasures, treeShare } from './shotVisibility.js';
import { streetStand } from './pointer.js';
import { fineAlong, standLift } from './sightlines.js';
import { EYE_HEIGHT } from './towerShots.js';
import { landmarkItems, layers, needle, tiltButton, towerItems } from './chrome.js';
import { CITY, CITY_VERSION, REFLECTION_REACH_M, isPhone, params } from './config.js';
import { face, showEclipseStatus, updateForecast } from './eclipse.js';
import { enterEye, exitEye, look, placeEyeCamera, shotCaption, stepLook, stepTransition } from './eyeLevel.js';
import { fitShadow, renderMirror, updateHaze, updateSun } from './lighting.js';
import { openLinkedView, syncLink } from './link.js';
import './dates.js';
import './share.js';
import './locate.js';
import { updateDay } from './plan.js';
import './planmode.js';
import { TOWER_BOUND, beaconLit, beacons, bloom, composer, controls, eyeCamera, groundMaterial, overview, renderPass, renderer, scene, sizeBlur, sizeMirror, sky, skyDome, sun } from './render.js';
import { clearView, deckAt, roadsNear, roofAt, sightline, standable } from './sightlines.js';
import { app, invalidate, invalidateShadows, smooth, stats } from './state.js';
import { loadLevel, loading, showLevel, tiles, updateLevels, viewFrustum, viewMatrix } from './tiles.js';
import { clampToScreen, quality, sampleFrame } from './quality.js';
import { scrubbing, SCRUB_SHADOW_EVERY } from './scrub.js';
import { settleFooting, stepLift, stepWalk } from './walk.js';
import { loadTrees, setTreeDetail, setTrees, treeMeshes, updateTrees } from './trees.js';
import { loadBlossom } from './blossomForecast.js';
import { liftOntoLandmarks } from './landmarks.js';
import { loadTowerStreets, rankTowerStreetsByTrees, towerStreetsReady, towerStreetsToDraw } from './towerStreetsLayer.js';
import { updateClouds } from './clouds.js';
import { dayStart, instant } from './clock.js';

const statsEl = document.getElementById('stats');
app.base = null;
let lastFrame = performance.now();
// At eye level the mini map stands as tall as the card beside it.
// Set on the next frame and only when it changes: the map's size feeds back into the card's.
let mapSize = 0;
new ResizeObserver(() => {
  requestAnimationFrame(() => {
    const height = document.querySelector('.panel').offsetHeight;
    // With the dates list open the card grows tall; the map keeps its size. The plan's card
    // list is not the camera card the map mirrors, either. And the map's WIDTH rides the
    // same variable, so an over-tall reading squeezes the panel into wrapping taller — a
    // loop that, once started, runs away — hence the cap.
    if (
      document.body.dataset.eye !== 'true' ||
      document.body.dataset.dates === 'open' ||
      document.body.dataset.mode === 'plan' ||
      height === mapSize
    )
      return;
    mapSize = Math.min(height, 240);
    document.body.style.setProperty('--map-size', `${mapSize}px`);
  });
}).observe(document.querySelector('.panel'));
// The bottom block: the sheet, and at eye level the camera row above it.
const panel = document.querySelector('.bottom');
/** Thirds in the viewfinder, on request. */
let thirds = false;
try {
  thirds = localStorage.getItem('miniature.thirds') === 'on';
} catch {}
const thirdsButton = document.getElementById('thirds');
thirdsButton.setAttribute('aria-pressed', String(thirds));
thirdsButton.addEventListener('click', () => {
  thirds = !thirds;
  thirdsButton.setAttribute('aria-pressed', String(thirds));
  try {
    localStorage.setItem('miniature.thirds', thirds ? 'on' : 'off');
  } catch {}
  invalidate();
});
let panelTop = innerHeight;
const creditLine = document.querySelector('.credit');
const ticket = document.getElementById('panel');
const walkStick = document.getElementById('stick');
const minimapEl = document.getElementById('minimap');
/**
 * The viewfinder sits in the view between the buttons above and the card below, and the lens's
 * axis goes through its middle. The card's height while the dates list is open does not count.
 */
function updateViewArea() {
  if (document.body.dataset.dates !== 'open') panelTop = panel.getBoundingClientRect().top;
  const top = document.querySelector('.topleft').getBoundingClientRect().bottom;
  let area = { left: 0, top: top + 4, right: innerWidth, bottom: panelTop - 4 };
  // On a wide screen the open Dates list stands tall at the left and covered the first 75 px
  // of the viewfinder and the start of its caption: the frame keeps to the right of it.
  if (document.body.dataset.eye === 'true' && document.body.dataset.dates === 'open' && innerWidth >= 900) {
    const card = ticket.getBoundingClientRect();
    if (card.right < innerWidth / 2) area.left = card.right + 8;
  }
  // On a small phone the walk stick's row above the ticket takes a third of what is left, and
  // the picture shrinks to a stamp (87 x 131 px at 320 x 568 with More open). Where the frame
  // fits beside the stick and the minimap, it takes that room too, down to the credit line.
  if (document.body.dataset.eye === 'true' && document.body.dataset.dates !== 'open') {
    const box = (el) => (el && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden' ? el.getBoundingClientRect() : null);
    const credit = box(creditLine);
    const lower = { ...area, bottom: (credit ? credit.top : ticket.getBoundingClientRect().top) - 4 };
    if (lower.bottom > area.bottom + 8) {
      // As tall as leaves the frame, centred, clear of both: the width between them sets it.
      const f = frameRect(undefined, lower);
      const stick = box(walkStick);
      const map = box(minimapEl);
      const side = Math.max(stick ? stick.right + 2 : 0, map ? innerWidth - map.left + 2 : 0);
      const width = Math.min(f.w, innerWidth - 2 * side);
      const bottom = Math.min(lower.bottom, lower.top + (width * f.h) / f.w + 28);
      if (bottom > area.bottom + 8) area = { ...lower, bottom };
    }
  }
  if (setViewArea(area)) invalidateShadows();
  const frame = frameRect();
  const dx = innerWidth / 2 - (frame.x + frame.w / 2);
  const dy = innerHeight / 2 - (frame.y + frame.h / 2);
  const view = eyeCamera.view;
  if (!view || Math.abs(view.offsetX - dx) > 0.5 || Math.abs(view.offsetY - dy) > 0.5 || view.fullWidth !== innerWidth || view.fullHeight !== innerHeight) {
    eyeCamera.setViewOffset(innerWidth, innerHeight, dx, dy, innerWidth, innerHeight);
  }
}
const frameTimes = [];
// What the last drawn frame was, for the quality sampler: the time to the next frame is its cost.
let lastMainMs = 0;
let lastShadowed = false;
// Frames drawn since the shadow map was.
let sinceShadow = 99;
let wasScrubbing = false;
// `?scrub=full` draws every frame of a drag whole, to measure what the cheaper drag saves.
const CHEAP_DRAG = params.get('scrub') !== 'full';

function frame(now) {
  requestAnimationFrame(frame);
  const entered = performance.now();
  stepFlight(now);
  stepOrbit(now);
  stepLook(now);
  stepWalk(now);
  settleFooting();
  stepLift(now);
  syncLink(now);
  const flying = stepTransition(now);
  if (app.camera === eyeCamera) updateViewArea();
  placeEyeCamera();
  if (flying) {
    app.shadowsDirty = true;
    app.dirty = true;
  }
  const litNow = cityUniforms.uLights.value > 0.12 && beaconLit(Date.now());
  if (litNow !== beacons.visible) {
    beacons.visible = litNow;
    // Waking the renderer for a blink only matters if the tower is on screen.
    viewMatrix.multiplyMatrices(app.camera.projectionMatrix, app.camera.matrixWorldInverse);
    viewFrustum.setFromProjectionMatrix(viewMatrix);
    if (viewFrustum.intersectsSphere(TOWER_BOUND)) invalidate();
  }
  const moved = controls.enabled && controls.update();
  if (moved) app.shadowsDirty = true;
  // A drag of the clock draws cheaper (quality.js); when it rests, one whole frame is owed.
  const inScrub = CHEAP_DRAG && scrubbing(entered);
  if (inScrub !== wasScrubbing) {
    wasScrubbing = inScrub;
    for (const mesh of treeMeshes) mesh.castShadow = !inScrub;
    setTreeDetail(inScrub);
    if (!inScrub) {
      app.shadowsDirty = true;
      app.dirty = true;
      sinceShadow = 99;
    }
  }
  if (!app.dirty && !moved && !window.__forceRender) {
    lastFrame = now;
    return;
  }
  app.dirty = false;
  frameTimes.push(now - lastFrame);
  if (frameTimes.length > 60) frameTimes.shift();
  const ratio = sampleFrame(now - lastFrame, now, { main: lastMainMs, shadowed: lastShadowed });
  if (ratio) {
    renderer.setPixelRatio(ratio);
    resize({ shadows: false });
  }
  lastFrame = now;
  // How far into the street the camera has come: 0 high above, 1 standing.
  let street = 0;
  if (app.camera === eyeCamera) {
    const above = eyeCamera.position.y - app.groundAt(eyeCamera.position.x, eyeCamera.position.z);
    street = 1 - smooth(above, 120, 900);
    eyeCamera.near = THREE.MathUtils.clamp(above / 150, 0.8, 10);
    eyeCamera.updateProjectionMatrix();
  }
  skyDome.visible = street > 0.001;
  updateClouds({ on: layers.clouds, camera: app.camera, street });
  skyDome.position.copy(app.camera.position);
  skyUniforms.uFade.value = street;
  // At street level the real sun or moon is down the street; the beams are a map device.
  ribbonUniforms.uBeams.value = (1 - street) * app.cloudPasses;
  ribbonUniforms.uEye.value = street;
  // The sun's disc needs bloom at street level; from above only the city's lights do.
  bloom.enabled = app.bloomLights > 0.02 || street > 0.5;
  bloom.strength = Math.max(0.55 * app.bloomLights, 0.45 * street);
  bloom.threshold = street > 0.5 ? 1.2 : 0.95;
  app.camera.updateMatrixWorld();
  updateLevels();
  setTrees({ date: new Date(dayStart() + 43_200_000), on: layers.trees });
  updateTrees();
  // Without a key light the existing shadow map goes unread, so it can wait.
  // On a device that cannot keep pace it is redrawn every second or third frame (quality.js),
  // and the frame it is owed comes straight after, so the picture at rest is always complete.
  lastShadowed = false;
  sinceShadow++;
  if (app.shadowsDirty && sun.intensity > 0) {
    if (sinceShadow >= (wasScrubbing ? Math.max(quality.shadowEvery, SCRUB_SHADOW_EVERY) : quality.shadowEvery)) {
      fitShadow();
      app.shadowsDirty = false;
      lastShadowed = true;
      sinceShadow = 0;
    } else {
      app.dirty = true;
    }
  }
  renderer.info.reset();
  updateHaze(street);
  renderMirror();
  renderPass.camera = app.camera;
  composer.render();
  let eclipseHere = null;
  skyUniforms.uCorona.value = 0;
  if (street > 0.5) {
    showWhere();
    updateForecast(now);
    eclipseHere = showEclipseStatus(now);
    const sun = eclipseHere.items.find((item) => item.body === 'sun');
    if (sun) {
      // Full behind the sphere: the whole corona. Grazing its edge: a hint of it.
      const overlap = THREE.MathUtils.clamp((eclipseHere.radiusDeg + DISC_RADIUS_DEG - sun.sepDeg) / (2 * DISC_RADIUS_DEG), 0, 1);
      // A corona needs the whole disc hidden; a sphere smaller than the sun leaves a ring of daylight.
      skyUniforms.uCorona.value = eclipseHere.radiusDeg > DISC_RADIUS_DEG ? overlap * overlap : 0;
      skyUniforms.uCoronaR.value = THREE.MathUtils.degToRad(eclipseHere.radiusDeg);
    }
  }
  app.taps = drawOverlay({
    camera: app.camera,
    target: controls.target,
    night: app.night,
    bodies: app.bodies,
    stands: street > 0 ? [] : app.stands,
    bottomInset: panel.offsetHeight + 16,
    eye: street > 0.5 ? look : null,
    frame: street > 0.5 ? frameRect() : null,
    caption: street > 0.5 ? shotCaption() : '',
    thirds,
    eclipse: street > 0.5 ? eclipseHere : null,
    photographer: street > 0 || app.drag?.moved ? null : app.photographer,
    paths: [...towerItems(app.dayPaths), ...landmarkItems(app.landmarkPaths)],
    spots: [...towerItems(app.spots), ...landmarkItems(app.landmarkSpots)],
    rays: towerItems(app.rays),
    hourRays: towerItems(app.hourRays),
    towerStreets: layers.towerStreets ? towerStreetsToDraw() : [],
    shotSpots: app.dayReady ? towerItems(shotSpots()) : [],
    names: layers.names,
    drop: app.drag?.drop ?? app.holdSpot ?? null,
  });
  if (street > 0.5) {
    const aspect = innerWidth / innerHeight;
    const hfov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(eyeCamera.fov) / 2) * aspect));
    drawMinimap({ look, fov: hfov, paths: [...towerItems(app.dayPaths), ...landmarkItems(app.landmarkPaths)], rays: towerItems(app.rays), spots: [...towerItems(app.spots), ...landmarkItems(app.landmarkSpots)], bodies: app.bodies, night: app.night });
  }
  needle.style.transform = `rotate(${app.camera === eyeCamera ? -look.heading : THREE.MathUtils.radToDeg(controls.getAzimuthalAngle())}deg)`;
  tiltButton.textContent = controls.getPolarAngle() < 0.2 ? '3D' : '2D';
  stats.triangles = renderer.info.render.triangles;
  stats.calls = renderer.info.render.calls;
  stats.frames++;
  if (lastShadowed) stats.shadowFrames++;
  lastMainMs = performance.now() - entered;
  if (stats.frames % 6 === 0 && params.has('stats')) {
    const sorted = [...frameTimes].sort((a, b) => a - b);
    statsEl.textContent = `frame ${sorted[sorted.length >> 1]?.toFixed(1)} ms   ${(stats.triangles / 1e6).toFixed(2)} M tris incl. shadow   ${stats.calls} calls\nshadow texel ${stats.texel.toFixed(2)} m   loaded ${(app.bytesLoaded / 1e6).toFixed(1)} MB   ${loading.size} loading   pixel ratio ${quality.ratio.toFixed(2)}   shadows every ${quality.shadowEvery}`;
  }
}

async function start() {
  // All six at once: one after another, each waited a round trip for the one before it.
  const get = (name) => fetch(`${CITY}${name}${CITY_VERSION}`);
  const json = (name) => get(name).then((response) => response.json());
  const binary = (name) => get(name).then((response) => response.arrayBuffer());
  const [manifest, mapData, roadBytes, streetsDoc, terrainInfo, terrainBytes] = await Promise.all([
    json('manifest.json'),
    json('map.json'),
    binary('roads.bin'),
    json('streets.json'),
    json('terrain.json'),
    binary('terrain.bin'),
  ]);
  const roadPoints = new Int16Array(roadBytes);
  app.roadXZ = roadPoints;
  app.roadRuns = mapData.runs;
  const terrain = new Int16Array(terrainBytes);
  const { size, half } = terrainInfo;
  const plane = new THREE.PlaneGeometry(half * 2, half * 2, size - 1, size - 1);
  plane.rotateX(-Math.PI / 2);
  const positions = plane.attributes.position;
  for (let i = 0; i < positions.count; i++) positions.setY(i, terrain[i] / 10 - 0.4);
  const spacing = (half * 2) / (size - 1);
  app.groundAt = (x, z) => {
    const u = Math.min(size - 1.001, Math.max(0, (x + half) / spacing));
    const v = Math.min(size - 1.001, Math.max(0, (z + half) / spacing));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const fv = v - j;
    const at = (a, b) => terrain[b * size + a] / 10;
    return (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) + (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv;
  };
  liftOntoLandmarks();
  cityUniforms.uHalf.value = half;
  cityUniforms.uTerrain.value = makeTerrainTexture(terrain, size);
  cityUniforms.uMap.value = paintGroundMap(mapData, mapData.runs, roadPoints, half, isPhone ? 2048 : 4096, renderer);
  setLabels(mapData, app.groundAt);
  setStreets(mapData);
  setPlaceMap(mapData);
  setMinimapGround(cityUniforms.uMap.value.image, half);
  app.highlights = makeHighlights(scene, app.groundAt);
  await towerStreetsReady;
  loadTowerStreets();
  app.views = decodeStreets(streetsDoc).map((view, i) => ({ ...view, a: [streetsDoc.scene[i][0], streetsDoc.scene[i][1]], b: [streetsDoc.scene[i][2], streetsDoc.scene[i][3]] }));
  updateDay();
  updateSun();
  plane.computeVertexNormals();
  plane.computeBoundingSphere();
  app.base = new THREE.Mesh(plane, groundMaterial);
  app.base.receiveShadow = true;
  scene.add(app.base);

  // A small copy of the painted map, to find the tiles close enough to water to reflect in it.
  const WATER_GRID = 256;
  const small = document.createElement('canvas');
  small.width = small.height = WATER_GRID;
  const smallCtx = small.getContext('2d', { willReadFrequently: true });
  smallCtx.drawImage(cityUniforms.uMap.value.image, 0, 0, WATER_GRID, WATER_GRID);
  const waterPixels = smallCtx.getImageData(0, 0, WATER_GRID, WATER_GRID).data;
  const waterNear = (min, max) => {
    const cell = (v) => Math.floor(((v + half) / (2 * half)) * WATER_GRID);
    const low = (v) => Math.max(0, cell(v - REFLECTION_REACH_M));
    const high = (v) => Math.min(WATER_GRID - 1, cell(v + REFLECTION_REACH_M));
    for (let row = low(min[2]); row <= high(max[2]); row++) {
      for (let col = low(min[0]); col <= high(max[0]); col++) {
        if (waterPixels[(row * WATER_GRID + col) * 4 + 1] > 12) return true;
      }
    }
    return false;
  };

  await MeshoptDecoder.ready;
  for (const tile of manifest.tiles) {
    const coarse = tile.lods[tile.lods.length - 1];
    tile.center = new THREE.Vector3().fromArray(coarse.min).add(new THREE.Vector3().fromArray(coarse.max)).multiplyScalar(0.5);
    tile.radius = new THREE.Vector3().fromArray(coarse.max).distanceTo(new THREE.Vector3().fromArray(coarse.min)) / 2;
    tile.level = -1;
    tile.nearWater = waterNear(coarse.min, coarse.max);
    tiles.push(tile);
  }
  // The coarse city first: small, and enough to see shadows at any zoom.
  const queue = [...tiles].sort((a, b) => a.center.length() - b.center.length());
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let tile = queue.shift(); tile; tile = queue.shift()) {
        const coarse = tile.lods[tile.lods.length - 1];
        tile.coarse = await loadLevel(tile, coarse);
        showLevel(tile, coarse.level, tile.coarse);
        invalidate();
      }
    }),
  );
  window.__ready = true;
  invalidate();
  // Trees after the buildings: the city reads without them, and they are 4 MB.
  await loadTrees();
  rankTowerStreetsByTrees();
  // The cherry-blossom forecast, once the trees exist to wear it (it declines to fetch off-season).
  loadBlossom();
  invalidate();
}

/** Sizes everything that follows the window or the drawing buffer's pixel ratio. */
function resize({ shadows = true } = {}) {
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
  resizeOverlay();
  ribbonUniforms.uViewportH.value = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
  sizeMirror();
  sizeBlur();
  for (const c of [overview, eyeCamera]) {
    c.aspect = innerWidth / innerHeight;
    c.updateProjectionMatrix();
  }
  if (shadows) invalidateShadows();
  else invalidate();
}
addEventListener('resize', () => {
  clampToScreen();
  renderer.setPixelRatio(quality.ratio);
  resize();
});

// Until the city has arrived once, say so: on a slow line the first view takes a while.
const loadingEl = document.getElementById('loading');
const loadingTimer = setInterval(() => {
  if (window.__ready && loading.size === 0) {
    loadingEl.dataset.done = 'true';
    clearInterval(loadingTimer);
    return;
  }
  const mb = (app.bytesLoaded ?? 0) / 1e6;
  loadingEl.querySelector('span').textContent = mb >= 1 ? `Building Berlin \u00b7 ${mb.toFixed(0)} MB` : 'Building Berlin';
}, 250);

resizeOverlay();
updateSun();
requestAnimationFrame(frame);
start().then(openLinkedView);
window.__sky = skyUniforms;
window.__mini = { dayRows: () => currentRows(), taps: () => app.taps, shotShareAt: async (row, at, t = row.openAt ?? row.t) => {
    // What a row's shot would be from another place and minute, in full detail: for asking
    // about a row's own spots (scripts/adversarial/crawl.test.ts). `trees` is what the tree
    // list keeps for the place: in the way in full leaf, and bare.
    const [x, z] = sceneFromLatLon(at[0], at[1], 52.520815, 13.409419);
    const eye = { x, y: app.groundAt(x, z) + EYE_HEIGHT + standLift(x, z), z };
    const ray = shotRays(row, eye, app.groundAt(0, 0), t).disc[0];
    await fineAlong(x, z, ray.direction, ray.distance);
    return { share: shotShare(row, eye, app.groundAt(0, 0), t), seen: rowSeen(row, eye, app.groundAt(0, 0), t), trees: treeMeasures(row, eye, app.groundAt(0, 0), t) };
  }, streetShareAt: async (street) => {
    // A street's shot where the planner would stand for it, in full leaf and bare: `street` is
    // `{ body, t, a, b, bearingDeg, toleranceDeg, bodyAlt }` (a and b in scene metres).
    const moment = { view: { a: street.a, b: street.b, bearingDeg: street.bearingDeg, toleranceDeg: street.toleranceDeg }, bodyAlt: street.bodyAlt };
    const row = { kind: 'street', body: street.body, t: street.t, openAt: street.t, moment };
    const out = { opened: false, leaf: false, bare: false };
    for (const [key, leaf, limit] of [['leaf', 1, 0.2], ['bare', 0, 0.5]]) {
      const spot = await streetStand({ kind: 'street', body: street.body, t: street.t, x: street.a[0], z: street.a[1], moment, row, leaf });
      if (!spot) return out;
      out.opened = true;
      out[key] = Math.max(spot.share.disc.trees ?? 0, spot.share.target.trees ?? 0) > limit + 1e-9;
    }
    return out;
  }, treeLevelHere: (row) => {
    // The level the row's words should have from where one stands now (rows.mjs).
    const eye = { x: look.x, y: look.y + EYE_HEIGHT + (look.lift ?? 0), z: look.z };
    const measures = treeMeasures(row, eye, app.groundAt(0, 0), instant().getTime());
    return { level: treeLevel(measures, instant().getTime()), leaf: Boolean(measures?.leaf), bare: Boolean(measures?.bare) };
  }, shotShare: (row) => app.lastShare?.row === row ? app.lastShare.share : shotShare(row, { x: look.x, y: look.y + EYE_HEIGHT + (look.lift ?? 0), z: look.z }, app.groundAt(0, 0), instant().getTime()), rowSeen: (row) => rowSeen(row, { x: look.x, y: look.y + EYE_HEIGHT + (look.lift ?? 0), z: look.z }, app.groundAt(0, 0), instant().getTime()), bodies: () => app.bodies, roadsNear, sightline, frame: () => frameRect(), get lastBlock() { return app.lastBlock; }, get rays() { return app.rays; }, clearView: (x, z, d, dist) => clearView(x, z, d, dist), get tiles() { return tiles; }, loading: () => loading.size, roofAt: (x, z) => roofAt(x, z), groundAt: (x, z) => app.groundAt(x, z), deckAt: (x, z) => deckAt(x, z), standable: (x, z) => standable({ x, y: 0, z }), cityUniforms, sun, sky, bloom, scene, groundMaterial, enterEye, exitEye, standFacingTower, look, sceneFromLatLon, views: () => app.views, face, orbitTo, invalidate, invalidateShadows, stats, getHistory: () => frameTimes, quality: () => quality.ratio, shadowEvery: () => quality.shadowEvery, get camera() { return app.camera; }, get controls() { return controls; }, renderer };
