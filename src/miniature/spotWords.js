/**
 * The street at a spot in words, shared by the planner (whereabouts.js) and the home page's
 * cards (src/home/stand.js), so the same shot carries the same name in both.
 * No DOM here: it takes the city's map.json and roads.bin once they are loaded.
 */
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { LICHTENBERGER_BRUECKE, STRASSE_DES_17_JUNI } from '../lib/vantages.ts';
import { sceneFromLatLon } from './eye.js';
import { nameStreets, whereParts, whereWords } from './where.js';

/** Lines this far around are named, and named afresh after so much walking. */
const REACH_M = 1000;
const AGAIN_M = 500;

/** Places photographers know by their own name (OpenStreetMap calls the bridge "Frankfurter Allee"). */
export const PLACES = [LICHTENBERGER_BRUECKE, STRASSE_DES_17_JUNI].flatMap(({ name, points }) =>
  points.map(({ lat, lon }) => {
    const [x, z] = sceneFromLatLon(lat, lon, FERNSEHTURM.lat, FERNSEHTURM.lon);
    return { name, x, z };
  }),
);

/**
 * A namer for the loaded map: `parts(x, z)` and `words(x, z)` in scene metres, `atLatLon(lat, lon)`
 * for the parts of a shot's place. `roadXZ` is roads.bin as an Int16Array.
 */
export function makeNamer(map, roadXZ) {
  let named = null;
  const cellsAt = (x, z) => {
    if (!named || Math.hypot(named.x - x, named.z - z) > AGAIN_M) named = { x, z, cells: nameStreets(map, roadXZ, { x, z, reach: REACH_M }) };
    return named.cells;
  };
  return {
    map,
    roadXZ,
    parts: (x, z) => whereParts(cellsAt(x, z), x, z, PLACES),
    words: (x, z) => whereWords(cellsAt(x, z), x, z, PLACES),
    atLatLon(lat, lon) {
      const [x, z] = sceneFromLatLon(lat, lon, FERNSEHTURM.lat, FERNSEHTURM.lon);
      return this.parts(x, z);
    },
  };
}
