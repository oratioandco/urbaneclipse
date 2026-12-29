/** Standing in the street: arriving, which way to face, the lens and camera controls. */
import * as THREE from 'three';
import { attachLook, commonFocals, camera as cameraFormat, compassName, EYE_HEIGHT, FIXED_FORMATS, FORMATS, fovForLens, frameSize, latLonFromScene, lensRange, lookDirection, SENSOR_FORMATS, setFormat, setLens, snapSliderFocal } from './eye.js';
import { renderHorizon, setPickHandler } from './horizon.js';
import { orbitTo } from './camera.js';
import { instant } from './clock.js';
import { showViewHere } from './pointer.js';
import { FOV, controls, eyeCamera, overview, raycaster, renderer } from './render.js';
import { deckAt, sightline, standLift } from './sightlines.js';
import { app, invalidate, invalidateShadows, smooth } from './state.js';
import { nudgeKeys, packDrone, showFlight } from './walk.js';
import { DISC_DEG, SPHERE_CENTRE_AGL, SPHERE_RADIUS_M } from './towerShots.js';
import { landmarkCaption } from './landmarkView.js';
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { logPosition, logValue } from '../lib/lensScale.ts';
import { missingBridgeAt, missingBridgeNote } from './bridgesMissing.js';
import { toast } from './share.js';

/** A full-frame focal length on the current format, for the same framing. */
export const fullFrame = (mm) => (mm * cameraFormat.format.width) / 36;
export const look = { active: false, x: 0, y: 0, z: 0, heading: 0, pitch: 0, lens: 50 };
app.photographer = null;
let transition = null;
let savedOverview = null;

function eyePose(state) {
  const position = new THREE.Vector3(state.x, state.y + EYE_HEIGHT + (state.lift ?? 0), state.z);
  const helper = new THREE.Object3D();
  helper.position.copy(position);
  helper.lookAt(position.clone().add(lookDirection(state.heading, state.pitch)));
  // Object3D.lookAt points +z at the target; cameras look down -z, so turn round.
  helper.rotateY(Math.PI);
  return { position, quaternion: helper.quaternion.clone(), fov: fovForLens(state.lens) };
}

function overviewPose() {
  return { position: overview.position.clone(), quaternion: overview.quaternion.clone(), fov: FOV };
}

/** Which way to face on arrival: down a lined-up street, else toward the sun, moon or tower. */
function chooseView(x, z) {
  const y = app.groundAt(x, z);
  const t = instant().getTime();
  const street = app.moments.find((m) => t >= m.from - 60_000 && t <= m.to + 60_000 && Math.hypot(m.view.a[0] - x, m.view.a[1] - z) < 80);
  if (street) return { heading: street.view.bearingDeg, pitch: THREE.MathUtils.clamp(street.bodyAlt * 0.9, 0, 12), lens: fullFrame(85) };
  for (const body of app.bodies) {
    if (body.alt > -1) return { heading: body.az, pitch: THREE.MathUtils.clamp(body.alt * 0.8, 0, 25), lens: body.moon ? fullFrame(85) : fullFrame(35) };
  }
  const distance = Math.hypot(x, z) || 1;
  return { heading: (Math.atan2(-x, z) * 180) / Math.PI, pitch: THREE.MathUtils.clamp((Math.atan2(200 - y, distance) * 180) / Math.PI, 0, 30), lens: fullFrame(50) };
}

/** Keep the chosen direction unless a wall is right there; then turn to the nearest open view. */
function openView(x, z, view) {
  if (sightline(x, z, view.heading) >= 60) return view;
  let best = view;
  let bestReach = 0;
  for (const turn of [30, -30, 60, -60, 90, -90, 135, -135, 180]) {
    const reach = sightline(x, z, view.heading + turn);
    if (reach > bestReach) {
      bestReach = reach;
      best = { ...view, heading: view.heading + turn, pitch: Math.min(view.pitch, 6) };
    }
    if (reach >= 150) break;
  }
  return best;
}

