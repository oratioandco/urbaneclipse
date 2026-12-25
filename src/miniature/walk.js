/** Walking at eye level with keys or a stick, and flying as a drone up to 120 m. */
import * as THREE from 'three';
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { camera as cameraFormat, EYE_HEIGHT, sceneFromLatLon, setFormat, setLens } from './eye.js';
import { applyControl } from './chrome.js';
import { look, updateEyeBar } from './eyeLevel.js';
import { deckAt, roofAt } from './sightlines.js';
import { app, invalidate, smooth } from './state.js';

const WALK_MPS = 14;
const RUN_MPS = 45;
const TURN_DPS = 70;
const CLIMB_MPS = 12;
/** The open-category ceiling for drones in the EU, metres above the ground. */
const MAX_LIFT_M = 120;
const TAKEOFF_M = 30;
const held = new Set();
let pad = 0;
let lastStep = 0;
let shadowFrom = null;
const KEYS = { shift: 'run', e: 'up', ' ': 'up', q: 'down', c: 'down', w: 'fwd', arrowup: 'fwd', s: 'back', arrowdown: 'back', a: 'left', d: 'right', arrowleft: 'turnL', arrowright: 'turnR' };
addEventListener('keydown', (event) => {
  if (!look.active || event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey) return;
  const key = KEYS[event.key.toLowerCase()];
  if (!key) return;
  held.add(key);
  if (event.shiftKey) held.add('run');
  showKeys();
  event.preventDefault();
  invalidate();
});
addEventListener('keyup', (event) => {
  held.delete(KEYS[event.key.toLowerCase()]);
  if (event.key === 'Shift') held.delete('run');
  showKeys();
});
addEventListener('blur', () => {
  held.clear();
  showKeys();
});
// The keys on screen light up while held, so it is clear they do something.
const keycaps = document.querySelectorAll('kbd[data-key]');
function showKeys() {
  for (const cap of keycaps) cap.classList.toggle('on', held.has(cap.dataset.key));
}
const keyHint = document.querySelector('.keys');
export function nudgeKeys() {
  keyHint.classList.remove('hint');
  void keyHint.offsetWidth;
  keyHint.classList.add('hint');
}
// Touch: a stick for walking, like a game or a drone's controller. Up walks forward.
let padSide = 0;
{
  const stick = document.getElementById('stick');
  const knob = stick.querySelector('.knob');
  let centre = null;
  const move = (event) => {
    if (!centre) return;
    const reach = stick.clientWidth / 2 - 14;
    let dx = event.clientX - centre.x;
    let dy = event.clientY - centre.y;
    const d = Math.hypot(dx, dy);
    if (d > reach) {
      dx = (dx / d) * reach;
      dy = (dy / d) * reach;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    // A small dead zone, so resting a thumb does not creep.
    const scale = (v) => (Math.abs(v) < 0.15 ? 0 : v);
    pad = scale(-dy / reach);
    padSide = scale(dx / reach);
    invalidate();
  };
  const end = () => {
    centre = null;
    pad = 0;
    padSide = 0;
    knob.style.transform = '';
  };
  stick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    try {
      stick.setPointerCapture(event.pointerId);
    } catch {}
    const box = stick.getBoundingClientRect();
    centre = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    move(event);
  });
  stick.addEventListener('pointermove', move);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(name, end);
}

