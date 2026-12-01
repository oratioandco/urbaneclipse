#!/usr/bin/env node
/**
 * Download Berlin's named roads from Overpass into data/streets/osm/part_<i>_<j>.json, the same
 * files and the same query as scripts/build_streets.py, so either script can use them. Files that
 * are already there are kept. Public Overpass servers often refuse the whole area at once, hence
 * the 4 x 4 pieces.
 *
 *   node scripts/fetch_streets_osm.mjs
 */
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OSM_DIR = join(ROOT, 'data', 'streets', 'osm');
const CENTRE_LAT = 52.520815;
const CENTRE_LON = 13.409419;
const HALF_SPAN_M = 9500;
const PARTS = 4;
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

mkdirSync(OSM_DIR, { recursive: true });
const dLat = HALF_SPAN_M / 111_320;
const dLon = dLat / Math.cos((CENTRE_LAT * Math.PI) / 180);

/** One box from Overpass; a box the servers refuse is fetched as four quarters and merged. */
async function fetchBox(s, w, n, e, depth = 0) {
  const query =
    '[out:json][timeout:180];way["highway"~"^(trunk|primary|secondary|tertiary|' +
    'unclassified|residential|living_street|pedestrian)$"]["tunnel"!~"yes"]["name"]' +
    `(${s},${w},${n},${e});out tags geom;`;
  for (let attempt = 0; attempt < (depth < 2 ? 3 : 8); attempt++) {
    const url = SERVERS[attempt % SERVERS.length];
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': 'urban-eclipse-build', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(200_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = JSON.parse(await response.text());
      if (body.remark && /timed out|runtime error/i.test(body.remark)) throw new Error(body.remark);
      return body.elements;
    } catch (err) {
      console.log(`  ${url} failed (${err.message})`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  if (depth >= 3) throw new Error('Overpass keeps refusing a small box');
  console.log(`  splitting into quarters (depth ${depth + 1})`);
  const ms = (s + n) / 2;
  const mw = (w + e) / 2;
  const out = [];
  for (const [a, b, c, d] of [[s, w, ms, mw], [s, mw, ms, e], [ms, w, n, mw], [ms, mw, n, e]]) out.push(...(await fetchBox(a, b, c, d, depth + 1)));
  return out;
}

for (let i = 0; i < PARTS; i++) {
  for (let j = 0; j < PARTS; j++) {
    const path = join(OSM_DIR, `part_${i}_${j}.json`);
    if (existsSync(path)) continue;
    const s = CENTRE_LAT - dLat + (2 * dLat * i) / PARTS;
    const n = s + (2 * dLat) / PARTS;
    const w = CENTRE_LON - dLon + (2 * dLon * j) / PARTS;
    const e = w + (2 * dLon) / PARTS;
    console.log(`part_${i}_${j}.json`);
    const elements = await fetchBox(s, w, n, e);
    writeFileSync(path, JSON.stringify({ elements }));
    console.log(`fetched part_${i}_${j}.json (${elements.length} ways)`);
  }
}
console.log('done');