export function enterEye(x, z, view = openView(x, z, chooseView(x, z))) {
  const y = app.groundAt(x, z);
  // On a bridge one stands on its deck, which the model draws above the terrain: `lift` is
  // the deck's height over it (sightlines.js `deckAt`).
  Object.assign(look, { x, y, z, lift: standLift(x, z), mode: 'walk', ...view, active: false });
  // A bridge the model does not have: say so, rather than stand under it without a word.
  if (look.mode !== 'drone' && deckAt(x, z) === null) {
    const bridge = missingBridgeAt(...latLonFromScene(x, z, FERNSEHTURM.lat, FERNSEHTURM.lon));
    if (bridge) toast(missingBridgeNote(bridge), 9000);
  }
  app.liftAnimation = null;
  app.photographer = { x, y, z, heading: look.heading };
  app.orbitAnimation = null;
  app.flight = null;
  const wasStanding = app.camera === eyeCamera;
  const from = wasStanding ? { position: eyeCamera.position.clone(), quaternion: eyeCamera.quaternion.clone(), fov: eyeCamera.fov } : overviewPose();
  if (!wasStanding) savedOverview = { position: overview.position.clone(), target: controls.target.clone(), panel: document.getElementById('panel').getBoundingClientRect() };
  controls.enabled = false;
  app.camera = eyeCamera;
  transition = { from, to: eyePose(look), start: performance.now(), ms: wasStanding ? 900 : 1700, done: () => (look.active = true) };
  if (document.body.dataset.eye !== 'true') nudgeKeys();
  showViewHere(null);
  document.body.dataset.eye = 'true';
  updateEyeBar();
  showFlight();
  invalidateShadows();
}

/** The widest the map is when it comes back to a spot: street names are read at this height. */
const SPOT_VIEW_M = 1500;
const SPOT_TILT_MAX = THREE.MathUtils.degToRad(68);
/**
 * The map as it was left, moved to where one stood. It used to come back as it was, so after a
 * tap on a shot across town the spot was off the screen, and nothing said where it had been
 * (Tobias, 23 December 2026). The angle stays; a wide view comes closer, a close one stays close.
 */
function mapOnSpot() {
  const offset = savedOverview.position.clone().sub(savedOverview.target);
  const perMetre = 2 * Math.tan((FOV * Math.PI) / 360);
  const angle = new THREE.Spherical().setFromVector3(offset);
  angle.radius = Math.min(angle.radius, SPOT_VIEW_M / perMetre);
  // Nearly level, the ground above the panel is kilometres away: no lower than the 3D view.
  angle.phi = Math.min(angle.phi, SPOT_TILT_MAX);
  offset.setFromSpherical(angle);
  controls.target.set(look.x, look.y, look.z);
  overview.position.copy(controls.target).add(offset);
  overview.lookAt(controls.target);
  // The panel covers part of the map: the spot goes to the middle of what is left of it. Camera
  // and target move by what lies between the ground seen there and the spot.
  const { panel } = savedOverview;
  const beside = panel.width < innerWidth / 2;
  const middle = beside ? { x: (panel.right + innerWidth) / 2, y: innerHeight / 2 } : { x: innerWidth / 2, y: Math.max(panel.top, innerHeight / 4) / 2 };
  overview.updateMatrixWorld();
  raycaster.setFromCamera(new THREE.Vector2((2 * middle.x) / innerWidth - 1, 1 - (2 * middle.y) / innerHeight), overview);
  const seen = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -look.y), new THREE.Vector3());
  if (!seen) return;
  const move = controls.target.clone().sub(seen);
  controls.target.add(move);
  overview.position.add(move);
}

export function exitEye() {
  if (!savedOverview) return;
  look.active = false;
  packDrone();
  mapOnSpot();
  transition = {
    from: { position: eyeCamera.position.clone(), quaternion: eyeCamera.quaternion.clone(), fov: eyeCamera.fov },
    to: overviewPose(),
    start: performance.now(),
    ms: 1400,
    done: () => {
      app.camera = overview;
      controls.enabled = true;
      document.body.dataset.eye = 'false';
    },
  };
  invalidateShadows();
}

export function stepTransition(now) {
  if (!transition) return false;
  const { from, to, start, ms } = transition;
  const raw = Math.min(1, (now - start) / ms);
  const t = raw < 0.5 ? 4 * raw ** 3 : 1 - (-2 * raw + 2) ** 3 / 2;
  eyeCamera.position.lerpVectors(from.position, to.position, t);
  eyeCamera.quaternion.slerpQuaternions(from.quaternion, to.quaternion, t);
  eyeCamera.fov = THREE.MathUtils.lerp(from.fov, to.fov, t);
  if (raw >= 1) {
    const done = transition.done;
    transition = null;
    done();
  }
  return true;
}