const takeoffButton = document.getElementById('takeoff');
const heightInput = document.getElementById('height');
const heightLabel = document.getElementById('height-label');
const airspace = document.getElementById('airspace');
app.liftAnimation = null;
let formatBeforeFlight = null;
/** Feet on the ground, or on the roof below once you have landed on one. */
function floorUnder(x, z) {
  const roof = roofAt(x, z);
  return roof > -Infinity ? roof - app.groundAt(x, z) : 0;
}
function animateLift(to, done) {
  app.liftAnimation = { from: look.lift ?? 0, to, start: performance.now(), done };
  invalidate();
}
export function stepLift(now) {
  if (!app.liftAnimation) return;
  const t = smooth(Math.min(1, (now - app.liftAnimation.start) / 1500), 0, 1);
  look.lift = THREE.MathUtils.lerp(app.liftAnimation.from, app.liftAnimation.to, t);
  showFlight();
  app.shadowsDirty = true;
  app.dirty = true;
  if (t >= 1) {
    const { done } = app.liftAnimation;
    app.liftAnimation = null;
    done?.();
  }
}
// The restricted area over the government quarter: 3 nautical miles round the Reichstag.
const ED_R_146 = { lat: 52.51861, lon: 13.37611, radiusM: 3 * 1852 };
const edr146 = sceneFromLatLon(ED_R_146.lat, ED_R_146.lon, FERNSEHTURM.lat, FERNSEHTURM.lon);
export function showFlight() {
  const flying = look.mode === 'drone';
  document.body.dataset.drone = String(flying);
  // The drone from the icon set for taking off, the walker for landing; tip and name with them.
  if (takeoffButton.dataset.flying !== String(flying)) {
    takeoffButton.dataset.flying = String(flying);
    takeoffButton.textContent = flying ? 'Land' : 'Take off';
    applyControl(takeoffButton, flying ? 'land' : 'takeoff');
  }
  heightInput.value = String(Math.round(look.lift ?? 0));
  heightLabel.textContent = `${Math.round(look.lift ?? 0)} m`;
  updateEyeBar();
  if (!flying) {
    airspace.hidden = true;
    return;
  }
  const inside = Math.hypot(look.x - edr146[0], look.z - edr146[1]) < ED_R_146.radiusM;
  airspace.hidden = false;
  airspace.dataset.inside = String(inside);
  airspace.querySelector('span').textContent = inside
    ? 'ED-R 146 \u00b7 permit only'
    : 'Check geo zones';
  airspace.title = inside
    ? 'Inside the restricted area ED-R 146 round the Reichstag: drones only commercially, with a permit. Tap for the official geo zones on dipul.'
    : 'Other geo zones may apply here. Tap for the official map on dipul.';
}
function takeOff() {
  look.mode = 'drone';
  if (!cameraFormat.format.id.startsWith('drone')) {
    formatBeforeFlight = { id: cameraFormat.format.id, lens: look.lens };
    setFormat(look, 'drone-3', () => {});
  }
  updateEyeBar();
  animateLift(Math.min(MAX_LIFT_M, floorUnder(look.x, look.z) + TAKEOFF_M));
  showFlight();
  nudgeKeys();
}
/**
 * Back on the map the drone is packed away: the camera is the photographer's own again. The next
 * shot on the ground kept the drone's 24, 70 and 166 mm without a word (user test, 23 December 2026).
 */
export function packDrone() {
  if (!formatBeforeFlight) return;
  look.mode = 'walk';
  setFormat(look, formatBeforeFlight.id, () => {});
  setLens(look, formatBeforeFlight.lens, () => {});
  formatBeforeFlight = null;
}
function land() {
  animateLift(floorUnder(look.x, look.z), () => {
    look.mode = 'walk';
    if (formatBeforeFlight) {
      setFormat(look, formatBeforeFlight.id, () => {});
      setLens(look, formatBeforeFlight.lens, () => {});
    }
    formatBeforeFlight = null;
    updateEyeBar();
    showFlight();
  });
}
takeoffButton.addEventListener('click', () => (look.mode === 'drone' ? land() : takeOff()));
heightInput.addEventListener('input', () => {
  app.liftAnimation = null;
  look.lift = Math.max(floorUnder(look.x, look.z), Number(heightInput.value));
  showFlight();
  app.shadowsDirty = true;
  invalidate();
});

