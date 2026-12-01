/**
 * Tower streets: stretches of street from which the Fernsehturm stands down the middle of the
 * road, framed by the street's far end. Pure geometry, no fetch, no DOM; the builder
 * (scripts/build_tower_streets.mjs) feeds it OpenStreetMap streets and the tower's viewshed and
 * writes public/streets/tower-streets.json, which the planner draws as a layer.
 *
 * The rule, as a photographer sees it. Stand in the middle of a straight street and look down
 * it: the two rows of houses close in on its far end. The tower is "down the street" when it
 * stands inside that opening, that is when its angle off the street's axis is no larger than
 * the angle the far end's half-width makes from where one stands. It is "in the middle" when
 * it is within half of that. A tower further off the axis rises over the roofs beside the
 * street, which is a picture too, but not this one.
 *
 * Positions are metres east (x) and north (y) of the tower on a plane tangent at the tower.
 * Inside the 9.5 km the data covers, that plane is within 0.15 % of the ellipsoid, a few
 * hundredths of a degree in a bearing, against tolerances of a degree or more.
 */

export const TOWER_LAT = 52.520815;
export const TOWER_LON = 13.409419;

/** WGS84 radii of curvature at the tower's latitude, metres per radian. */
const A = 6378137;
const E2 = 0.00669437999014;
const PHI0 = (TOWER_LAT * Math.PI) / 180;
const W = Math.sqrt(1 - E2 * Math.sin(PHI0) ** 2);
const M_NORTH = (A * (1 - E2)) / W ** 3;
const N_EAST = (A / W) * Math.cos(PHI0);

export type XY = readonly [number, number];

export function toXY(lat: number, lon: number): XY {
  return [((lon - TOWER_LON) * Math.PI * N_EAST) / 180, ((lat - TOWER_LAT) * Math.PI * M_NORTH) / 180];
}

export function toLatLon([x, y]: XY): { lat: number; lon: number } {
  return { lat: TOWER_LAT + (y * 180) / (Math.PI * M_NORTH), lon: TOWER_LON + (x * 180) / (Math.PI * N_EAST) };
}

/** Compass bearing from a to b, degrees clockwise from true north. */
export function bearing(a: XY, b: XY): number {
  return ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360;
}

const MAX_TURN_RAD = (12 * Math.PI) / 180;
const key = (p: XY) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
const heading = (a: XY, b: XY) => Math.atan2(b[0] - a[0], b[1] - a[1]);

