/**
 * The "Tower streets" layer: stretches of street with the Fernsehturm down the middle of the
 * road (public/streets/tower-streets.json, built by scripts/build_tower_streets.mjs, the rule in
 * src/lib/towerStreets.ts). They need no date: the tower stands there every day. A tap on one
 * stands you at its far end looking at the tower, and opens "From here", which lists when the
 * sun or the moon goes behind the tower from that very spot.
 */
import { mapDataUrl } from '../lib/mapDataUrl.ts';
import { sceneFromLatLon } from './eye.js';
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { TOWER_HEIGHT_M } from '../lib/towerStreets.ts';
import { enterEye, fullFrame } from './eyeLevel.js';
import { setDates } from './dates.js';
import { toast } from './share.js';
import { app, invalidate } from './state.js';
import { EYE_HEIGHT } from './towerShots.js';
import { setTowerStreets } from './dayShots.js';
import { MAY_HIDE, treeInRay, treesAlong } from './shotVisibility.js';
import { inLeaf } from '../lib/season.ts';
import { instant } from './clock.js';
import { SPHERE_CENTRE_AGL, SPHERE_RADIUS_M } from './towerShots.js';

const toScene = (lat, lon) => {
  const [x, z] = sceneFromLatLon(lat, lon, FERNSEHTURM.lat, FERNSEHTURM.lon);
  return { x, z, y: (app.groundAt?.(x, z) ?? 0) + 1 };
};

app.towerStreets = [];

/**
 * The list, fetched as soon as the planner loads, alongside the city: main.js waits for it
 * before the first rows, so a tower shot with a spot on a tower street carries its badge from
 * the start (dayShots.js). Null when it could not be had; the planner does not need it.
 */
export const towerStreetsReady = fetch(mapDataUrl('streets', 'tower-streets.json'))
  .then((response) => (response.ok ? response.json() : null))
  .then((doc) => {
    setTowerStreets(doc?.views ?? []);
    return doc;
  })
  .catch(() => null);

/** The layer's own copy, in scene metres: once the terrain is there for the ground heights. */
export async function loadTowerStreets() {
  const doc = await towerStreetsReady;
  if (!doc) return;
  app.towerStreets = doc.views.map((v) => ({
    ...v,
    a: toScene(v.fromLat, v.fromLon),
    b: toScene(v.toLat, v.toLon),
    stand: toScene(v.lat, v.lon),
  }));
  invalidate();
}

const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);

/**
 * How much of the tower's sphere the register's trees hide from a spot, 0 to 1, for a leaf
 * amount (1 in leaf, 0 bare): five rays, to its centre and its top, bottom and sides, through
 * the crowns and trunks the scene draws (shotVisibility.js). Null before the trees load.
 */
function sphereHiddenByTrees(x, z, leaf) {
  const eye = { x, y: app.groundAt(x, z) + EYE_HEIGHT, z };
  const cy = app.groundAt(0, 0) + SPHERE_CENTRE_AGL;
  const flat = Math.hypot(x, z) || 1;
  // Across the sight line, level: the sphere's sides.
  const side = { x: z / flat, z: -x / flat };
  const targets = [
    { x: 0, y: cy, z: 0 },
    { x: 0, y: cy + SPHERE_RADIUS_M, z: 0 },
    { x: 0, y: cy - SPHERE_RADIUS_M, z: 0 },
    { x: side.x * SPHERE_RADIUS_M, y: cy, z: side.z * SPHERE_RADIUS_M },
    { x: -side.x * SPHERE_RADIUS_M, y: cy, z: -side.z * SPHERE_RADIUS_M },
  ].map((t) => {
    const d = { x: t.x - eye.x, y: t.y - eye.y, z: t.z - eye.z };
    const distance = Math.hypot(d.x, d.y, d.z);
    return { dir: { x: d.x / distance, y: d.y / distance, z: d.z / distance }, distance };
  });
  const trees = treesAlong(eye, targets[0].dir, Math.min(1500, flat), leaf);
  if (!trees) return null;
  return targets.filter((t) => treeInRay(eye, t.dir, t.distance, trees)).length / targets.length;
}

