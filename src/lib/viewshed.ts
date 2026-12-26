/**
 * Where a landmark's sphere can be seen from eye height. Pure, no Cesium, no fetch.
 *
 * Built offline by scripts/build_viewshed.py from the LoD2 buildings. It knows nothing
 * about trees or street furniture, so "visible" means no building is in the way.
 */
import { mapDataUrl } from './mapDataUrl';
import { inLeaf } from './season';

export const VIEW_BLOCKED = 0;
export const VIEW_VISIBLE = 1;
export const VIEW_BUILDING = 2;
/**
 * Only in the viewsheds of the low landmarks (Siegessäule, Brandenburger Tor): the figure is
 * in view from here, but the sight line carried on past it ends on a building, so a disc
 * behind the figure would itself be behind houses. Not a place to stand for a shot.
 */
export const VIEW_NO_SKY = 3;
/** In view, but open water: nobody can stand here. Set by `applyWater`, never in a file. */
export const VIEW_WATER = 4;

export type ViewState = typeof VIEW_BLOCKED | typeof VIEW_VISIBLE | typeof VIEW_BUILDING | typeof VIEW_NO_SKY | typeof VIEW_WATER;

export interface ViewshedHeader {
  format: string;
  version: number;
  width: number;
  height: number;
  latMin: number;
  lonMin: number;
  dLat: number;
  dLon: number;
}

export interface Viewshed {
  header: ViewshedHeader;
  cells: Uint8Array;
  /**
   * What the city's tree register puts in the frame of a shot taken from a place at an instant
   * (`treeTest`): 0 nothing, 1 bare trees that leave the shot, 2 trees in the way. Set on the
   * tower's viewshed when its list of such places has loaded; it covers the whole model,
   * whatever the shot is of.
   */
  treesAt?: (lat: number, lon: number, t: number, tag?: string | number) => 0 | 1 | 2;
  /** The days the scene mask and the tree list were measured for (`YYYY-MM-DD`, Berlin days), when the mask says. */
  covered?: { from: string; to: string };
}

/**
 * A test for "trees in the way here" from a list of places where they were found to be
 * (public/viewshed/trees-in-the-way.json: measured in the planner's scene against the tree
 * register by scripts/adversarial/rows.mjs --trees). A place counts when it is a listed one, to
 * a metre: the pipeline's spots are worked out the same way every time, and each of a row's own
 * spots is measured, so nothing has to be guessed for the spot next door. (Counting the cells
 * round a listed place said "trees in the way" of 318 rows a year whose own spot was clear.)
 */
export function treeTest(
  spots: ReadonlyArray<ReadonlyArray<number | string>>,
  bare: ReadonlyArray<ReadonlyArray<number | string>> = [],
): (lat: number, lon: number, t: number, tag?: string | number) => 0 | 1 | 2 {
  // The list keeps six decimals: round to those first, so a spot and its own entry always agree.
  // A third entry tags a place whose answer depends on more than the place: a street's, on how
  // high the sun stands down it.
  const key = (lat: number, lon: number, tag?: string | number) => `${Math.round(Number(lat.toFixed(6)) * 1e5)},${Math.round(Number(lon.toFixed(6)) * 1e5)}${tag === undefined ? '' : `,${tag}`}`;
  const set = (list: ReadonlyArray<ReadonlyArray<number | string>>) => new Set(list.map(([lat, lon, tag]) => key(Number(lat), Number(lon), tag)));
  const inLeafList = set(spots);
  const bareList = set(bare);
  // In leaf (src/lib/season.ts) a listed place has trees in the way. Out of leaf it has bare
  // trees in the frame, and they are in the way only where the bare trees were found to be.
  return (lat, lon, t, tag) => {
    const k = key(lat, lon, tag);
    if (inLeaf(t)) return inLeafList.has(k) ? 2 : 0;
    return bareList.has(k) ? 2 : inLeafList.has(k) ? 1 : 0;
  };
}

/** Expand the packed runs: one byte each, value in the top 2 bits, length - 1 below. */
export function decodeViewshed(header: ViewshedHeader, packed: Uint8Array): Viewshed {
  if (header.format !== 'urban-eclipse-viewshed' || header.version !== 1) {
    throw new Error(`unexpected viewshed format ${header.format} v${header.version}`);
  }
  const total = header.width * header.height;
  const cells = new Uint8Array(total);
  let at = 0;
  for (let i = 0; i < packed.length; i++) {
    const byte = packed[i];
    const length = (byte & 0x3f) + 1;
    if (at + length > total) throw new Error('viewshed data is longer than its grid');
    cells.fill(byte >> 6, at, at + length);
    at += length;
  }
  if (at !== total) throw new Error('viewshed data is truncated');
  return { header, cells };
}

/** The state at a position. Outside the grid there is no data, which reads as blocked. */
export function sampleViewshed(view: Viewshed, lat: number, lon: number): ViewState {
  const { header, cells } = view;
  const row = Math.floor((lat - header.latMin) / header.dLat);
  const col = Math.floor((lon - header.lonMin) / header.dLon);
  if (row < 0 || col < 0 || row >= header.height || col >= header.width) return VIEW_BLOCKED;
  return cells[row * header.width + col] as ViewState;
}