export function placeEyeCamera() {
  if (!look.active) return;
  const pose = eyePose(look);
  eyeCamera.position.copy(pose.position);
  eyeCamera.quaternion.copy(pose.quaternion);
  eyeCamera.fov = pose.fov;
  app.photographer.heading = look.heading;
}

const lensInput = document.getElementById('lens');
const formatSelect = document.getElementById('format');
for (const [label, group] of [['Camera', SENSOR_FORMATS], ['Phone and drone', FIXED_FORMATS]]) {
  const optgroup = document.createElement('optgroup');
  optgroup.label = label;
  for (const format of group) optgroup.append(new Option(format.label, format.id));
  formatSelect.append(optgroup);
}
const lensChips = document.getElementById('lens-chips');
const lensStops = document.getElementById('lens-stops');
let stopsFor = null;
/** Buttons for the common lenses: a phone slider is too narrow to land on 400 or 420 mm by drag. */
function showLensStops() {
  const format = cameraFormat.format;
  lensStops.hidden = Boolean(format.lenses);
  if (format.lenses) return;
  if (stopsFor !== format.id) {
    stopsFor = format.id;
    lensStops.replaceChildren(
      ...commonFocals(...lensRange()).map((mm) => {
        const stop = document.createElement('button');
        stop.type = 'button';
        stop.dataset.mm = String(mm);
        stop.textContent = String(mm);
        stop.addEventListener('click', () => setLens(look, mm, () => {
          updateEyeBar();
          invalidateShadows();
        }));
        return stop;
      }),
    );
  }
  for (const stop of lensStops.children) {
    const on = Math.abs(look.lens - Number(stop.dataset.mm)) < 0.5;
    stop.setAttribute('aria-pressed', String(on));
    // On a phone the strip scrolls: keep the chosen lens in view.
    if (on && (stop.offsetLeft < lensStops.scrollLeft || stop.offsetLeft + stop.offsetWidth > lensStops.scrollLeft + lensStops.clientWidth)) {
      lensStops.scrollLeft = stop.offsetLeft - (lensStops.clientWidth - stop.offsetWidth) / 2;
    }
  }
}
let chipsFor = null;
/** A fixed-lens camera picks a lens with buttons; the others zoom with the slider. */
function showLensControl() {
  const format = cameraFormat.format;
  const fixed = Boolean(format.lenses);
  lensInput.hidden = fixed;
  lensLabel.hidden = fixed;
  lensChips.hidden = !fixed;
  if (fixed && chipsFor !== format.id) {
    chipsFor = format.id;
    lensChips.replaceChildren(
      ...format.lenses.map((mm, i) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.dataset.mm = String(mm);
        chip.innerHTML = format.names ? `${format.names[i]}<small>${mm}</small>` : `${mm}<small>mm</small>`;
        chip.addEventListener('click', () => setLens(look, mm, () => {
          updateEyeBar();
          invalidate();
        }));
        return chip;
      }),
    );
  }
  for (const chip of lensChips.children) chip.setAttribute('aria-pressed', String(Number(chip.dataset.mm) === look.lens));
}
try {
  const saved = localStorage.getItem('miniature.format');
  if (FORMATS.some((f) => f.id === saved)) cameraFormat.format = FORMATS.find((f) => f.id === saved);
} catch {}
formatSelect.value = cameraFormat.format.id;
formatSelect.addEventListener('change', () => {
  const clamped = setFormat(look, formatSelect.value, () => {
    updateEyeBar();
    invalidateShadows();
  });
  if (clamped) {
    const [min, max] = lensRange();
    toast(`The selected focal length is outside the ${cameraFormat.format.label} range (${min}–${max} mm). Using ${look.lens} mm.`, 6000);
  }
  try {
    localStorage.setItem('miniature.format', formatSelect.value);
  } catch {}
});
const lensLabel = document.getElementById('lens-label');
const facingLabel = document.getElementById('facing');
export function updateEyeBar({ syncSlider = true } = {}) {
  const [lensMin, lensMax] = lensRange();
  if (syncSlider && lensMax > lensMin) lensInput.value = String(logPosition(look.lens, lensMin, lensMax) * 1000);
  formatSelect.value = cameraFormat.format.id;
  showLensControl();
  showLensStops();
  lensLabel.textContent = `${Math.round(look.lens)} mm`;
  lensInput.setAttribute('aria-valuetext', lensLabel.textContent);
  const heading = ((look.heading % 360) + 360) % 360;
  facingLabel.textContent = `Facing ${compassName(heading)} ${Math.round(heading)}\u00b0`;
  const lift = look.lift ?? 0;
  if (look.mode === 'drone') facingLabel.textContent += ` \u00b7 ${Math.round(lift)} m up`;
  else if (lift >= 1) facingLabel.textContent += deckAt(look.x, look.z) !== null ? ' \u00b7 on a bridge' : ` \u00b7 on a roof, ${Math.round(lift)} m up`;
  renderHorizon();
}
// The horizon strip turns to a tapped sun, moon or tower.
setPickHandler((kind, az) => {
  if (app.camera === eyeCamera) turnTo(az, look.pitch);
  else orbitTo(null, (-az * Math.PI) / 180);
});