/** Spots along a street's marked stretch, every 15 m from its far end, at most 40. */
function stations(street) {
  const { a, b } = street;
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const out = [];
  for (let s = 0; s <= length && out.length < 40; s += 15) out.push({ x: a.x + ((b.x - a.x) * s) / (length || 1), z: a.z + ((b.z - a.z) * s) / (length || 1) });
  return out;
}

/**
 * Rank the streets by their trees once the register has loaded: for each, the first spot from
 * the far end where trees hide no more of the sphere than a shot may lose (MAY_HIDE), in leaf
 * and bare. A street clear in the season of the planner's date is drawn in full and opens at
 * that spot; one that is not is drawn faded, and says when it clears, if it does.
 */
export async function rankTowerStreetsByTrees() {
  await towerStreetsReady;
  for (const street of app.towerStreets) {
    const spots = stations(street);
    const firstClear = (leaf) => {
      for (const spot of spots) {
        const hidden = sphereHiddenByTrees(spot.x, spot.z, leaf);
        if (hidden === null) return undefined;
        if (hidden <= MAY_HIDE + 1e-9) return spot;
      }
      return null;
    };
    street.clearInLeaf = firstClear(1);
    street.clearBare = street.clearInLeaf ?? firstClear(0);
    // One street per task: the main thread stays free for the map.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  ranked++;
  invalidate();
}

let ranked = 0;
let drawn = { key: '', list: [] };
/**
 * What the map draws (overlay.js `drawTowerStreets`): each street with its season's status and
 * its ring on the spot a tap opens; the ones without trees in the way last, on top.
 */
export function towerStreetsToDraw(t = instant()) {
  const key = `${app.towerStreets.length}|${ranked}|${inLeaf(t)}`;
  if (drawn.key !== key) {
    const order = { trees: 0, winter: 1, unchecked: 2, clear: 3 };
    const list = app.towerStreets.map((s) => {
      const status = treeStatus(s, t);
      const spot = status === 'clear' ? (inLeaf(t) ? s.clearInLeaf : s.clearBare) : null;
      return { ...s, status, ring: spot ? { x: spot.x, y: app.groundAt(spot.x, spot.z) + 1, z: spot.z } : s.stand };
    });
    list.sort((p, q) => order[p.status] - order[q.status]);
    drawn = { key, list };
  }
  return drawn.list;
}

/**
 * A street's standing in the season of the planner's date: 'clear' (a spot without trees in the
 * way now), 'winter' (only once the leaves are down), 'trees' (not even then), or 'unchecked'
 * before the register has loaded.
 */
export function treeStatus(street, t = instant()) {
  if (street.clearInLeaf === undefined) return 'unchecked';
  if (inLeaf(t)) return street.clearInLeaf ? 'clear' : street.clearBare ? 'winter' : 'trees';
  return street.clearBare ? 'clear' : 'trees';
}

const TREE_WORDS = {
  clear: 'no street trees in the way from the ring',
  winter: 'street trees hide the sphere until the leaves fall',
  trees: 'street trees in the way here, per the tree register: look for a gap',
  unchecked: 'trees not checked',
};

/** Stand on the street's first tree-clear spot (else its far end), facing the tower, with a lens that shows all of it. */
export function openTowerStreet(street) {
  const status = treeStatus(street);
  const spot = (status === 'clear' ? (inLeaf(instant()) ? street.clearInLeaf : street.clearBare) : null) ?? street.stand;
  const { x, z } = spot;
  // Aim a little under the tower's middle, so the street stays in the frame below it.
  const distance = Math.hypot(x, z);
  const pitch = (Math.atan2(TOWER_HEIGHT_M * 0.42 - EYE_HEIGHT, distance) * 180) / Math.PI;
  const heading = ((Math.atan2(-x, z) * 180) / Math.PI + 360) % 360;
  enterEye(x, z, { heading, pitch, lens: fullFrame(street.lens) });
  toast(`${street.name}: the TV tower ${street.fit === 'middle' ? 'in the middle of the street' : 'down the street'}, ${km(distance)} away; ${TREE_WORDS[status]}.`, 6000);
  // When the sun or moon goes behind the tower from here.
  setDates(true);
}
