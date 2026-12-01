#!/usr/bin/env node
/**
 * Find the streets that frame the Fernsehturm down their middle and write
 * public/streets/tower-streets.json. The rule lives in src/lib/towerStreets.ts.
 *
 * Inputs, both already used by the planner:
 *   - data/streets/osm/part_*.json: named roads from OpenStreetMap
 *     (node scripts/fetch_streets_osm.mjs downloads them).
 *   - public/viewshed/fernsehturm.bin: where the tower's sphere can be seen at eye height
 *     (LoD2 buildings; scripts/build_viewshed.py). Its building cells also give each street's
 *     width.
 *
 *   node scripts/build_tower_streets.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  toXY,
  toLatLon,
  bearing,
  joinWays,
  straightRuns,
  framings,
  framingWord,
  longestStretch,
  towerStreetLens,
} from '../src/lib/towerStreets.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OSM_DIR = join(ROOT, 'data', 'streets', 'osm');
const OUT = join(ROOT, 'public', 'streets', 'tower-streets.json');

// A street shorter than this does not frame anything.
const MIN_RUN_M = 200;
// Houses within this distance of the axis count as the street's walls. A street with walls along
// less than half its length is left out only when it is also wider than an avenue reads (the
// rule of build_streets.py): Karl-Marx-Allee's houses stand back 40 m behind its trees, and it
// is the classic view of the tower down a street.
const WALL_DISTANCE_M = 45;
const MIN_WALL_SHARE = 0.5;
const MAX_OPEN_HALF_WIDTH_M = 45;
// A stretch to stand on must be at least this long, metres.
const MIN_STRETCH_M = 30;

// --- the viewshed -----------------------------------------------------------------------
const header = JSON.parse(readFileSync(join(ROOT, 'public/viewshed/fernsehturm.json'), 'utf8'));
const packed = readFileSync(join(ROOT, 'public/viewshed', header.binary));
const cells = new Uint8Array(header.width * header.height);
{
  let at = 0;
  for (const byte of packed) {
    const length = (byte & 0x3f) + 1;
    cells.fill(byte >> 6, at, at + length);
    at += length;
  }
  if (at !== cells.length) throw new Error('viewshed is truncated');
}
const VISIBLE = header.values.visible;
const BUILDING = header.values.building;
function cell(xy) {
  const { lat, lon } = toLatLon(xy);
  const row = Math.floor((lat - header.latMin) / header.dLat);
  const col = Math.floor((lon - header.lonMin) / header.dLon);
  if (row < 0 || col < 0 || row >= header.height || col >= header.width) return -1;
  return cells[row * header.width + col];
}

// --- the streets ------------------------------------------------------------------------
const ways = new Map();
for (const file of readdirSync(OSM_DIR).filter((f) => f.startsWith('part_'))) {
  for (const way of JSON.parse(readFileSync(join(OSM_DIR, file), 'utf8')).elements) ways.set(way.id, way);
}
const byName = new Map();
for (const way of ways.values()) {
  const points = way.geometry ?? [];
  if (points.length < 2) continue;
  const name = way.tags.name;
  if (!byName.has(name)) byName.set(name, []);
  byName.get(name).push(points.map((p) => toXY(p.lat, p.lon)));
}
console.log(`${ways.size} ways on ${byName.size} named streets`);

let runs = [];
for (const [name, polylines] of byName) {
  for (const chain of joinWays(polylines)) {
    for (const run of straightRuns(chain, MIN_RUN_M)) runs.push({ name, ...run });
  }
}
// Two carriageways of one avenue are one street: keep the longer (as build_streets.py).
runs.sort((p, q) => q.length - p.length);
const kept = [];
for (const run of runs) {
  const axis = bearing(run.a, run.b) % 180;
  const mid = [(run.a[0] + run.b[0]) / 2, (run.a[1] + run.b[1]) / 2];
  const twin = kept.some((o) => {
    if (o.name !== run.name) return false;
    const d = Math.abs(((axis - (bearing(o.a, o.b) % 180) + 270) % 180) - 90);
    if (d >= 4) return false;
    const vx = o.b[0] - o.a[0];
    const vy = o.b[1] - o.a[1];
    const rx = mid[0] - o.a[0];
    const ry = mid[1] - o.a[1];
    const across = Math.abs(vx * ry - vy * rx) / Math.hypot(vx, vy);
    const t = (rx * vx + ry * vy) / (vx * vx + vy * vy);
    return across < 70 && t > -0.1 && t < 1.1;
  });
  if (!twin) kept.push(run);
}
runs = kept;
console.log(`${runs.length} straight stretches of at least ${MIN_RUN_M} m`);

// --- each street, each way along it -------------------------------------------------------
function halfWidth(run) {
  const ux = (run.b[0] - run.a[0]) / run.length;
  const uy = (run.b[1] - run.a[1]) / run.length;
  const widths = [];
  let walled = 0;
  let stations = 0;
  for (let t = 20; t < run.length - 20; t += 25) {
    stations++;
    const p = [run.a[0] + ux * t, run.a[1] + uy * t];
    const sides = [1, -1].map((sign) => {
      for (let off = 4; off < 80; off += 2.5) {
        if (cell([p[0] - sign * uy * off, p[1] + sign * ux * off]) === BUILDING) return off;
      }
      return 80;
    });
    widths.push(Math.min(...sides));
    if (sides[0] < WALL_DISTANCE_M && sides[1] < WALL_DISTANCE_M) walled++;
  }
  if (!stations) return null;
  widths.sort((p, q) => p - q);
  return { halfWidth: widths[Math.floor(widths.length / 2)], wallShare: walled / stations };
}

const round = (v, d) => Number(v.toFixed(d));
const found = [];
for (const run of runs) {
  const width = halfWidth(run);
  if (!width || (width.wallShare < MIN_WALL_SHARE && width.halfWidth > MAX_OPEN_HALF_WIDTH_M)) continue;
  for (const [start, end] of [
    [run.a, run.b],
    [run.b, run.a],
  ]) {
    const stations = framings(start, end, width.halfWidth).map((f) => {
      const ux = (end[0] - start[0]) / run.length;
      const uy = (end[1] - start[1]) / run.length;
      const xy = [start[0] + ux * f.s, start[1] + uy * f.s];
      return { ...f, xy, visible: cell(xy) === VISIBLE };
    });
    const stretch = longestStretch(stations, (f) => f.visible);
    if (!stretch) continue;
    const [i, j] = stretch;
    if (stations[j].s - stations[i].s < MIN_STRETCH_M) continue;
    // Stand at the far end of the stretch: the most compression, the street longest ahead.
    // The far end itself is a visible station; a bridged gap is never chosen.
    const stand = stations[i];
    const centred = stations.slice(i, j + 1).filter((f) => framingWord(f.offsetDeg, f.gapDeg) === 'middle').length / (j - i + 1);
    const p = toLatLon(stand.xy);
    const a = toLatLon(stations[i].xy);
    const b = toLatLon(stations[j].xy);
    found.push({
      name: run.name,
      lat: round(p.lat, 6),
      lon: round(p.lon, 6),
      fromLat: round(a.lat, 6),
      fromLon: round(a.lon, 6),
      toLat: round(b.lat, 6),
      toLon: round(b.lon, 6),
      stretchM: Math.round(stations[j].s - stations[i].s),
      distanceM: Math.round(stand.distanceM),
      bearingDeg: round(bearing(stand.xy, [0, 0]), 2),
      offsetDeg: round(stand.offsetDeg, 2),
      gapDeg: round(stand.gapDeg, 2),
      fit: framingWord(stand.offsetDeg, stand.gapDeg),
      centredShare: round(centred, 2),
      halfWidthM: width.halfWidth,
      lens: towerStreetLens(stand.distanceM),
    });
  }
}

// One street, one direction: keep its longest stretch per 200 m of street.
found.sort((p, q) => q.stretchM - p.stretchM);
const views = [];
for (const v of found) {
  const near = views.some(
    (o) => o.name === v.name && Math.abs(((o.bearingDeg - v.bearingDeg + 540) % 360) - 180) < 3 && Math.hypot(...toXY(o.lat, o.lon).map((c, k) => c - toXY(v.lat, v.lon)[k])) < 200,
  );
  if (!near) views.push(v);
}
// Dead centre first, then the longer stretch.
views.sort((p, q) => p.offsetDeg / p.gapDeg - q.offsetDeg / q.gapDeg || q.stretchM - p.stretchM);

const document = {
  format: 'urban-eclipse-tower-streets',
  version: 1,
  license: 'Derived from OpenStreetMap data, ODbL 1.0. (c) OpenStreetMap contributors. Buildings: Berlin LoD2 (dl-de/zero-2-0).',
  limits: 'Buildings only (LoD2): trees, street furniture and traffic are not checked.',
  rule: 'The tower stands inside the opening at the street\'s far end ("street"), or within half of it ("middle"), seen from the middle of the road at eye height, with its sphere in view.',
  views,
};
writeFileSync(OUT, JSON.stringify(document, null, 0) + '\n');
console.log(`wrote ${views.length} tower streets (${views.filter((v) => v.fit === 'middle').length} in the middle)`);
for (const v of views.slice(0, 60)) {
  console.log(`${v.fit.padEnd(6)} ${v.name.padEnd(32)} ${String(v.distanceM).padStart(5)} m  off ${v.offsetDeg.toFixed(2)}° of ${v.gapDeg.toFixed(2)}°  stretch ${v.stretchM} m  w/2 ${v.halfWidthM}`);
}