/** Join one street's ways end to end wherever its direction carries on (as build_streets.py). */
export function joinWays(polylines: ReadonlyArray<ReadonlyArray<XY>>): XY[][] {
  const used = polylines.map(() => false);
  const ends = new Map<string, number[]>();
  polylines.forEach((line, i) => {
    for (const p of [line[0], line[line.length - 1]]) {
      const k = key(p);
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k)!.push(i);
    }
  });
  const chains: XY[][] = [];
  polylines.forEach((line, i) => {
    if (used[i]) return;
    used[i] = true;
    let current = [...line];
    for (let pass = 0; pass < 2; pass++) {
      for (;;) {
        const last = current[current.length - 1];
        const h = heading(current[current.length - 2], last);
        let best: XY[] | null = null;
        let bestIndex = -1;
        let bestTurn = MAX_TURN_RAD;
        for (const j of ends.get(key(last)) ?? []) {
          if (used[j]) continue;
          let other = [...polylines[j]];
          if (Math.hypot(other[0][0] - last[0], other[0][1] - last[1]) > 0.2) other = other.reverse();
          if (Math.hypot(other[0][0] - last[0], other[0][1] - last[1]) > 0.2) continue;
          const turn = Math.abs(((heading(other[0], other[1]) - h + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
          if (turn < bestTurn) {
            best = other;
            bestIndex = j;
            bestTurn = turn;
          }
        }
        if (!best) break;
        used[bestIndex] = true;
        current = current.concat(best.slice(1));
      }
      current.reverse();
    }
    chains.push(current);
  });
  return chains;
}

/** Straight runs of a chain: no point strays more than maxDeviationM from the chord. */
export function straightRuns(chain: ReadonlyArray<XY>, minLengthM: number, maxDeviationM = 6): Array<{ a: XY; b: XY; length: number }> {
  const runs: Array<{ a: XY; b: XY; length: number }> = [];
  let i = 0;
  while (i < chain.length - 1) {
    let best = -1;
    for (let j = i + 1; j < chain.length; j++) {
      const a = chain[i];
      const vx = chain[j][0] - a[0];
      const vy = chain[j][1] - a[1];
      const length = Math.hypot(vx, vy);
      if (length === 0) continue;
      let worst = 0;
      for (let k = i + 1; k < j; k++) {
        const d = Math.abs(vx * (chain[k][1] - a[1]) - vy * (chain[k][0] - a[0])) / length;
        if (d > worst) worst = d;
      }
      if (worst > maxDeviationM) break;
      best = j;
    }
    if (best < 0) {
      i++;
      continue;
    }
    const length = Math.hypot(chain[best][0] - chain[i][0], chain[best][1] - chain[i][1]);
    if (length >= minLengthM) {
      runs.push({ a: chain[i], b: chain[best], length });
      i = best;
    } else {
      i++;
    }
  }
  return runs;
}

/**
 * The nearest the street ahead may end and still frame the tower, metres. Nearer than this the
 * far opening is so wide that a tower well off the axis still passes, and the street no longer
 * reads as leading to it.
 */
export const MIN_FRAME_AHEAD_M = 250;
/** Closer than this the tower no longer fits a frame with the street in it, metres. */
export const MIN_TOWER_DISTANCE_M = 400;

export interface Framing {
  /** Metres from the run's start, along the axis. */
  s: number;
  /** The tower's angle off the axis, degrees. */
  offsetDeg: number;
  /** Half the angle of the street's far opening from here, degrees. */
  gapDeg: number;
  /** Distance to the tower, metres. */
  distanceM: number;
}

/**
 * How the tower sits in the street at each station along a straight run, looking from `start`
 * towards `end` (stations every `stepM`). Stations from which the tower is not ahead, too near,
 * or outside the far opening are left out.
 */
export function framings(start: XY, end: XY, halfWidthM: number, stepM = 10): Framing[] {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const ux = (end[0] - start[0]) / length;
  const uy = (end[1] - start[1]) / length;
  // The tower is the origin.
  const along = -start[0] * ux - start[1] * uy;
  const lateral = Math.abs(-start[0] * uy + start[1] * ux);
  const out: Framing[] = [];
  for (let s = 0; s <= length; s += stepM) {
    const ahead = along - s;
    const distanceM = Math.hypot(ahead, lateral);
    if (ahead <= 0 || distanceM < MIN_TOWER_DISTANCE_M) break;
    const offsetDeg = (Math.atan2(lateral, ahead) * 180) / Math.PI;
    let gapDeg: number;
    if (along > length) {
      // The street ends before the tower: its far end is the frame.
      const toEnd = length - s;
      if (toEnd < MIN_FRAME_AHEAD_M) break;
      gapDeg = (Math.atan2(halfWidthM, toEnd) * 180) / Math.PI;
    } else {
      // The street runs on past the tower: the tower stands in its corridor or not at all.
      gapDeg = lateral <= halfWidthM ? offsetDeg : -1;
    }
    if (offsetDeg <= gapDeg) out.push({ s, offsetDeg, gapDeg, distanceM });
  }
  return out;
}

/** "in the middle" when the tower is within half the far opening, else "down the street". */
export function framingWord(offsetDeg: number, gapDeg: number): 'middle' | 'street' {
  return offsetDeg <= gapDeg / 2 ? 'middle' : 'street';
}

/**
 * The longest stretch of consecutive stations that pass `ok`, bridging gaps of up to `bridgeM`
 * (one parked lorry's worth of viewshed noise). Returns the indexes, inclusive, or null.
 */
export function longestStretch<T extends { s: number }>(items: ReadonlyArray<T>, ok: (item: T) => boolean, bridgeM = 20): [number, number] | null {
  let best: [number, number] | null = null;
  let from = -1;
  let lastOk = -1;
  items.forEach((item, i) => {
    if (!ok(item)) return;
    if (from < 0 || item.s - items[lastOk].s > bridgeM + 1e-6) from = i;
    lastOk = i;
    if (!best || items[i].s - items[from].s > items[best[1]].s - items[best[0]].s) best = [from, i];
  });
  return best;
}

/** The full height of the Fernsehturm, metres (antenna tip, 368 m). */
export const TOWER_HEIGHT_M = 368;

/**
 * A lens that shows the whole tower over the street: the tower takes about 60 % of a landscape
 * frame's height (24 mm on full frame), snapped to common focal lengths.
 */
export function towerStreetLens(distanceM: number): number {
  const spanRad = Math.atan2(TOWER_HEIGHT_M, distanceM);
  const mm = 12 / Math.tan(spanRad / 0.6 / 2);
  const lenses = [24, 28, 35, 50, 70, 85, 105, 135, 200, 300, 400];
  return lenses.reduce((best, l) => (Math.abs(Math.log(l / mm)) < Math.abs(Math.log(best / mm)) ? l : best));
}

/** A tower street as public/streets/tower-streets.json lists it (the fields the planner uses). */
export interface TowerStreet {
  name: string;
  lat: number;
  lon: number;
  fromLat: number;
  fromLon: number;
  toLat: number;
  toLon: number;
  halfWidthM: number;
  fit: 'middle' | 'street';
}

/**
 * The tower street a point stands on, or null: within the middle half of the road across
 * (at least 6 m either side of the axis) and along its marked stretch, 15 m over either end.
 * A sun or moon tower shot whose spot passes this has the tower down that street too.
 */
export function towerStreetAt<T extends TowerStreet>(lat: number, lon: number, streets: ReadonlyArray<T>): T | null {
  const p = toXY(lat, lon);
  for (const s of streets) {
    const a = toXY(s.fromLat, s.fromLon);
    const b = toXY(s.toLat, s.toLon);
    const vx = b[0] - a[0];
    const vy = b[1] - a[1];
    const length = Math.hypot(vx, vy) || 1;
    const along = ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / length;
    if (along < -15 || along > length + 15) continue;
    const across = Math.abs((p[0] - a[0]) * vy - (p[1] - a[1]) * vx) / length;
    if (across <= Math.max(6, s.halfWidthM * 0.5)) return s;
  }
  return null;
}