attachLook(renderer.domElement, look, () => {
  updateEyeBar();
  invalidateShadows();
});
lensInput.addEventListener('input', () => {
  const [min, max] = lensRange();
  const mm = logValue(Number(lensInput.value) / 1000, min, max);
  setLens(look, snapSliderFocal(mm, min, max), () => {
    // Let arrow keys and dragging move the thumb through a snap zone.
    updateEyeBar({ syncSlider: false });
    invalidateShadows();
  });
});
document.getElementById('back').addEventListener('click', exitEye);

app.lookAnimation = null;
export function turnTo(heading, pitch) {
  const delta = ((((heading - look.heading) % 360) + 540) % 360) - 180;
  app.lookAnimation = { from: [look.heading, look.pitch], to: [look.heading + delta, pitch], start: performance.now() };
  invalidate();
}
export function stepLook(now) {
  if (!app.lookAnimation) return;
  const t = smooth(Math.min(1, (now - app.lookAnimation.start) / 600), 0, 1);
  look.heading = THREE.MathUtils.lerp(app.lookAnimation.from[0], app.lookAnimation.to[0], t);
  look.pitch = THREE.MathUtils.lerp(app.lookAnimation.from[1], app.lookAnimation.to[1], t);
  updateEyeBar();
  app.shadowsDirty = true;
  app.dirty = true;
  if (t >= 1) app.lookAnimation = null;
}

/**
 * What a photographer plans the lens by, for the viewfinder's corner: how far the tower is, and
 * how tall the sphere and the sun or moon stand in the frame.
 */
export function shotCaption() {
  const eye = { x: look.x, y: look.y + EYE_HEIGHT + (look.lift ?? 0), z: look.z };
  const toSphere = Math.hypot(eye.x, app.groundAt(0, 0) + SPHERE_CENTRE_AGL - eye.y, eye.z);
  const { long, short } = frameSize();
  const frameDeg = (2 * Math.atan((innerHeight > innerWidth ? long : short) / (2 * look.lens)) * 180) / Math.PI;
  const share = (deg) => {
    const pct = (100 * deg) / frameDeg;
    return pct >= 10 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`;
  };
  // With a landmark's shot open the caption is that landmark's: its distance, the disc against
  // its figure, and both in the frame.
  const landmark = landmarkCaption(eye, instant().getTime(), frameDeg);
  if (landmark) return landmark;
  const sphereDeg = (2 * Math.asin(Math.min(1, SPHERE_RADIUS_M / toSphere)) * 180) / Math.PI;
  const flat = Math.hypot(eye.x, eye.z);
  const heights = [`sphere ${share(sphereDeg)}`];
  for (const body of app.bodies) if (body.alt > -0.5) heights.push(`${body.moon ? 'moon' : 'sun'} ${share(DISC_DEG)}`);
  return `Tower ${flat < 1000 ? `${Math.round(flat / 10) * 10} m` : `${(flat / 1000).toFixed(1)} km`} \u00b7 height in frame: ${heights.join(', ')}`;
}