/** Somewhere you can be: open ground, or anywhere above the roofs once you have risen. */
// A bridge's deck is walked onto from the street that runs over it.
const passable = (x, z) => Math.abs(x) < 9300 && Math.abs(z) < 9300 && (roofAt(x, z) < app.groundAt(x, z) + EYE_HEIGHT + (look.lift ?? 0) - 0.5 || (look.mode !== 'drone' && deckAt(x, z) !== null));

/**
 * On foot, the feet stay on what is drawn under them. The city arrives in steps of detail, and
 * a bridge's deck is half a metre higher or lower in each: when a tile changes, the height one
 * stands at is read again (a deck's top; a roof's, once landed on one; else the ground).
 */
let footingEpoch = -1;
export function settleFooting() {
  if (footingEpoch === app.tileEpoch) return;
  footingEpoch = app.tileEpoch;
  if (!look.active && document.body.dataset.eye !== 'true') return;
  if (look.mode === 'drone' || app.liftAnimation) return;
  const before = look.lift ?? 0;
  const deck = deckAt(look.x, look.z);
  const next = deck !== null ? Math.max(0, deck - app.groundAt(look.x, look.z)) : before > 0.6 ? floorUnder(look.x, look.z) : 0;
  if (Math.abs(next - before) < 0.02) return;
  look.lift = next;
  app.shadowsDirty = true;
  updateEyeBar();
  invalidate();
}

export function stepWalk(now) {
  const dt = Math.min(0.1, (now - lastStep) / 1000);
  lastStep = now;
  if (!look.active || app.lookAnimation) return;
  const forward = THREE.MathUtils.clamp((held.has('fwd') ? 1 : 0) - (held.has('back') ? 1 : 0) + pad, -1, 1);
  const sideways = THREE.MathUtils.clamp((held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0) + padSide, -1, 1);
  const turn = (held.has('turnR') ? 1 : 0) - (held.has('turnL') ? 1 : 0);
  // Only a drone changes height; on foot the keys for it do nothing.
  const climb = look.mode === 'drone' && !app.liftAnimation ? (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0) : 0;
  if (!forward && !sideways && !turn && !climb) return;
  look.heading += turn * TURN_DPS * dt;
  if (climb) {
    const next = THREE.MathUtils.clamp((look.lift ?? 0) + climb * CLIMB_MPS * (held.has('run') ? 3 : 1) * dt, 0, MAX_LIFT_M);
    // Sinking stops on a roof rather than going through it.
    look.lift = Math.max(next, Math.min(floorUnder(look.x, look.z), look.lift ?? 0));
    showFlight();
  }
  const step = (held.has('run') ? RUN_MPS : WALK_MPS) * dt;
  const a = THREE.MathUtils.degToRad(look.heading);
  const dx = (Math.sin(a) * forward + Math.cos(a) * sideways) * step;
  const dz = (-Math.cos(a) * forward + Math.sin(a) * sideways) * step;
  // Slide along a wall rather than stopping dead at it. Anywhere already blocked, as after
  // landing in a tight spot, lets you walk out in any direction.
  const stuck = !passable(look.x, look.z);
  const reach = Math.max(1.2, step * 2) / Math.max(step, 1e-6);
  for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
    if ((mx || mz) && (stuck || passable(look.x + mx * reach, look.z + mz * reach))) {
      look.x += mx;
      look.z += mz;
      break;
    }
  }
  look.y = app.groundAt(look.x, look.z);
  if (look.mode !== 'drone') {
    // On foot on a roof: stay on it, and step down where it ends.
    const below = floorUnder(look.x, look.z);
    look.lift = below <= (look.lift ?? 0) + 0.6 || deckAt(look.x, look.z) !== null ? below : look.lift ?? 0;
  } else showFlight();
  app.photographer.x = look.x;
  app.photographer.z = look.z;
  app.photographer.y = look.y;
  if (!shadowFrom || Math.hypot(look.x - shadowFrom.x, look.z - shadowFrom.z) > 120 || turn) {
    shadowFrom = { x: look.x, z: look.z };
    app.shadowsDirty = true;
  }
  updateEyeBar();
  app.dirty = true;
}
