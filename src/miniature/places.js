/**
 * Finding a place by name or coordinates (pure, no DOM and no Three.js).
 *
 * Combines the street labels the map already loads (map.json), the static OpenStreetMap places
 * file (public/streets/places.json: squares, bridges, parks, landmarks, stations and quarters),
 * and surveyed vantages (src/lib/vantages.ts). Nothing typed ever leaves the browser.
 */
import { FERNSEHTURM } from '../lib/landmarks.ts';
import { LICHTENBERGER_BRUECKE } from '../lib/vantages.ts';
import { compassName, latLonFromScene, sceneFromLatLon } from './eye.js';

/** Default usable half-side of the 9 km model, matching locate.js (`uHalf - 100`). */
export const MODEL_HALF_M = 9300;
/** Anchors of the same name within this distance belong to one continuous street or place. */
export const SAME_PLACE_M = 1200;

const KIND_RANK = {
  vantage: 0,
  bridge: 1,
  square: 2,
  park: 3,
  landmark: 4,
  station: 5,
  street: 6,
  quarter: 7,
};

export const KIND_WORDS = {
  bridge: 'bridge',
  square: 'square',
  park: 'park',
  landmark: 'landmark',
  station: 'station',
  street: 'street',
  quarter: 'district',
};

/**
 * Fold a German place name or search query so case, umlauts ("ü" / "ue" / "u"), "ß" / "ss",
 * hyphens and abbreviations ("Str." / "Straße", "Pl." / "Platz", "Br." / "Brücke") match.
 */
