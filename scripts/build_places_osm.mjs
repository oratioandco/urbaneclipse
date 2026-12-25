#!/usr/bin/env node
/**
 * Build public/streets/places.json from OpenStreetMap (squares, bridges, parks, stations,
 * viewpoints/landmarks and Berlin quarters). Raw Overpass answers are cached in data/places/osm/
 * (gitignored) so re-running refines the output without hitting Overpass again; pass --refresh to
 * download anew.
 *
 *   node scripts/build_places_osm.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = join(ROOT, 'data', 'places', 'osm');
const OUT_FILE = join(ROOT, 'public', 'streets', 'places.json');
const REFRESH = process.argv.includes('--refresh');

const TOWER_LAT = 52.520815;
const TOWER_LON = 13.409419;
const CORE_BOX = '52.426,13.254,52.615,13.565';
const BERLIN_BOX = '52.34,13.08,52.68,13.76';

const QUERIES = [
  [
    'squares',
    `[out:json][timeout:45];(nwr["place"="square"]["name"](${CORE_BOX});way["highway"="pedestrian"]["area"="yes"]["name"](${CORE_BOX});relation["highway"="pedestrian"]["name"](${CORE_BOX}););out center tags;`,
  ],
  [
    'bridges',
    `[out:json][timeout:45];(nwr["man_made"="bridge"]["name"](${CORE_BOX});way["bridge"]["bridge:name"](${CORE_BOX});way["highway"]["bridge"]["name"](${CORE_BOX}););out geom tags;`,
  ],
  [
    'parks',
    `[out:json][timeout:45];(nwr["leisure"="park"]["name"](${BERLIN_BOX});wr["leisure"="garden"]["access"!="private"]["name"](${CORE_BOX}););out center tags;`,
  ],
  [
    'grounds',
    `[out:json][timeout:45];(nwr["leisure"="recreation_ground"]["name"](${CORE_BOX});nwr["landuse"="recreation_ground"]["name"](${CORE_BOX});wr["leisure"="nature_reserve"]["name"](${CORE_BOX}););out center tags;`,
  ],
  [
    'stations',
    `[out:json][timeout:45];(nwr["railway"~"^(station|halt)$"]["name"](${BERLIN_BOX}););out center tags;`,
  ],
  [
    'landmarks',
    `[out:json][timeout:45];(nwr["tourism"="viewpoint"]["name"](${BERLIN_BOX});nwr["historic"~"^(monument|city_gate|castle)$"]["name"](${BERLIN_BOX});nwr["man_made"="tower"]["name"](${BERLIN_BOX}););out center tags;`,
  ],
  [
    'quarters',
    `[out:json][timeout:45];(node["place"~"^(borough|suburb|quarter)$"]["name"](${BERLIN_BOX}););out center tags;`,
  ],
];

const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

mkdirSync(CACHE_DIR, { recursive: true });

async function loadCategory(name, query) {
  const path = join(CACHE_DIR, `${name}.json`);
  if (!REFRESH && existsSync(path)) {
    return JSON.parse(readFileSync(path, 'utf8')).elements;
  }
  for (let attempt = 0; attempt < 9; attempt++) {
    const url = SERVERS[attempt % SERVERS.length];
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'User-Agent': 'urban-eclipse-build',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = JSON.parse(await response.text());
      if (body.remark && /timed out|runtime error/i.test(body.remark)) throw new Error(body.remark);
      writeFileSync(path, JSON.stringify({ elements: body.elements }));
      console.log(`fetched ${name}: ${body.elements.length} elements`);
      await new Promise((r) => setTimeout(r, 1500));
      return body.elements;
    } catch (err) {
      console.log(`  ${name} via ${url} failed (${err.message})`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  throw new Error(`Overpass failed for ${name}`);
}

const metresBetween = (lat1, lon1, lat2, lon2) => {
  const dy = (lat2 - lat1) * 111_320;
  const dx = (lon2 - lon1) * 111_320 * Math.cos(((lat1 + lat2) * Math.PI) / 360);
  return Math.hypot(dx, dy);
};

function pointOf(el) {
  if (typeof el.lat === 'number' && typeof el.lon === 'number') return { lat: el.lat, lon: el.lon };
  if (el.center && typeof el.center.lat === 'number') return { lat: el.center.lat, lon: el.center.lon };
  if (Array.isArray(el.geometry) && el.geometry.length) {
    // For a polyline (such as a road bridge), pick the vertex nearest the middle of its arc length,
    // so the standing point lies on the bridge deck itself rather than between two curved spans.
    if (el.type === 'way') {
      const pts = el.geometry;
      const first = pts[0];
      const last = pts[pts.length - 1];
      const closed = pts.length > 3 && first.lat === last.lat && first.lon === last.lon;
      if (!closed) {
        let total = 0;
        const cum = [0];
        for (let i = 1; i < pts.length; i++) {
          total += metresBetween(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
          cum.push(total);
        }
        const half = total / 2;
        for (let i = 1; i < pts.length; i++) {
          if (cum[i] >= half) {
            const seg = cum[i] - cum[i - 1] || 1;
            const f = (half - cum[i - 1]) / seg;
            return {
              lat: pts[i - 1].lat + (pts[i].lat - pts[i - 1].lat) * f,
              lon: pts[i - 1].lon + (pts[i].lon - pts[i - 1].lon) * f,
            };
          }
        }
      }
    }
    let sLat = 0;
    let sLon = 0;
    for (const p of el.geometry) {
      sLat += p.lat;
      sLon += p.lon;
    }
    return { lat: sLat / el.geometry.length, lon: sLon / el.geometry.length };
  }
  return null;
}

const KIND_RANK = { bridge: 0, square: 1, park: 2, landmark: 3, station: 4, quarter: 5 };
const KIND_CODE = { bridge: 'b', square: 'q', park: 'p', landmark: 'l', station: 's', quarter: 'd' };

const raw = [];
function push(name, lat, lon, kind, priority = 0) {
  const clean = (name ?? '').trim().replace(/\s+/g, ' ');
  if (!clean || clean.length < 2 || clean.length > 64) return;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  raw.push({ name: clean, lat, lon, kind, rank: KIND_RANK[kind] * 10 + priority });
}

const data = Object.fromEntries(await Promise.all(QUERIES.map(async ([k, q]) => [k, await loadCategory(k, q)])));

const CARRIAGEWAY = /^(trunk|primary|secondary|tertiary|unclassified|residential|pedestrian|living_street)$/;
function wayLengthM(el) {
  const pts = el.geometry;
  if (!Array.isArray(pts) || pts.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += metresBetween(pts[i - 1].lat, pts[i - 1].lon, pts[i].lat, pts[i].lon);
  return total;
}

for (const el of data.bridges) {
  const t = el.tags ?? {};
  if (t.access === 'private') continue;
  const pos = pointOf(el);
  if (!pos) continue;
  const roadBonus = CARRIAGEWAY.test(t.highway ?? '') ? 0 : t.highway ? 1.5 : 2;
  const lenBonus = Math.max(0, 1 - wayLengthM(el) / 500);
  const bridgeName = t['bridge:name'];
  if (bridgeName) {
    push(bridgeName, pos.lat, pos.lon, 'bridge', roadBonus + lenBonus);
  } else if (t.man_made === 'bridge' && t.name) {
    push(t.name, pos.lat, pos.lon, 'bridge', 2 + lenBonus);
  } else if (t.highway && t.name && /(brücke|steg|viadukt)$/i.test(t.name) && !/^(an der|am|zur|unter der)\s/i.test(t.name)) {
    push(t.name, pos.lat, pos.lon, 'bridge', roadBonus + lenBonus);
  }
}

for (const el of data.squares) {
  const t = el.tags ?? {};
  if (t.access === 'private') continue;
  const pos = pointOf(el);
  if (!pos) continue;
  push(t.name, pos.lat, pos.lon, 'square', t.place === 'square' ? 0 : 1);
}

const NOISE_PARK = /^(liegewiese|eingang\b|spielplatz\b|wasserspielplatz\b|hundewiese|wiesen-biotop|meeting point|sportplatz\b|schul-umwelt|kleingarten|kolonie\b)/i;
for (const el of data.parks) {
  const t = el.tags ?? {};
  if (t.access === 'private' || NOISE_PARK.test(t.name ?? '')) continue;
  const pos = pointOf(el);
  if (!pos) continue;
  const dist = metresBetween(TOWER_LAT, TOWER_LON, pos.lat, pos.lon);
  // Keep every named park inside 10.5 km, and notable parks (with Wikidata/Wikipedia) further out.
  if (dist > 10_500 && !t.wikidata && !t.wikipedia) continue;
  push(t.name, pos.lat, pos.lon, 'park', t.wikidata ? 0 : 1);
}

for (const el of data.grounds) {
  const t = el.tags ?? {};
  if (t.access === 'private' || NOISE_PARK.test(t.name ?? '')) continue;
  const pos = pointOf(el);
  if (!pos) continue;
  if (!/(feld|südgelände|flugfeld|park|heide|aue|fließ|wiese)/i.test(t.name ?? '') && !t.wikidata) continue;
  push(t.name, pos.lat, pos.lon, 'park', t.wikidata ? 0 : 2);
}

for (const el of data.stations) {
  const t = el.tags ?? {};
  if (t.station === 'miniature' || t.railway === 'narrow_gauge' || /parkeisenbahn/i.test(t.operator ?? '')) continue;
  const pos = pointOf(el);
  if (!pos) continue;
  const name = (t.name ?? '').replace(/\s*\(tief\)\s*$/i, '').trim();
  if (!name) continue;
  const short = name.replace(/^Berlin[-\s]+/i, '').trim();
  const clean = short.length >= 4 ? short : name;
  push(clean, pos.lat, pos.lon, 'station', t.station === 'subway' ? 1 : 0);
}

for (const el of data.landmarks) {
  const t = el.tags ?? {};
  if (t.access === 'private') continue;
  const pos = pointOf(el);
  if (!pos) continue;
  const name = (t.name ?? '').trim();
  if (!name || /^(view to|blick auf|aussichtspunkt$|radaranlage|funkmast|sendemast)/i.test(name)) continue;
  const notable = Boolean(t.wikidata || t.wikipedia || t.tourism === 'viewpoint');
  if (!notable) continue;
  push(name, pos.lat, pos.lon, 'landmark', t.wikidata ? 0 : 2);
}

for (const el of data.quarters) {
  const t = el.tags ?? {};
  const pos = pointOf(el);
  if (!pos) continue;
  push(t.name, pos.lat, pos.lon, 'quarter', t.place === 'borough' ? 0 : 1);
}

// Group identical names within 750 m into a single place, keeping the highest-priority point
// (so a bridge carriageway beats a bridge outline, and a square beats its subway entrance).
// Same-named places further apart (e.g. two Viktoriaparks 13 km apart, or two Schlossbrücken 6 km
// apart) remain separate rows.
const byName = new Map();
for (const item of raw) {
  const key = item.name.toLowerCase();
  if (!byName.has(key)) byName.set(key, []);
  byName.get(key).push(item);
}

const places = [];
for (const items of byName.values()) {
  items.sort((a, b) => a.rank - b.rank);
  const clusters = [];
  for (const item of items) {
    const near = clusters.find((c) => c.some((m) => metresBetween(item.lat, item.lon, m.lat, m.lon) <= 750));
    if (near) near.push(item);
    else clusters.push([item]);
  }
  for (const cluster of clusters) {
    cluster.sort((a, b) => a.rank - b.rank);
    const best = cluster[0];
    places.push([
      best.name,
      Number(best.lat.toFixed(5)),
      Number(best.lon.toFixed(5)),
      KIND_CODE[best.kind],
    ]);
  }
}

places.sort((a, b) => a[0].localeCompare(b[0], 'de') || a[1] - b[1]);

const doc = {
  format: 'urban-eclipse-places',
  version: 1,
  license: 'Derived from OpenStreetMap data, ODbL 1.0. (c) OpenStreetMap contributors.',
  kinds: { b: 'bridge', q: 'square', p: 'park', l: 'landmark', s: 'station', d: 'quarter' },
  places,
};

const json = JSON.stringify(doc);
writeFileSync(OUT_FILE, json + '\n');
console.log(`wrote ${places.length} places (${(Buffer.byteLength(json) / 1024).toFixed(1)} KB) to ${OUT_FILE}`);
