/**
 * Everything that stays flat to the screen: street names, pills pointing to the sun and moon,
 * and where to stand on a lit-up street. A plain canvas redrawn when the view changes.
 */
import { formatClock, formatMinutes } from './time.js';
import { drawMoon, drawSun } from './bodies.js';
import { drawMark } from './marks.js';
import { frameRect } from './eye.js';

const canvas = document.getElementById('labels');
const ctx = canvas.getContext('2d');
const GRID = 14;
/** Above this many metres a pixel, a class of road is too small to name. */
const MAX_METRES_PER_PX = [11, 6, 3.2, 1.9];
const FONT = ['600 13px', '500 12.5px', '500 12px', '400 11.5px'];
const MAX_LABELS = 110;
const SAME_NAME_PX = 340;

let anchors = [];
let names = [];
const widths = new Map();
let dpr = 1;

export function resizeOverlay() {
  dpr = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
}

/**
 * Where the names went, kept while the view stands still: placing them means projecting some
 * nine thousand anchors, and during a drag of the time slider none of them moves.
 */
let labelsFor = '';
let labels = [];
/** The day's paths as screen points, kept per path for as long as the view stands still. */
const pathsOnScreen = new WeakMap();

export function setLabels(map, groundAt) {
  labelsFor = '';
  names = map.names;
  anchors = map.anchors
    .map(([name, x, z, angle, run, level]) => ({ name, x, y: groundAt(x, z) + 2, z, cos: Math.cos(angle), sin: Math.sin(angle), run, level }))
    .sort((a, b) => a.level - b.level || b.run - a.run);
}

function textWidth(name, level) {
  const key = `${level}:${name}`;
  let width = widths.get(key);
  if (width === undefined) {
    ctx.font = `${FONT[level]} ui-sans-serif, system-ui, sans-serif`;
    width = ctx.measureText(names[name] ?? name).width;
    widths.set(key, width);
  }
  return width;
}