export function foldPlace(text, { asciiUmlaut = false } = {}) {
  let s = String(text ?? '').toLowerCase();
  if (asciiUmlaut) {
    s = s.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
  } else {
    s = s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  }
  s = s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-./,;:()+'’"„“]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';
  // Canonicalise street, square and bridge endings whether written attached or separate.
  s = s
    .replace(/(^|\s)str(?=\s|$)/g, '$1strasse')
    .replace(/([a-z]{2,})str(?=\s|$)/g, '$1 strasse')
    .replace(/([a-z]{2,})strasse(?=\s|$)/g, '$1 strasse')
    .replace(/(^|\s)pl(?=\s|$)/g, '$1platz')
    .replace(/([a-z]{3,})pl(?=\s|$)/g, '$1 platz')
    .replace(/([a-z]{3,})platz(?=\s|$)/g, '$1 platz')
    .replace(/(^|\s)br(?=\s|$)/g, '$1bruecke')
    .replace(/([a-z]{3,})(bruecke|brucke)(?=\s|$)/g, asciiUmlaut ? '$1 brucke' : '$1 bruecke')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

/** Distance and direction from the TV tower, in the planner's own words (whereabouts.js). */
export function fromTowerWords(x, z) {
  const metres = Math.hypot(x, z);
  if (metres < 50) return 'at the TV tower';
  const far = metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`;
  return `${far} ${compassName((Math.atan2(x, -z) * 180) / Math.PI)} of the TV tower`;
}

export const outsideMessage = (place, half = MODEL_HALF_M) =>
  `${place.name} is ${place.fromTower}, outside the ${Math.round(half / 1000)} km model.`;

export const notFoundMessage = (query) =>
  `No place named \u201c${String(query ?? '').trim()}\u201d found.`;

/** Single-linkage connected components within `reachM` metres. */
function clusterPoints(items, reachM) {
  const n = items.length;
  const visited = new Uint8Array(n);
  const clusters = [];
  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    visited[i] = 1;
    const queue = [i];
    const group = [];
    while (queue.length) {
      const cur = queue.pop();
      const a = items[cur];
      group.push(a);
      for (let j = 0; j < n; j++) {
        if (visited[j]) continue;
        if (Math.hypot(a.x - items[j].x, a.z - items[j].z) <= reachM) {
          visited[j] = 1;
          queue.push(j);
        }
      }
    }
    clusters.push(group);
  }
  return clusters;
}

function makeEntry({ name, kind, x, z, lat, lon, half }) {
  const folded = foldPlace(name);
  const ascii = foldPlace(name, { asciiUmlaut: true });
  const distanceM = Math.hypot(x, z);
  const inside = Math.abs(x) <= half && Math.abs(z) <= half;
  return {
    name,
    kind,
    x,
    z,
    lat,
    lon,
    distanceM,
    inside,
    fromTower: fromTowerWords(x, z),
    folded,
    compact: folded.replace(/\s+/g, ''),
    ascii,
    asciiCompact: ascii.replace(/\s+/g, ''),
    tokens: folded.split(' ').filter(Boolean),
    asciiTokens: ascii.split(' ').filter(Boolean),
  };
}

/**
 * Build the searchable place list from map.json, places.json and surveyed vantages.
 * Same-named labels along one street or square merge into one row; same-named streets or parks
 * in different parts of Berlin stay separate rows so the visitor is always offered a choice.
 */
export function buildPlaceIndex({ map = null, placesDoc = null, half = MODEL_HALF_M } = {}) {
  const byFolded = new Map();
  const add = (item) => {
    const key = foldPlace(item.name).replace(/\s+/g, '');
    if (!key) return;
    if (!byFolded.has(key)) byFolded.set(key, []);
    byFolded.get(key).push(item);
  };

  // Surveyed standing point on the crest of the Lichtenberger Brücke's south deck (vantages.ts).
  const crest = LICHTENBERGER_BRUECKE.points.find((p) => !p.needsSiteCheck) ?? LICHTENBERGER_BRUECKE.points[0];
  if (crest) {
    const [vx, vz] = sceneFromLatLon(crest.lat, crest.lon, FERNSEHTURM.lat, FERNSEHTURM.lon);
    add({ name: LICHTENBERGER_BRUECKE.name, kind: 'bridge', rank: KIND_RANK.vantage, x: vx, z: vz, lat: crest.lat, lon: crest.lon });
  }

  if (placesDoc?.places) {
    const kinds = placesDoc.kinds ?? { b: 'bridge', q: 'square', p: 'park', l: 'landmark', s: 'station', d: 'quarter' };
    for (const [name, lat, lon, code] of placesDoc.places) {
      const kind = kinds[code] ?? 'square';
      const [x, z] = sceneFromLatLon(lat, lon, FERNSEHTURM.lat, FERNSEHTURM.lon);
      add({ name, kind, rank: KIND_RANK[kind] ?? 5, x, z, lat, lon });
    }
  }

  if (map?.names && map?.anchors) {
    for (const [nameIdx, x, z] of map.anchors) {
      const name = map.names[nameIdx];
      if (!name) continue;
      const [lat, lon] = latLonFromScene(x, z, FERNSEHTURM.lat, FERNSEHTURM.lon);
      add({ name, kind: 'street', rank: KIND_RANK.street, x, z, lat, lon });
    }
  }

  const entries = [];
  for (const items of byFolded.values()) {
    for (const group of clusterPoints(items, SAME_PLACE_M)) {
      group.sort((a, b) => a.rank - b.rank);
      const bestRank = group[0].rank;
      const topTier = group.filter((g) => g.rank === bestRank);
      // Among equal-tier points (such as a street's label anchors), pick the actual point nearest
      // the group's middle so curved streets still land on the street itself, never in a courtyard.
      const mx = topTier.reduce((s, p) => s + p.x, 0) / topTier.length;
      const mz = topTier.reduce((s, p) => s + p.z, 0) / topTier.length;
      let chosen = topTier[0];
      let bestDist = Infinity;
      for (const candidate of topTier) {
        const d = Math.hypot(candidate.x - mx, candidate.z - mz);
        if (d < bestDist) {
          bestDist = d;
          chosen = candidate;
        }
      }
      entries.push(makeEntry({ ...chosen, half }));
    }
  }

  entries.sort((a, b) => a.name.localeCompare(b.name, 'de') || a.distanceM - b.distanceM);
  return { entries, half };
}

/** Parse "52.5158, 13.4540" if the query is a pair of decimal coordinates near Berlin. */
export function parseCoordinates(query, half = MODEL_HALF_M) {
  const m = String(query ?? '')
    .trim()
    .match(/^(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const [x, z] = sceneFromLatLon(lat, lon, FERNSEHTURM.lat, FERNSEHTURM.lon);
  const name = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  return { ...makeEntry({ name, kind: 'landmark', x, z, lat, lon, half }), exact: true, score: 2000 };
}

/**
 * Search the place index for `query`. Same-named places are all returned and never collapsed into
 * a silent pick.
 */
export function searchPlaces(index, query, { limit = 8 } = {}) {
  const raw = String(query ?? '').trim();
  if (!raw) return [];
  const half = index?.half ?? MODEL_HALF_M;
  const coords = parseCoordinates(raw, half);
  if (coords) return [coords];

  // Strip a leading "Berlin " when someone types "Berlin Alexanderplatz" or "Berlin Hauptbahnhof",
  // but never "Berliner ...".
  const stripped = raw.replace(/^berlin[-\s]+(?!str|allee|tor\b|dom\b|mauer)/i, '').trim() || raw;
  const qFolded = foldPlace(stripped);
  const qAscii = foldPlace(stripped, { asciiUmlaut: true });
  if (!qFolded) return [];
  const qCompact = qFolded.replace(/\s+/g, '');
  const qAsciiCompact = qAscii.replace(/\s+/g, '');
  const qTokens = qFolded.split(' ').filter(Boolean);
  const qAsciiTokens = qAscii.split(' ').filter(Boolean);

  const hits = [];
  for (const entry of index?.entries ?? []) {
    const exact =
      entry.folded === qFolded ||
      entry.compact === qCompact ||
      entry.ascii === qAscii ||
      entry.asciiCompact === qAsciiCompact;
    let tier = 0;
    if (exact) {
      tier = 1000;
    } else if (
      entry.folded.startsWith(qFolded) ||
      entry.compact.startsWith(qCompact) ||
      entry.ascii.startsWith(qAscii) ||
      entry.asciiCompact.startsWith(qAsciiCompact)
    ) {
      const wordPrefix = entry.tokens[0]?.startsWith(qTokens[0]) || entry.asciiTokens[0]?.startsWith(qAsciiTokens[0]);
      tier = wordPrefix ? 740 : 700;
    } else if (
      (qTokens.length > 0 && qTokens.every((qt) => entry.tokens.some((et) => et.startsWith(qt)))) ||
      (qAsciiTokens.length > 0 && qAsciiTokens.every((qt) => entry.asciiTokens.some((et) => et.startsWith(qt))))
    ) {
      tier = 560;
    } else if (entry.compact.includes(qCompact) || entry.asciiCompact.includes(qAsciiCompact)) {
      tier = 340;
    }
    if (!tier) continue;
    const kindBonus = 16 - (KIND_RANK[entry.kind] ?? 6) * 2;
    const insideBonus = entry.inside ? 40 : 0;
    const brevityBonus = Math.max(0, 20 - entry.name.length * 0.35);
    hits.push({ ...entry, exact, score: tier + insideBonus + kindBonus + brevityBonus });
  }

  hits.sort((a, b) => b.score - a.score || a.distanceM - b.distanceM || a.name.localeCompare(b.name, 'de'));
  const exactCount = hits.filter((h) => h.exact).length;
  return hits.slice(0, Math.max(limit, exactCount));
}

/**
 * Decide what Enter / form submit should do with `results` for `query`:
 * - 'stand': one unambiguous place inside the model
 * - 'choose': several places match (never a silent choice)
 * - 'outside': the matched place lies outside the 9 km model
 * - 'not-found': nothing matched
 */
export function resolveSubmit(results, query, half = MODEL_HALF_M) {
  if (!results.length) {
    return { action: 'not-found', message: notFoundMessage(query) };
  }
  const exact = results.filter((r) => r.exact);
  if (exact.length === 1) {
    const place = exact[0];
    return place.inside
      ? { action: 'stand', place }
      : { action: 'outside', place, message: outsideMessage(place, half) };
  }
  if (exact.length > 1) {
    if (exact.every((p) => !p.inside)) {
      return { action: 'outside', place: exact[0], message: outsideMessage(exact[0], half) };
    }
    return {
      action: 'choose',
      choices: exact,
      message: `${exact.length} places named ${exact[0].name} \u2014 pick one below:`,
    };
  }
  if (results.length === 1) {
    const place = results[0];
    return place.inside
      ? { action: 'stand', place }
      : { action: 'outside', place, message: outsideMessage(place, half) };
  }
  return {
    action: 'choose',
    choices: results,
    message: 'Several places match \u2014 pick the one you mean:',
  };
}
