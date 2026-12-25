/** The line that says where one stands, on the ticket, in the Go-there menu and the calendar entry. */
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { LICHTENBERGER_BRUECKE, STRASSE_DES_17_JUNI } from '../lib/vantages.ts';
import { compassName, sceneFromLatLon } from './eye.js';
import { exitEye, look } from './eyeLevel.js';
import { app } from './state.js';
import { nameStreets, whereWords } from './where.js';

/** Lines this far around are named, and named afresh after so much walking. */
const REACH_M = 1000;
const AGAIN_M = 500;

const places = [LICHTENBERGER_BRUECKE, STRASSE_DES_17_JUNI].flatMap(({ name, points }) =>
  points.map(({ lat, lon }) => {
    const [x, z] = sceneFromLatLon(lat, lon, FERNSEHTURM.lat, FERNSEHTURM.lon);
    return { name, x, z };
  }),
);

let map = null;
/** The city's names and street lines (main.js, once they are loaded). */
export const setStreets = (mapData) => (map = mapData);

let named = null;
/** The street at (x, z) in words, or '' where the map knows none close by. */
export function streetAt(x, z) {
  if (!map || !app.roadXZ) return '';
  if (!named || Math.hypot(named.x - x, named.z - z) > AGAIN_M) {
    named = { x, z, cells: nameStreets(map, app.roadXZ, { x, z, reach: REACH_M }) };
  }
  return whereWords(named.cells, x, z, places);
}

/** The street where one stands in words, or '' where the map knows none close by. */
export function streetHere() {
  return streetAt(look.x, look.z);
}

/** "5.7 km NW of the tower": right wherever one stands, named street or not. */
export function fromTower() {
  const metres = Math.hypot(look.x, look.z);
  if (metres < 50) return 'at the TV tower';
  const far = metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`;
  return `${far} ${compassName((Math.atan2(look.x, -look.z) * 180) / Math.PI)} of the TV tower`;
}

const line = document.getElementById('where');
const [street, tower] = line.querySelectorAll('[data-where]');
line.addEventListener('click', exitEye);
let shown = null;
/** The ticket's line, renewed when one has walked a few metres. */
export function showWhere() {
  if (shown && Math.hypot(shown.x - look.x, shown.z - look.z) < 5) return;
  if (!map) return;
  shown = { x: look.x, z: look.z };
  const name = streetHere();
  street.textContent = name || fromTower();
  tower.textContent = name ? fromTower() : '';
  line.setAttribute('aria-label', `You stand here: ${name ? `${name}, ` : ''}${fromTower()}. Show it on the map`);
}
