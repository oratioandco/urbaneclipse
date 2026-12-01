/**
 * The "Tower streets" layer: stretches of street with the Fernsehturm down the middle of the
 * road (public/streets/tower-streets.json, built by scripts/build_tower_streets.mjs, the rule in
 * src/lib/towerStreets.ts). They need no date: the tower stands there every day. A tap on one
 * stands you at its far end looking at the tower, and opens "From here", which lists when the
 * sun or the moon goes behind the tower from that very spot.
 */
import { sceneFromLatLon } from './eye.js';
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { TOWER_HEIGHT_M } from '../lib/towerStreets.ts';
import { enterEye, fullFrame } from './eyeLevel.js';
import { setDates } from './dates.js';
import { toast } from './share.js';
import { app, invalidate } from './state.js';
import { EYE_HEIGHT } from './towerShots.js';

const toScene = (lat, lon) => {
  const [x, z] = sceneFromLatLon(lat, lon, FERNSEHTURM.lat, FERNSEHTURM.lon);
  return { x, z, y: (app.groundAt?.(x, z) ?? 0) + 1 };
};

app.towerStreets = [];

/** Load once; the ground heights come from the terrain, so wait until it is there. */
export async function loadTowerStreets() {
  try {
    const response = await fetch('/streets/tower-streets.json');
    if (!response.ok) return;
    const doc = await response.json();
    app.towerStreets = doc.views.map((v) => ({
      ...v,
      a: toScene(v.fromLat, v.fromLon),
      b: toScene(v.toLat, v.toLon),
      stand: toScene(v.lat, v.lon),
    }));
    invalidate();
  } catch {
    // Without the list the layer is empty; the rest of the planner does not need it.
  }
}

const km = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);

/** Stand at the street's far end, facing the tower, with a lens that shows all of it. */
export function openTowerStreet(street) {
  const { x, z } = street.stand;
  // Aim a little under the tower's middle, so the street stays in the frame below it.
  const pitch = (Math.atan2(TOWER_HEIGHT_M * 0.42 - EYE_HEIGHT, street.distanceM) * 180) / Math.PI;
  enterEye(x, z, { heading: street.bearingDeg, pitch, lens: fullFrame(street.lens) });
  toast(`${street.name}: the TV tower ${street.fit === 'middle' ? 'in the middle of the street' : 'down the street'}, ${km(street.distanceM)} away. Walk the marked ${street.stretchM} m; trees not checked.`, 6000);
  // When the sun or moon goes behind the tower from here.
  setDates(true);
}
