/**
 * Where a spot is, in words: "Mollstraße, near Prenzlauer Allee". From the names and street lines
 * the map already has (map.json, roads.bin), so nobody else learns where one stands.
 *
 * The street lines carry no names of their own. Each name label does carry its place, its angle
 * and how far the street runs straight there, so a line that lies along a label's stretch gets
 * that name (`nameStreets`), and so does a bend that carries on from it. A line that no label
 * reaches stays without a name, and the words then keep quiet or say "near".
 */

/** Label stretch and street line belong together within this distance and turn. */
const ALONG_M = 6;
const ALONG_COS = 0.94;
/** A line carries on from another when it turns less than about 25 degrees; so many lines on. */
const CARRY_ON_COS = 0.9;
const BEND_ROUNDS = 12;
/** On the street, close to it, and too far for its name to help. */
const ON_M = 25;
const NEAR_M = 150;
const CROSSING_M = 120;
const CORNER_M = 25;
const CELL_M = 200;
const PLACE_M = 30;

const cellKey = (x, z) => `${Math.floor(x / CELL_M)},${Math.floor(z / CELL_M)}`;

/** How far a point is from a stretch between two points. */
function toStretch(x, z, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

/**
 * Every street line's pieces with the line's name, or null where no label says it.
 * @param map map.json: `runs` [count, level], `names`, `anchors` [name, x, z, angle, run, level]
 * @param roadXZ the lines' points one after another, in half metres
 * @param around only the lines around this point: { x, z, reach } in metres. The whole city takes
 *   half a second on a laptop, a neighbourhood a few milliseconds.
 */
export function nameStreets({ runs, names, anchors }, roadXZ, around = null) {
  const lines = [];
  let at = 0;
  const outside = (x, z, reach) => around !== null && Math.max(Math.abs(x - around.x), Math.abs(z - around.z)) > reach;
  for (const [count] of runs) {
    const last = at + (count - 1) * 2;
    if (outside(roadXZ[at] / 2, roadXZ[at + 1] / 2, around?.reach) && outside(roadXZ[last] / 2, roadXZ[last + 1] / 2, around?.reach)) {
      at += count * 2;
      continue;
    }
    const points = [];
    for (let i = 0; i < count; i++) points.push([roadXZ[at + i * 2] / 2, roadXZ[at + i * 2 + 1] / 2]);
    at += count * 2;
    lines.push({ points, name: null, sure: true });
  }
  // The labels' stretches by cell, so that each line asks only the labels around it.
  const stretches = new Map();
  for (const [name, x, z, angle, run] of anchors) {
    if (outside(x, z, around?.reach + run)) continue;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const half = run / 2;
    const seen = new Set();
    for (let s = -half; s <= half + CELL_M / 2; s += CELL_M / 2) {
      const reach = Math.min(s, half);
      const key = cellKey(x + cos * reach, z + sin * reach);
      if (seen.has(key)) continue;
      seen.add(key);
      if (!stretches.has(key)) stretches.set(key, []);
      stretches.get(key).push({ name, x, z, cos, sin, half });
    }
  }
  for (const line of lines) {
    let best = ALONG_M;
    for (let i = 0; i + 1 < line.points.length; i++) {
      const [ax, az] = line.points[i];
      const [bx, bz] = line.points[i + 1];
      const length = Math.hypot(bx - ax, bz - az);
      if (length < 4) continue;
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      for (let cx = -1; cx <= 1; cx++) {
        for (let cz = -1; cz <= 1; cz++) {
          for (const s of stretches.get(cellKey(mx + cx * CELL_M, mz + cz * CELL_M)) ?? []) {
            if (Math.abs((bx - ax) * s.cos + (bz - az) * s.sin) / length < ALONG_COS) continue;
            const along = (mx - s.x) * s.cos + (mz - s.z) * s.sin;
            if (Math.abs(along) > s.half + 2) continue;
            const off = Math.abs((mz - s.z) * s.cos - (mx - s.x) * s.sin);
            if (off < best) {
              best = off;
              line.name = s.name;
            }
          }
        }
      }
    }
  }
  // A bend no label lies along takes the name of the line it carries on from, as the labels were
  // made (build_map.py `chains`). Two names at its two ends: it is not known which, so neither.
  const ends = new Map();
  const endKey = ([x, z]) => `${Math.round(x)},${Math.round(z)}`;
  /** A line's two ends: the point, and the direction from it into the line. */
  const endsOf = ({ points }) => [[points[0], points[1]], [points.at(-1), points.at(-2)]].map(([p, q]) => {
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return { key: endKey(p), dx: (q[0] - p[0]) / length, dz: (q[1] - p[1]) / length };
  });
  for (const line of lines) {
    if (line.points.length < 2) continue;
    line.ends = endsOf(line);
    for (const end of line.ends) {
      if (!ends.has(end.key)) ends.set(end.key, []);
      ends.get(end.key).push({ line, dx: end.dx, dz: end.dz });
    }
  }
  // Going straight on into a street of another name is common (Rosa-Luxemburg-Straße becomes
  // Schönhauser Allee), so a name from one end only is a guess: `sure` false, said as "near".
  for (let round = 0; round < BEND_ROUNDS; round++) {
    const found = [];
    for (const line of lines) {
      if (line.name !== null || !line.ends) continue;
      const said = new Set();
      let bothSure = true;
      for (const { key, dx, dz } of line.ends) {
        let sure = false;
        for (const other of ends.get(key)) {
          if (other.line !== line && other.line.name !== null && -(dx * other.dx + dz * other.dz) > CARRY_ON_COS) {
            said.add(other.line.name);
            sure ||= other.line.sure;
          }
        }
        bothSure &&= sure;
      }
      if (said.size === 1) found.push([line, [...said][0], bothSure]);
    }
    if (!found.length) break;
    for (const [line, name, sure] of found) Object.assign(line, { name, sure });
  }
  const cells = new Map();
  for (const { points, name, sure } of lines) {
    for (let i = 0; i + 1 < points.length; i++) {
      const piece = [...points[i], ...points[i + 1], name === null ? null : names[name], sure];
      const pieces = Math.max(1, Math.ceil(Math.hypot(piece[2] - piece[0], piece[3] - piece[1]) / (CELL_M / 2)));
      const seen = new Set();
      for (let k = 0; k <= pieces; k++) seen.add(cellKey(piece[0] + ((piece[2] - piece[0]) * k) / pieces, piece[1] + ((piece[3] - piece[1]) * k) / pieces));
      for (const key of seen) {
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(piece);
      }
    }
  }
  return cells;
}

/** The streets around a spot, nearest first: { name (null: not known), metres, sure }. */
export function streetsAround(cells, x, z) {
  const nearest = new Map();
  for (let cx = -1; cx <= 1; cx++) {
    for (let cz = -1; cz <= 1; cz++) {
      for (const [ax, az, bx, bz, name, sure] of cells.get(cellKey(x + cx * CELL_M, z + cz * CELL_M)) ?? []) {
        const metres = toStretch(x, z, ax, az, bx, bz);
        if (metres <= NEAR_M && metres < (nearest.get(name)?.metres ?? Infinity)) nearest.set(name, { name, metres, sure });
      }
    }
  }
  return [...nearest.values()].sort((a, b) => a.metres - b.metres);
}

/**
 * The spot as parts, or null when the map knows no name close by: `{ place }` for a place
 * photographers know by its own name, else `{ street, near, other }`. `near` says that one does
 * not stand on that street, or that the map is not sure; `other` is a crossing street,
 * `{ name, corner }`, or null. The words in each language are made from these.
 */
export function whereParts(cells, x, z, places = []) {
  // A place photographers know by its own name comes first: OpenStreetMap calls the street over
  // the Lichtenberger Brücke "Frankfurter Allee".
  const place = places.find((p) => Math.hypot(p.x - x, p.z - z) <= PLACE_M);
  if (place) return { place: place.name };
  const around = streetsAround(cells, x, z);
  const [street, second] = around.filter((s) => s.name !== null);
  if (!street) return null;
  // A line without a known name is closer: the spot is on that one, not on the named street.
  const other = around[0].name === null && around[0].metres < street.metres - 5;
  if (other || !street.sure || street.metres > ON_M) return { street: street.name, near: true, other: null };
  if (!second || second.metres > CROSSING_M) return { street: street.name, near: false, other: null };
  return { street: street.name, near: false, other: { name: second.name, corner: second.sure && second.metres <= CORNER_M } };
}

/**
 * The spot in words, or '' when the map knows no name close by. A name alone means one stands on
 * or beside that street; "near" says that one does not, or that the map is not sure. It says
 * nothing about whether one may stand there.
 */
export function whereWords(cells, x, z, places = []) {
  const parts = whereParts(cells, x, z, places);
  if (!parts) return '';
  if (parts.place) return parts.place;
  if (parts.near) return `near ${parts.street}`;
  if (!parts.other) return parts.street;
  return parts.other.corner ? `${parts.street}, corner of ${parts.other.name}` : `${parts.street}, near ${parts.other.name}`;
}