/**
 * How far round a spot the scene's verdict is taken to hold, metres: its own 5 m cell and the
 * ones touching it. It was 25 m, and one refused spot took the next minutes' spots of the same
 * pass with it untested: 478 of the 778 passes that left the year's list had a spot the scene
 * shows the shot from.
 */
export const SCENE_MASK_M = 8;

/**
 * Spots the viewshed calls visible from which the planner's own scene, in full detail, finds
 * the landmark hidden or the shot not where its row says: marked blocked, 25 m round each.
 * The viewshed is LoD2 roofs on a 2.5 m raster over DGM1 ground; the scene has the same
 * buildings as meshes on a terrain of 40 m cells, and the two disagree in places (an
 * embankment the coarse terrain flattens puts the eye metres lower, behind a roof). A row that
 * cannot be opened onto its shot is not listed, so what the scene refuses is taken out here.
 * The spots are measured, not guessed: scripts/adversarial/rows.mjs --mask opens every row of
 * a year and writes down the ones that fail (public/viewshed/<landmark>-scene.json).
 */
export function applySceneMask(view: Viewshed, spots: ReadonlyArray<readonly [number, number]>): Viewshed {
  const { header, cells } = view;
  const reachRows = Math.ceil(SCENE_MASK_M / (header.dLat * 111_320));
  for (const [lat, lon] of spots) {
    const row0 = Math.floor((lat - header.latMin) / header.dLat);
    const col0 = Math.floor((lon - header.lonMin) / header.dLon);
    const metresPerCol = header.dLon * 111_320 * Math.cos((lat * Math.PI) / 180);
    const reachCols = Math.ceil(SCENE_MASK_M / metresPerCol);
    for (let row = row0 - reachRows; row <= row0 + reachRows; row++) {
      for (let col = col0 - reachCols; col <= col0 + reachCols; col++) {
        if (row < 0 || col < 0 || row >= header.height || col >= header.width) continue;
        if (Math.hypot((row - row0) * header.dLat * 111_320, (col - col0) * metresPerCol) > SCENE_MASK_M) continue;
        const i = row * header.width + col;
        if (cells[i] === VIEW_VISIBLE) cells[i] = VIEW_BLOCKED;
      }
    }
  }
  return view;
}

/**
 * Take the rivers, canals and lakes out of a viewshed: a visible cell on open water becomes
 * VIEW_WATER, so no shot is offered from it and the pipeline looks for a dry spot of the same
 * pass. Open water has the best view of the tower there is, and before this the moonset of
 * 21 December 2026 opened in the middle of the Spree. `water` is public/viewshed/water.bin
 * (scripts/build_water.py: OpenStreetMap's water less the bridges one may walk on), in the
 * viewshed's own packed form and on the tower viewshed's grid.
 */
export function applyWater(view: Viewshed, water: Uint8Array): Viewshed {
  const { cells } = view;
  const wet = decodeViewshed(view.header, water).cells;
  for (let i = 0; i < cells.length; i++) if (wet[i] && cells[i] === VIEW_VISIBLE) cells[i] = VIEW_WATER;
  return view;
}

const loading = new Map<string, Promise<Viewshed>>();

/**
 * A landmark's viewshed (`fernsehturm`, `siegessaeule`, `brandenburger-tor`: the files in
 * public/viewshed). Fetched once and shared; a failure clears the cache so a later attempt
 * can succeed.
 */
export function loadViewshed(landmark = 'fernsehturm'): Promise<Viewshed> {
  let pending = loading.get(landmark);
  if (!pending) {
    pending = (async () => {
      const headerResponse = await fetch(mapDataUrl('viewshed', `${landmark}.json`));
      if (!headerResponse.ok) throw new Error(`viewshed header: HTTP ${headerResponse.status}`);
      const header = (await headerResponse.json()) as ViewshedHeader & { binary: string; water?: string; sceneMask?: string; treeSpots?: string };
      const bytes = async (name: string) => {
        const response = await fetch(mapDataUrl('viewshed', name));
        if (!response.ok) throw new Error(`viewshed data: HTTP ${response.status}`);
        return new Uint8Array(await response.arrayBuffer());
      };
      const [packed, water] = await Promise.all([bytes(header.binary), header.water ? bytes(header.water) : null]);
      const view = decodeViewshed(header, packed);
      // Without the water a shot could stand in the river, so unlike the lists below it must load.
      if (water) applyWater(view, water);
      // What the planner's scene refuses, where there is such a list (the tower has one).
      const list = (name?: string) => (name ? fetch(mapDataUrl('viewshed', name)).then((r) => (r.ok ? r.json() : null), () => null) : null);
      const [mask, trees] = await Promise.all([list(header.sceneMask), list(header.treeSpots)]);
      if (mask?.spots) applySceneMask(view, mask.spots);
      if (trees?.spots) view.treesAt = treeTest(trees.spots, trees.bare ?? []);
      if (mask?.covered) view.covered = mask.covered;
      return view;
    })().catch((err: unknown) => {
      loading.delete(landmark);
      throw err;
    });
    loading.set(landmark, pending);
  }
  return pending;
}