function drawName(text, x, y, angle, font, fill, halo) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.font = `${font} ui-sans-serif, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = halo;
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** The canonical sun or moon (bodies.js) for a body of the scene: `{ alt, sunAlt, moon? }`. */
function drawBody(body, x, y, radius) {
  if (body.moon) drawMoon(ctx, x, y, radius, { fraction: body.moon.fraction, waxing: body.moon.waxing ?? body.moon.phase < 0.5, altitudeDeg: body.alt, sunAltitudeDeg: body.sunAlt, glow: false });
  else drawSun(ctx, x, y, radius, body.alt, { glow: false });
}

/**
 * How high a body stands, in words: "9\u00b0 up", "on the horizon", "1\u00b0 below the horizon".
 * A pill showed "Moon -1\u00b0 up" for a moon just set (pills show it down to 1\u00b0 under).
 */
export function altitudeWords(alt) {
  const deg = Math.round(alt);
  if (deg > 0) return `${deg}\u00b0 up`;
  if (deg === 0) return 'on the horizon';
  return `${-deg}\u00b0 below the horizon`;
}

const PILL_H = 30;
/** The direction needle beside a pill: its length, and the gap between it and the pill's rim. */
/** The beak on a pill's rim that points to its body: how far it stands out, and half its root. */
const BEAK = 15;
const BEAK_HALF = 9;

/**
 * A compass pill, not a sun in the scene: the arrow says which way the body lies, whereas a
 * disc on the map would be read as a position that the shadows then seem to contradict.
 */
function drawPill({ text, moon, x, y, ux, uy, night, body }) {
  ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
  const width = 40 + ctx.measureText(text).width + 12;
  const left = x - width / 2;
  const top = y - PILL_H / 2;
  // Which way the body lies: a beak on the pill's own rim, in the body's colour, the pill
  // drawn over its root so the two are one shape. It was a separate needle, a kite with a
  // notched tail, which read as a mouse cursor and lay on other pills and on the buttons
  // (release tests, 2026-11-24). A beak belongs to its pill and needs 11 px, not 36.
  {
    const reach = Math.min(Math.abs(ux) > 1e-3 ? width / 2 / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-3 ? PILL_H / 2 / Math.abs(uy) : Infinity);
    // On the round ends the rim lies inside the box: come in to it.
    const ex = Math.max(-(width / 2 - PILL_H / 2), Math.min(width / 2 - PILL_H / 2, ux * reach));
    const rim = Math.abs(ux * reach) > width / 2 - PILL_H / 2 ? { x: ex + Math.sign(ux) * Math.sqrt(Math.max(0, (PILL_H / 2) ** 2 - (uy * reach) ** 2)), y: uy * reach } : { x: ux * reach, y: uy * reach };
    const rx = x + rim.x;
    const ry = y + rim.y;
    const px = -uy;
    const py = ux;
    ctx.beginPath();
    ctx.moveTo(rx + ux * BEAK, ry + uy * BEAK);
    ctx.lineTo(rx - ux * 4 + px * BEAK_HALF, ry - uy * 4 + py * BEAK_HALF);
    ctx.lineTo(rx - ux * 4 - px * BEAK_HALF, ry - uy * 4 - py * BEAK_HALF);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = night ? 'rgba(20, 23, 38, 0.92)' : 'rgba(255, 253, 249, 0.96)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // In the pill's ink, dark on the day pill and light on the night pill: the body's own
    // colour (blue on the night pill) was legible but faint. The disc in the pill says which body.
    ctx.fillStyle = night ? '#ece8df' : '#24221f';
    ctx.fill();
  }
  ctx.fillStyle = night ? 'rgb(20, 23, 38)' : 'rgb(255, 253, 249)';
  ctx.beginPath();
  ctx.roundRect(left, top, width, PILL_H, PILL_H / 2);
  ctx.fill();
  drawBody(body, left + 16, y, 7.5);
  ctx.fillStyle = night ? '#ece8df' : '#24221f';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + 29, y + 0.5);
  return { kind: 'pill', x: left, y: top, w: width, h: PILL_H, body };
}

/**
 * The part of the screen a pill may use: clear of the tool buttons on the right, the buttons
 * top left, and the panel below. Read from the page, so it follows the layout on any screen.
 */
function safeArea(bottomInset) {
  const area = { left: 12, top: 12, right: innerWidth - 12, bottom: innerHeight - bottomInset };
  const tools = document.querySelector('.tools')?.getBoundingClientRect();
  if (tools?.width) area.right = Math.min(area.right, tools.left - 8);
  const topLeft = document.querySelector('.topleft');
  const box = topLeft && getComputedStyle(topLeft).display !== 'none' ? topLeft.getBoundingClientRect() : null;
  if (box?.height) area.top = Math.max(area.top, box.bottom + 8);
  const placeSearch = document.getElementById('place-search');
  const searchBox = placeSearch && getComputedStyle(placeSearch).display !== 'none' ? placeSearch.getBoundingClientRect() : null;
  if (searchBox?.height && searchBox.left < 40) area.top = Math.max(area.top, searchBox.bottom + 8);
  // On a wide screen the panel stands at the left edge, not along the bottom.
  const side = document.getElementById('panel')?.getBoundingClientRect();
  if (side?.width && side.left < 40 && side.width < innerWidth / 2) area.left = Math.max(area.left, side.right + 8);
  return area;
}

/** Where a pill goes: on the safe area's rim, along a direction from its centre. */
function pillAt(text, ux, uy, area) {
  ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
  // Half the pill, plus room for its needle.
  const halfW = (40 + ctx.measureText(text).width + 12) / 2 + BEAK + 5;
  const halfH = PILL_H / 2 + BEAK + 5;
  const cx = (area.left + area.right) / 2;
  const cy = (area.top + area.bottom) / 2;
  const reach = Math.max(0, Math.min(Math.abs(ux) > 1e-3 ? ((area.right - area.left) / 2 - halfW) / Math.abs(ux) : Infinity, Math.abs(uy) > 1e-3 ? ((area.bottom - area.top) / 2 - halfH) / Math.abs(uy) : Infinity));
  return { x: cx + ux * reach, y: cy + uy * reach };
}

/**
 * @param scene.bodies [{ az, alt, sunAlt, moon? }] above the horizon
 * @param scene.stands [{ x, y, z, name, colour }] lit-up streets
 * @param scene.eye { heading, pitch } when standing in the street, else null
 * @param scene.photographer { x, y, z, heading } where the photographer was put down, or null
 * @param scene.paths [{ body, faint, segments: [[{ x, y, z, t, clear, hour? }]] }] where the tower covers each body
 * @param scene.spots [{ body, x, y, z, t }] where to stand on each path at the chosen time
 * @param scene.rays [{ body, base, far, near }] the line through the tower toward each body now
 * @param scene.hourRays [{ body, hour, t, base, far }] the line through the tower at each whole hour
 * @param scene.shotSpots [{ body, x, y, z, t, row, street? }] the day's sun and moon tower shots, where to stand
 * @param scene.drop { x, y, z } where a dragged photographer would land, or null
 * @returns what can be tapped: [{ kind, x, y, w, h, body?, t? }]
 */
export function drawOverlay({ camera, target, night, bodies, stands, bottomInset, eye, photographer, paths = [], spots = [], rays = [], hourRays = [], towerStreets = [], shotSpots = [], drop = null, eclipse = null, names: showNames = true, frame = null, thirds = false, caption = '' }) {
  const taps = [];
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  const m = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements;
  const w2 = innerWidth / 2;
  const h2 = innerHeight / 2;
  // Everything a projected point depends on: the same key, the same pixels.
  const viewKey = `${m.join()}|${innerWidth}|${innerHeight}`;
  const ortho = camera.isOrthographicCamera;
  const p11 = camera.projectionMatrix.elements[5];
  const project = (x, y, z, out) => {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    out.w = w;
    if (w <= 0) return false;
    out.x = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) * w2;
    out.y = (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * h2;
    return true;
  };
  const fill = night ? 'rgba(255, 240, 222, 0.92)' : 'rgba(46, 42, 36, 0.92)';
  const halo = night ? 'rgba(10, 12, 24, 0.8)' : 'rgba(255, 253, 248, 0.86)';
  const taken = new Set();
  const placed = [];
  const here = {};
  const a = {};
  const b = {};

  const reserve = (x, y, cos, sin, half) => {
    const cells = [];
    for (let s = -half; s <= half; s += GRID * 0.7) {
      for (const n of [-7, 7]) {
        const key = (Math.floor((x + cos * s - sin * n) / GRID) * 8192) + Math.floor((y + sin * s + cos * n) / GRID);
        if (taken.has(key)) return false;
        cells.push(key);
      }
    }
    for (const key of cells) taken.add(key);
    return true;
  };

  if (eye) {
    if (eclipse) drawEclipse(eclipse, camera, project);
    if (frame) drawViewfinder(frame, thirds, caption);
    return drawEyePills({ camera, night, bodies, bottomInset, eye, taps });
  }

  const metresPerPx = (w) => (ortho ? 2 / (p11 * innerHeight) : (2 * w) / (p11 * innerHeight));
  // The hour lines lie under everything; their labels are placed further down, once it is
  // known where the sun's and the moon's pills go, and keep clear of them.
  const hourLabels = drawHourRays(hourRays, project, night, bottomInset);
  drawPaths(paths, project, night, taps, viewKey);
  drawTowerStreets(towerStreets, project, night, taps, halo);
  const spotBoxes = drawShotSpots(shotSpots, project, fill, halo, taps);
  for (const ray of rays) drawRay(ray, project, night);
  for (const spot of spots) {
    if (!project(spot.x, spot.y, spot.z, here)) continue;
    drawGroundDisc(spot.x, spot.y, spot.z, 11 * metresPerPx(here.w), project, PATH_CSS[spot.body], 0.28);
    // Where to stand for the sphere: the tower mark of marks.js, as on the timeline.
    drawMark(ctx, `tower-${spot.body}`, here.x, here.y, 24);
    // A landmark's stand point (plan.js) opens its own shot; the tower's goes to its line.
    taps.push({ kind: spot.kind ?? 'spot', x: here.x - 16, y: here.y - 16, w: 32, h: 32, body: spot.body, t: spot.t, target: spot.target });
  }
  if (drop && project(drop.x, drop.y, drop.z, here)) drawStandDot(drop.x, drop.y, drop.z, metresPerPx(here.w), project, night, here);

  for (const s of stands) {
    if (!project(s.x, s.y, s.z, here)) continue;
    // The near end of a street that is lined up now: the street mark, a bar.
    drawMark(ctx, `henge-${s.body}`, here.x, here.y, 18, halo);
    reserve(here.x, here.y - 18, 1, 0, 60);
    drawName(s.name, here.x, here.y - 18, 0, '700 13px', fill, halo);
  }

  // The stands reserve room first, so they are part of what a placement depends on.
  const labelKey = `${viewKey}|${bottomInset}|${showNames}|${stands.map((st) => `${st.x},${st.z}`).join(';')}`;
  if (labelKey === labelsFor) {
    for (const label of labels) placed.push(label);
  } else {
    for (const anchor of showNames ? anchors : []) {
      if (placed.length >= MAX_LABELS) break;
      if (!project(anchor.x, anchor.y, anchor.z, here)) continue;
      if (here.x < -40 || here.x > innerWidth + 40 || here.y < 0 || here.y > innerHeight - bottomInset) continue;
      const metres = ortho ? 2 / (p11 * innerHeight) : (2 * here.w) / (p11 * innerHeight);
      if (metres > MAX_METRES_PER_PX[anchor.level]) continue;
      const half = anchor.run / 2;
      if (!project(anchor.x - anchor.cos * half, anchor.y, anchor.z - anchor.sin * half, a)) continue;
      if (!project(anchor.x + anchor.cos * half, anchor.y, anchor.z + anchor.sin * half, b)) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      const width = textWidth(anchor.name, anchor.level);
      if (length < width * 1.05) continue;
      const cos = dx / length;
      const sin = dy / length;
      if (placed.some((p) => p.name === anchor.name && Math.hypot(p.x - here.x, p.y - here.y) < SAME_NAME_PX)) continue;
      if (!reserve(here.x, here.y, cos, sin, width / 2 + 4)) continue;
      const angle = Math.atan2(sin, cos);
      const upright = angle > Math.PI / 2 ? angle - Math.PI : angle < -Math.PI / 2 ? angle + Math.PI : angle;
      placed.push({ name: anchor.name, x: here.x, y: here.y, angle: upright, level: anchor.level });
    }
    labelsFor = labelKey;
    labels = placed.slice();
  }
  for (const label of placed) drawName(names[label.name], label.x, label.y, label.angle, FONT[label.level], fill, halo);

  if (project(0, 395, 0, here)) drawName('Fernsehturm', here.x, here.y - 14, 0, '700 13px', fill, halo);

  if (photographer && project(photographer.x, photographer.y, photographer.z, here)) {
    // A cone along the way the photographer faces, then the marker itself.
    const reach = 2 / (p11 * innerHeight) * (ortho ? 1 : here.w) * 70;
    const cone = [-18, 18].map((spread) => {
      const angle = ((photographer.heading + spread) * Math.PI) / 180;
      const end = {};
      project(photographer.x + Math.sin(angle) * reach, photographer.y, photographer.z - Math.cos(angle) * reach, end);
      return end;
    });
    ctx.fillStyle = night ? 'rgba(255, 230, 190, 0.22)' : 'rgba(40, 36, 30, 0.16)';
    ctx.beginPath();
    ctx.moveTo(here.x, here.y);
    ctx.lineTo(cone[0].x, cone[0].y);
    ctx.lineTo(cone[1].x, cone[1].y);
    ctx.closePath();
    ctx.fill();
    drawStandDot(photographer.x, photographer.y, photographer.z, 2 / (p11 * innerHeight) * (ortho ? 1 : here.w), project, night, here);
    drawPhotographer(here.x, here.y);
    taps.push({ kind: 'photographer', x: here.x - 18, y: here.y - 36, w: 36, h: 40 });
  }

  // Each pill sits on the view's edge, on the line from its centre toward the body.
  const pills = [];
  const area = safeArea(bottomInset);
  for (const body of bodies) {
    const az = (body.az * Math.PI) / 180;
    if (!project(target.x, target.y, target.z, a)) continue;
    if (!project(target.x + Math.sin(az) * 50, target.y, target.z - Math.cos(az) * 50, b)) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    // The first pill says what time the map shows: on a phone the clock may be out of sight.
    const text = `${body.moon ? 'Moon' : 'Sun'} ${altitudeWords(body.alt)}${pills.length ? '' : ` \u00b7 ${formatMinutes(Number(document.getElementById('time').value))}`}`;
    pills.push({ text, moon: body.moon, ...pillAt(text, ux, uy, area), ux, uy, night, body });
  }
  // Two bodies in nearly the same direction would otherwise stack.
  // Two bodies in nearly the same direction: the second moves clear of the first, by their real
  // widths and with room for a beak between them (one pill's pointer lay on the other's words).
  if (pills.length === 2) {
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    const half = (pill) => (40 + ctx.measureText(pill.text).width + 12) / 2;
    const clear = PILL_H + BEAK + 8;
    if (Math.abs(pills[0].x - pills[1].x) < half(pills[0]) + half(pills[1]) + BEAK + 6 && Math.abs(pills[0].y - pills[1].y) < clear) {
      const down = pills[1].y >= pills[0].y ? 1 : -1;
      const y = pills[0].y + down * clear;
      // Not off the area either: then to the other side of the first.
      pills[1].y = y - PILL_H / 2 - BEAK < area.top || y + PILL_H / 2 + BEAK > area.bottom ? pills[0].y - down * clear : y;
    }
  }
  // The day's photo spots and their minutes keep their room too: an hour is on its line anyway.
  hourLabels([...spotBoxes, ...pills.map((pill) => {
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    const half = (40 + ctx.measureText(pill.text).width + 12) / 2;
    return { x0: pill.x - half - 4, x1: pill.x + half + 4, y0: pill.y - PILL_H / 2 - 4, y1: pill.y + PILL_H / 2 + 4 };
  })], taps);
  for (const pill of pills) taps.push(drawPill(pill));
  return taps;
}

const PATH_CSS = { sun: '#f26a12', moon: '#5b82ff' };

/** A circle lying on the ground, so it foreshortens with the view like the map under it. */
function drawGroundDisc(x, y, z, radius, project, fill, alpha) {
  const p = {};
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    if (!project(x + Math.cos(a) * radius, y, z + Math.sin(a) * radius, p)) return;
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Where the photographer stands, as on a phone map: a soft halo and a ringed dot on the ground. */
function drawStandDot(x, y, z, metresPerPx, project, night, centre) {
  const ink = night ? '#ffe9c8' : '#24221f';
  drawGroundDisc(x, y, z, 28 * metresPerPx, project, ink, 0.2);
  drawGroundDisc(x, y, z, 12 * metresPerPx, project, '#fff', 1);
  drawGroundDisc(x, y, z, 8.5 * metresPerPx, project, ink, 1);
  // A dot too flat to see in a steep view still needs a centre.
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, 2, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The day's eclipse paths: solid where no building hides the tower, dashed where one does.
 * The hours are on the hour lines; each point here can still be tapped to go to its time.
 */
function drawPaths(paths, project, night, taps, viewKey) {
  const p = {};
  for (const path of paths) {
    let kept = pathsOnScreen.get(path);
    if (!kept || kept.key !== viewKey || kept.segments !== path.segments) {
      kept = { key: viewKey, segments: path.segments, runs: [], taps: [] };
      for (const segment of path.segments) {
        // Runs of one state, each drawn as its own line.
        let run = [];
        let clear = null;
        const flush = () => {
          if (run.length > 1) kept.runs.push({ points: run, clear });
          run = [];
        };
        for (const point of segment) {
          if (!project(point.x, point.y, point.z, p) || p.x < -200 || p.x > innerWidth + 200 || p.y < -200 || p.y > innerHeight + 200) {
            flush();
            continue;
          }
          const state = point.clear !== false;
          if (state !== clear && run.length) {
            run.push({ x: p.x, y: p.y });
            flush();
          }
          clear = state;
          run.push({ x: p.x, y: p.y });
          kept.taps.push({ kind: 'path', x: p.x - 9, y: p.y - 9, w: 18, h: 18, body: path.body, t: point.t });
        }
        flush();
      }
      pathsOnScreen.set(path, kept);
    }
    const colour = PATH_CSS[path.body];
    for (const run of kept.runs) strokeRun(run.points, colour, run.clear, path.faint, night);
    for (const tap of kept.taps) taps.push(tap);
  }
}

/**
 * Tower streets (towerStreetsLayer.js): the stretch to stand on as a dashed line in ink, so it
 * reads apart from the sun's orange and the moon's blue, and a ring with the tower's dot at the
 * far end, where a tap stands you looking down the street at the tower.
 */
function drawTowerStreets(streets, project, night, taps, halo) {
  if (!streets.length) return;
  const ink = night ? '#f4ede2' : '#2e2a24';
  const p = {};
  ctx.save();
  ctx.lineCap = 'round';
  // No sight line to the tower: 75 of them made a starburst over the sun's and moon's lines.
  // A street whose trees hide the sphere in this season (towerStreetsLayer.js `treeStatus`) is
  // drawn faded; the list comes with those first, so the clear ones lie on top.
  for (const s of streets) {
    ctx.globalAlpha = s.status === 'clear' || s.status === 'unchecked' ? 1 : 0.4;
    groundLine(s.a, s.b, project);
    ctx.setLineDash([]);
    ctx.strokeStyle = halo;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const s of streets) {
    const ring = s.ring ?? s.stand;
    if (!project(ring.x, ring.y, ring.z, p)) continue;
    if (p.x < -20 || p.y < -20 || p.x > innerWidth + 20 || p.y > innerHeight + 20) continue;
    const faded = s.status !== 'clear' && s.status !== 'unchecked';
    ctx.globalAlpha = faded ? 0.55 : 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = ink;
    ctx.stroke();
    // The dot: where the tower is clear of trees. A faded ring has none.
    if (!faded) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = ink;
      ctx.fill();
    }
    taps.push({ kind: 'towerStreet', x: p.x - 18, y: p.y - 18, w: 36, h: 36, street: s });
  }
  ctx.restore();
}

/**
 * The day's sun and moon shots behind the tower (daylist.js `shotSpots`): each where to stand,
 * as the tower mark of marks.js, with its minute beside it, and a tap opens the shot. They are
 * the map's own photo spots for the sphere, as the tower streets' rings are for the tower; with
 * days of cloud ahead the map still shows where each one is (Tobias, 3 December 2026). A
 * minute that would sit on another's is left out; the mark stays. Returns the boxes they take,
 * which the hour labels keep clear of.
 */
function drawShotSpots(spots, project, fill, halo, taps) {
  const p = {};
  const shown = [];
  for (const s of spots) {
    if (!project(s.x, s.y, s.z, p)) continue;
    if (p.x < -20 || p.y < -20 || p.x > innerWidth + 20 || p.y > innerHeight + 20) continue;
    drawMark(ctx, `tower-${s.body}`, p.x, p.y, 22, halo);
    taps.push({ kind: 'shotSpot', x: p.x - 18, y: p.y - 18, w: 36, h: 36, body: s.body, t: s.t, row: s.row });
    shown.push({ s, x: p.x, y: p.y });
  }
  // The minutes once every mark is down, beside their mark on the right, else on the left,
  // clear of the other marks and minutes.
  const kept = shown.map(({ x, y }) => ({ x0: x - 12, x1: x + 12, y0: y - 12, y1: y + 12 }));
  const hits = (box) => kept.some((q) => box.x0 < q.x1 && box.x1 > q.x0 && box.y0 < q.y1 && box.y1 > q.y0);
  ctx.save();
  ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.5;
  for (const { s, x, y } of shown) {
    const text = s.street ? `${formatClock(s.t)} \u00b7 ${s.street}` : formatClock(s.t);
    const width = ctx.measureText(text).width;
    const box = [x + 14, x - 14 - width].map((x0) => ({ x0, x1: x0 + width, y0: y - 8, y1: y + 8 })).find((b) => !hits(b));
    if (!box) continue;
    kept.push(box);
    ctx.strokeStyle = halo;
    ctx.strokeText(text, box.x0, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, box.x0, y);
  }
  ctx.restore();
  return kept;
}

/** A straight line on the ground, cut where it passes behind the camera. */
function groundLine(a, b, project) {
  const p = {};
  let open = false;
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    if (!project(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, p)) {
      open = false;
      continue;
    }
    if (open) ctx.lineTo(p.x, p.y);
    else ctx.moveTo(p.x, p.y);
    open = true;
  }
}

/**
 * The hour lines: faint, each labelled where it leaves the view, so the hours sit around the
 * edge like a clock face, with the sun and moon pills, rather than on the map like names.
 */
function drawHourRays(hourRays, project, night, bottomInset) {
  const top = 64;
  const bottom = innerHeight - bottomInset - 8;
  const left = 10;
  const right = innerWidth - 60;
  const placed = [];
  const wanted = [];
  const p = {};
  for (const ray of hourRays) {
    groundLine(ray.base, ray.far, project);
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = PATH_CSS[ray.body];
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (ray.antenna) drawAntenna(ray.antenna, project, night, 0.45);
    // The label sits on the edge of the view in the line's direction from the tower when the
    // line runs out of view, like a clock face; otherwise on the line's end.
    if (!project(ray.base.x, ray.base.y, ray.base.z, p)) continue;
    const ox = Math.min(right - 30, Math.max(left + 30, p.x));
    const oy = Math.min(bottom - 30, Math.max(top + 30, p.y));
    const dx = ray.far.x - ray.base.x;
    const dz = ray.far.z - ray.base.z;
    const length = Math.hypot(dx, dz) || 1;
    const q = {};
    if (!project(ray.base.x + (dx / length) * 60, ray.base.y, ray.base.z + (dz / length) * 60, q)) continue;
    const sx = q.x - p.x;
    const sy = q.y - p.y;
    const s = Math.hypot(sx, sy) || 1;
    const ux = sx / s;
    const uy = sy / s;
    const reach = Math.min(ux > 0 ? (right - 16 - ox) / ux : ux < 0 ? (left + 16 - ox) / ux : Infinity, uy > 0 ? (bottom - 12 - oy) / uy : uy < 0 ? (top + 12 - oy) / uy : Infinity);
    let label = { x: ox + ux * reach, y: oy + uy * reach };
    // Where the line ends in view, the hour sits on its end: that is a real place to stand.
    const end = {};
    if (project(ray.far.x, ray.far.y, ray.far.z, end) && end.x > left + 16 && end.x < right - 16 && end.y > top + 12 && end.y < bottom - 12) {
      label = { x: end.x + ux * 14, y: end.y + uy * 14 };
    }
    const text = ray.label ?? String(ray.hour).padStart(2, '0');
    ctx.font = '700 10.5px ui-sans-serif, system-ui, sans-serif';
    const width = ctx.measureText(text).width + 10;
    wanted.push({ ray, label, text, width });
  }
  // Where two would lie on each other only one is shown: the hour nearest the clock's first,
  // then outward from it, so the one being looked at always stays. "10 AM" is twice as wide as
  // "10", and on a phone a ring of them was a heap; they are told apart by their boxes now.
  // Returned, not drawn yet: `taken` are the boxes of the body pills, which come first.
  return (taken, taps) => {
  placed.push(...taken);
  const nowHour = Number(document.getElementById('time')?.value ?? 720) / 60;
  const apart = (hour) => Math.min(Math.abs(hour - nowHour), 24 - Math.abs(hour - nowHour));
  wanted.sort((a, b) => apart(a.ray.hour) - apart(b.ray.hour));
  for (const { ray, label, text, width } of wanted) {
    const box = { x0: label.x - width / 2 - 3, x1: label.x + width / 2 + 3, y0: label.y - 12, y1: label.y + 12 };
    if (placed.some((q) => box.x0 < q.x1 && box.x1 > q.x0 && box.y0 < q.y1 && box.y1 > q.y0)) continue;
    placed.push(box);
    ctx.font = '700 10.5px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = night ? 'rgba(20, 23, 38, 0.86)' : 'rgba(255, 253, 249, 0.94)';
    ctx.beginPath();
    ctx.roundRect(label.x - width / 2, label.y - 9, width, 18, 9);
    ctx.fill();
    ctx.strokeStyle = PATH_CSS[ray.body];
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PATH_CSS[ray.body];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, label.x, label.y + 0.5);
    // A finger's worth of height (36 px) around the 18 px label: neighbours' boxes may
    // overlap, and the tap goes to the nearest middle (pointer.js `tapAt`).
    taps.push({ kind: 'path', label: text, x: label.x - width / 2 - 6, y: label.y - 18, w: width + 12, h: 36, body: ray.body, t: ray.t });
  }
  };
}

/** Away from the body: bright to where the disc reaches the tower's tip. Toward it: faint. */
function drawRay(ray, project, night) {
  ctx.lineCap = 'round';
  groundLine(ray.near, ray.base, project);
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = PATH_CSS[ray.body];
  ctx.lineWidth = 1.5;
  ctx.setLineDash([2, 6]);
  ctx.stroke();
  ctx.setLineDash([]);
  groundLine(ray.base, ray.far, project);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = night ? 'rgba(10, 12, 24, 0.6)' : 'rgba(255, 253, 248, 0.75)';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = PATH_CSS[ray.body];
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (ray.antenna) drawAntenna(ray.antenna, project, night, 1);
}

/** Where the moon sits behind the antenna and still shows: a bolder stretch with a name. */
function drawAntenna(stretch, project, night, strength) {
  groundLine(stretch.from, stretch.to, project);
  ctx.lineCap = 'round';
  ctx.strokeStyle = night ? 'rgba(10, 12, 24, 0.7)' : 'rgba(255, 253, 248, 0.85)';
  ctx.globalAlpha = strength;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = PATH_CSS.moon;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** The day's path: a fine line joining where the sphere covers the body, hour by hour. */
function strokeRun(run, colour, clear, faint, night) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(run[0].x, run[0].y);
  for (let i = 1; i < run.length; i++) ctx.lineTo(run[i].x, run[i].y);
  if (clear) {
    ctx.strokeStyle = night ? 'rgba(10, 12, 24, 0.5)' : 'rgba(255, 253, 248, 0.6)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.globalAlpha = (clear ? 0.85 : 0.35) * (faint ? 0.55 : 1);
  ctx.strokeStyle = colour;
  ctx.lineWidth = clear ? 2 : 1.25;
  ctx.setLineDash(clear ? [] : [5, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

/** The marker: a round badge with a camera, on a short stem down to the spot. */
export function drawPhotographer(x, y, context = ctx) {
  context.save();
  context.fillStyle = '#24221f';
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x - 6, y - 14);
  context.lineTo(x + 6, y - 14);
  context.closePath();
  context.fill();
  context.beginPath();
  context.arc(x, y - 22, 13, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#fff';
  context.lineWidth = 2;
  context.stroke();
  context.fillStyle = '#fff';
  context.beginPath();
  context.roundRect(x - 7, y - 26, 14, 9, 2);
  context.fill();
  context.fillRect(x - 3, y - 28, 6, 3);
  context.fillStyle = '#24221f';
  context.beginPath();
  context.arc(x, y - 21.5, 2.6, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

/**
 * Around the sphere at eye level: a ring that tightens and brightens as the sun or moon comes
 * near, the gap in degrees beside it, and a glow once the disc is behind the sphere.
 */
function drawEclipse({ centre, radiusDeg, items }, camera, project) {
  const near = items.filter((item) => item.sepDeg < radiusDeg + 6).sort((a, b) => a.sepDeg - b.sepDeg)[0];
  const c = {};
  // Behind the antenna the sphere is beside the point; the status line says it, a ring would mislead.
  if (!near || near.state === 'antenna' || near.state === 'shaft' || !project(centre.x, centre.y, centre.z, c)) return;
  const pxPerDeg = innerHeight / camera.fov;
  const radius = (radiusDeg + 0.12) * pxPerDeg + 8;
  const colour = PATH_CSS[near.body];
  const closeness = 1 - Math.min(1, Math.max(0, (near.sepDeg - radiusDeg) / 6));
  ctx.save();
  if (near.covered) {
    ctx.shadowColor = colour;
    ctx.shadowBlur = 22;
  }
  ctx.strokeStyle = colour;
  ctx.globalAlpha = near.covered ? 1 : 0.35 + 0.55 * closeness;
  ctx.lineWidth = near.covered ? 3.5 : 2;
  ctx.setLineDash(near.covered ? [] : [6, 6]);
  ctx.beginPath();
  ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // The gap, written on the side the disc is on.
  const a = (near.az * Math.PI) / 180;
  const h = (near.alt * Math.PI) / 180;
  const far = {};
  if (!project(camera.position.x + Math.sin(a) * Math.cos(h) * 5000, camera.position.y + Math.sin(h) * 5000, camera.position.z - Math.cos(a) * Math.cos(h) * 5000, far)) return;
  const dx = far.x - c.x;
  const dy = far.y - c.y;
  const d = Math.hypot(dx, dy) || 1;
  const text = near.state === 'hidden' ? (near.body === 'moon' ? 'Hidden' : 'Behind the sphere') : near.state === 'ring' ? (near.body === 'moon' ? 'Sphere in front' : 'Ring of sun') : near.state === 'antenna' ? 'Behind the antenna' : near.covered ? 'At the edge' : `${(near.sepDeg - radiusDeg).toFixed(1)}\u00b0`;
  const lx = c.x + (dx / d) * (radius + 26);
  const ly = c.y + (dy / d) * (radius + 14);
  ctx.font = '700 11.5px ui-sans-serif, system-ui, sans-serif';
  const width = ctx.measureText(text).width + 14;
  ctx.fillStyle = near.covered ? colour : 'rgba(255, 253, 249, 0.92)';
  ctx.beginPath();
  ctx.roundRect(lx - width / 2, ly - 11, width, 22, 11);
  ctx.fill();
  ctx.fillStyle = near.covered ? '#fff' : colour;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, lx, ly + 0.5);
}

/**
 * The viewfinder: what lies outside the photo is dimmed, the frame has a fine line and corner
 * marks, and on request lines at thirds.
 */
function drawViewfinder(frame, thirds, caption) {
  const { x, y, w, h } = frame;
  ctx.fillStyle = 'rgba(8, 9, 14, 0.42)';
  ctx.beginPath();
  ctx.rect(0, 0, innerWidth, innerHeight);
  ctx.rect(x, y, w, h);
  ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 2;
  const c = Math.min(18, w / 8, h / 8);
  ctx.beginPath();
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.moveTo(cx + sx * c, cy + sy * 1);
    ctx.lineTo(cx + sx * 1, cy + sy * 1);
    ctx.lineTo(cx + sx * 1, cy + sy * c);
  }
  ctx.stroke();
  if (caption) {
    // Like the data line in a camera's viewfinder, inside the frame's lower left corner.
    ctx.font = '600 11.5px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    // Narrow frames drop the words first, then the last figures.
    let text = caption;
    if (ctx.measureText(text).width > w - 24) text = text.replace(' height in frame:', '');
    if (ctx.measureText(text).width > w - 24) text = text.replace('Brandenburger Tor', 'Brandenb. Tor');
    // Whole parts go, at the commas and then at the dots between: never half a word.
    while (text.length > 12 && ctx.measureText(text).width > w - 24) {
      const comma = text.lastIndexOf(',');
      const dot = text.lastIndexOf(' · ');
      text = text.slice(0, comma > 0 ? comma : dot > 0 ? dot : -2);
    }
    ctx.fillText(text, x + 12, y + h - 10);
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
  }
  if (thirds) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const f of [1 / 3, 2 / 3]) {
      ctx.moveTo(Math.round(x + w * f) + 0.5, y);
      ctx.lineTo(Math.round(x + w * f) + 0.5, y + h);
      ctx.moveTo(x, Math.round(y + h * f) + 0.5);
      ctx.lineTo(x + w, Math.round(y + h * f) + 0.5);
    }
    ctx.stroke();
  }
}

/** At eye level the real discs are in the sky; a pill only points to one that is out of frame. */
function drawEyePills({ camera, night, bodies, bottomInset, eye, taps }) {
  const area = safeArea(bottomInset);
  // Above the line of shot data in the viewfinder's lower edge.
  area.bottom -= 30;
  const fov = camera.fov;
  const aspect = innerWidth / innerHeight;
  for (const body of bodies) {
    let yaw = (((body.az - eye.heading) % 360) + 540) % 360 - 180;
    const rise = body.alt - eye.pitch;
    const inFrame = Math.abs(yaw) < (fov * aspect) / 2 - 1 && Math.abs(rise) < fov / 2 - 1;
    if (inFrame && body.alt > -0.5) continue;
    const length = Math.hypot(yaw, rise) || 1;
    const ux = yaw / length;
    const uy = -rise / length;
    const side = Math.abs(yaw) < 2 ? '' : ` \u00b7 ${Math.round(Math.abs(yaw))}\u00b0 ${yaw > 0 ? 'right' : 'left'}`;
    const text = `${body.moon ? 'Moon' : 'Sun'} ${altitudeWords(body.alt)}${side}`;
    // A pill never lies on the picture. Where the full one would (a small phone: the frame
    // fills the width between the buttons), a shorter one beside the frame is tried, and where
    // nothing fits beside it, the needle alone stands at the frame's edge, pointing the way.
    const frame = frameRect();
    const short = Math.abs(yaw) < 2 ? altitudeWords(body.alt) : `${Math.round(Math.abs(yaw))}\u00b0 ${yaw > 0 ? 'right' : 'left'}`;
    let placed = null;
    for (const words of [text, short]) {
      const at = pillAt(words, ux, uy, area);
      const half = pillHalfWidth(words);
      const onFrame = (x) => x + half > frame.x && x - half < frame.x + frame.w && at.y + PILL_H / 2 > frame.y && at.y - PILL_H / 2 < frame.y + frame.h;
      // On the rim as it is, or slid along it into the margin on the body's side. Never the
      // other side: "94 degrees right" standing left of the picture points into it.
      const sides = [at.x, ux >= 0 ? frame.x + frame.w + half + 4 : frame.x - half - 4];
      const x = sides.find((cx) => !onFrame(cx) && cx - half >= area.left && cx + half <= area.right);
      if (x !== undefined) {
        placed = { text: words, x, y: at.y };
        break;
      }
    }
    if (placed) taps.push(drawPill({ ...placed, moon: body.moon, ux, uy, night, body }));
    else taps.push(drawEdgeNeedle({ frame, area, ux, uy, moon: body.moon, night, body }));
  }
  return taps;
}

/** Half a pill's width with its needle, as `pillAt` reckons it. */
function pillHalfWidth(text) {
  ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
  return (40 + ctx.measureText(text).width + 12) / 2 + BEAK + 5;
}

/**
 * Where no pill fits beside the frame: a small capsule with the body itself in it and a
 * chevron toward where it lies, with the word ("left", "right", "up", "down") where there is
 * room for one. A lone needle there read as a mouse cursor and lay on the tool buttons
 * (release test, 2026-11-24). The capsule stands in the margin on the body's side, inside the
 * safe area, upright where the margin is narrow (22 px at 320 px wide). A tap on it turns to
 * face the body.
 */
function drawEdgeNeedle({ frame, area, ux, uy, moon, night, body }) {
  const sideways = Math.abs(ux) >= Math.abs(uy);
  const word = sideways ? (ux > 0 ? 'right' : 'left') : uy > 0 ? 'down' : 'up';
  ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
  const long = 22 + ctx.measureText(word).width + 20;
  const bottom = area.bottom + 30;
  // The margin on the body's side, or for a body above or below, the wider of the two beside.
  const toRight = sideways ? ux > 0 : area.right - (frame.x + frame.w) >= frame.x - area.left;
  const room = toRight ? area.right - (frame.x + frame.w) : frame.x - area.left;
  const upright = room < long + 6;
  const w = upright ? 22 : long;
  const h = upright ? 40 : 22;
  const cx = toRight ? Math.min(area.right - w / 2, frame.x + frame.w + 4 + w / 2) : Math.max(area.left + w / 2, frame.x - 4 - w / 2);
  const along = frame.y + frame.h / 2 + (sideways ? (uy / Math.max(1e-3, Math.abs(ux))) * (frame.w / 2) : uy * (frame.h / 2));
  const cy = Math.max(Math.max(area.top, frame.y) + h / 2, Math.min(Math.min(bottom, frame.y + frame.h) - h / 2, along));
  ctx.fillStyle = night ? 'rgba(20, 23, 38, 0.86)' : 'rgba(255, 253, 249, 0.92)';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 11);
  ctx.fill();
  const ink = night ? '#ece8df' : '#24221f';
  // The chevron: a plain open angle, pointing the way.
  const chevron = (x, y) => {
    const a = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[word];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -4.5);
    ctx.lineTo(2.5, 0);
    ctx.lineTo(-2, 4.5);
    ctx.stroke();
    ctx.restore();
  };
  if (upright) {
    drawBody(body, cx, cy - 8, 7);
    chevron(cx, cy + 10);
  } else {
    // The body, the word, and the chevron on the side it points to.
    const left = cx - w / 2;
    const leading = word === 'left';
    drawBody(body, leading ? left + 26 : left + 12, cy, 7);
    ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(word, leading ? left + 37 : left + 23, cy + 0.5);
    chevron(leading ? left + 9 : left + w - 9, cy);
  }
  return { kind: 'pill', x: cx - Math.max(22, w / 2), y: cy - 22, w: Math.max(44, w), h: 44, body };
}
