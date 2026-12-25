/**
 * Place search, disambiguation, bridge standing points and map long-press (issue #24).
 *
 * INDEPENDENT CHECK (OpenStreetMap, queried 2026-12-25 via Overpass):
 *   - Frankfurter Tor:      OSM node 6167275128 (place=square),       52.51581, 13.45400
 *   - Alexanderplatz:       OSM way  783052052  (place=square),       52.52198, 13.41319
 *   - Oberbaumbrücke:       OSM way  288514442  (man_made=bridge),    52.50173, 13.44566
 *   - Lichtenberger Brücke: OSM way  1335772137 (man_made=bridge),    52.51126, 13.49878
 *                           deck crest (DOM1, vantages.ts sued-mitte): 52.511101, 13.499183 (48.2 m DHHN2016)
 *   - Kottbusser Tor:       OSM node 3900136339 (railway=station),    52.49899, 13.41831
 *   - Mauerpark:            OSM way  233994267  (leisure=park),       52.54377, 13.40227
 *   - Bösebrücke:           OSM way  380356103  (man_made=bridge),    52.55470, 13.39816
 *   - Viktoriapark:         OSM way  4638994    (leisure=park),       52.48747, 13.38081
 *   - Tempelhofer Feld:     OSM way/rel (recreation_ground),          52.47445, 13.40329
 *   - Olympiastadion:       OSM node 266962352  (railway=station),    52.51126, 13.24283 (> 11 km W, outside 9 km model)
 */
import { readFileSync, statSync } from 'node:fs';
import { getMoonIllumination } from 'suncalc';
import { describe, expect, it } from 'vitest';
import { sampleBody } from '../../src/lib/bodyPosition.js';
import { MIN_MOON_ILLUMINATION } from '../../src/lib/dailyPaths.js';
import { FERNSEHTURM } from '../../src/lib/landmarks.js';
import { LICHTENBERGER_BRUECKE, bearingDistanceTo } from '../../src/lib/vantages.js';
// @ts-expect-error plain JS module of the miniature
import { missingBridgeAt } from '../../src/miniature/bridgesMissing.js';
// @ts-expect-error plain JS module of the miniature
import { createLongPress } from '../../src/miniature/longPress.js';
// @ts-expect-error plain JS module of the miniature
import { MODEL_HALF_M, buildPlaceIndex, foldPlace, parseCoordinates, resolveSubmit, searchPlaces } from '../../src/miniature/places.js';
// @ts-expect-error plain JS module of the miniature
import { TARGETS } from '../../src/miniature/targets.js';
// @ts-expect-error plain JS module of the miniature
import { EYE_HEIGHT, findShots, gridConvergenceDeg } from '../../src/miniature/towerShots.js';

const placesRaw = readFileSync('public/streets/places.json', 'utf8');
const placesDoc = JSON.parse(placesRaw);

/** Real anchor slice cut from public/city/map.json on 2026-12-25. */
const MAP_FIXTURE = {
  names: ['Oberbaumbrücke', 'Elsenbrücke', 'Kottbusser Tor', 'Berliner Straße', 'Oranienstraße', 'Karl-Marx-Allee'],
  anchors: [
    [0, 2456, 2119, -0.912, 150, 1],
    [0, 2462, 2124, 2.232, 151, 1],
    [1, 3672, 2716, -0.952, 280, 0],
    [1, 3647, 2775, 2.21, 169, 0],
    [1, 3653, 2779, 2.21, 168, 0],
    [2, 630, 2431, 1.914, 38, 1],
    [3, 1590, -8731, -1.936, 160, 0],
    [3, -6792, 3701, 0.325, 80, 0],
    [3, -6381, 3810, 0.18, 80, 0],
    [3, -5956, 3812, -0.002, 640, 0],
    [3, -5535, 3785, -0.333, 160, 0],
    [3, -5126, 3668, -0.227, 847, 0],
    [3, -8489, -7611, 1.062, 867, 0],
    [3, -8262, -7217, 1.082, 1279, 0],
    [3, -8061, -6808, 1.116, 1280, 0],
    [3, -7862, -6399, 1.129, 867, 0],
    [3, 321, -4005, -1.683, 80, 0],
    [3, 239, -4460, -1.635, 320, 0],
    [3, 203, -4927, -1.652, 640, 0],
    [3, 138, -5387, -1.942, 160, 0],
    [3, -7875, -6391, -2.005, 867, 0],
    [3, -8072, -6802, -2.02, 1280, 0],
    [3, -8272, -7212, -2.059, 1279, 0],
    [3, -8498, -7608, -2.08, 867, 0],
    [3, 1609, -8728, 1.215, 160, 0],
    [3, -5212, 3702, 2.873, 623, 0],
    [3, -5801, 3819, 3.126, 320, 0],
    [3, -8851, 8908, 2.671, 898, 0],
    [3, -9312, 9142, 2.656, 320, 0],
    [3, -9322, 9126, -0.484, 320, 0],
    [3, -8852, 8887, -0.47, 904, 0],
    [3, 213, -5027, 1.464, 895, 0],
    [3, 261, -4514, 1.485, 639, 0],
    [3, 347, -4011, 1.468, 80, 0],
    [3, 224, -4288, 0.031, 45, 0],
    [3, -6836, 3695, -2.947, 78, 0],
    [4, 701, 2187, -2.718, 852, 1],
    [4, 309, 2011, -2.713, 80, 1],
    [4, -139, 1806, -2.717, 866, 1],
    [4, -551, 1621, -2.719, 866, 1],
    [4, 897, 2278, -1.263, 33, 1],
    [4, 957, 2303, 1.978, 32, 1],
    [4, 1060, 2350, -2.712, 227, 1],
    [4, 425, 2076, -2.738, 80, 1],
    [5, 2737, 517, -2.979, 920, 0],
    [5, 2185, 427, -2.977, 1280, 0],
    [5, 1634, 334, -2.977, 920, 0],
    [5, 1559, 305, 0.181, 853, 0],
    [5, 1982, 377, 0.174, 1279, 0],
    [5, 2405, 446, 0.165, 1280, 0],
    [5, 2828, 516, 0.164, 854, 0],
    [5, 839, 56, -2.683, 794, 0],
    [5, 858, 48, 0.444, 813, 0],
    [5, 2856, 431, 0.158, 131, 0],
    [5, 2869, 450, -2.982, 100, 0],
  ],
};

const index = buildPlaceIndex({ map: MAP_FIXTURE, placesDoc });

describe('OpenStreetMap places dataset (public/streets/places.json)', () => {
  it('stays under 100 KB and carries the ODbL credit', () => {
    expect(statSync('public/streets/places.json').size).toBeLessThan(100 * 1024);
    expect(placesDoc.license).toMatch(/OpenStreetMap.*ODbL/i);
    expect(placesDoc.places.length).toBeGreaterThan(500);
  });
});

describe('place search and OpenStreetMap positions', () => {
  const SIX_PLACES: Array<[name: string, lat: number, lon: number, osmRef: string]> = [
    ['Frankfurter Tor', 52.51581, 13.454, 'OSM node 6167275128'],
    ['Alexanderplatz', 52.52198, 13.41319, 'OSM way 783052052'],
    ['Oberbaumbrücke', 52.50173, 13.44566, 'OSM way 288514442'],
    ['Lichtenberger Brücke', 52.51126, 13.49878, 'OSM way 1335772137'],
    ['Kottbusser Tor', 52.49899, 13.41831, 'OSM node 3900136339'],
    ['Mauerpark', 52.54377, 13.40227, 'OSM way 233994267'],
  ];

  it.each(SIX_PLACES)('"%s" lands within 150 m of its place in OpenStreetMap (%s)', (name, osmLat, osmLon) => {
    const results = searchPlaces(index, name);
    expect(results.length).toBeGreaterThan(0);
    const decision = resolveSubmit(results, name);
    expect(decision.action).toBe('stand');
    const hit = decision.place;
    expect(hit.name).toBe(name);
    expect(hit.inside).toBe(true);
    const { distanceM } = bearingDistanceTo({ lat: hit.lat, lon: hit.lon }, { lat: osmLat, lon: osmLon });
    expect(distanceM).toBeLessThan(150);
  });

  it('also finds Bösebrücke, Viktoriapark and Tempelhofer Feld missing from map.json', () => {
    for (const [name, lat, lon] of [
      ['Bösebrücke', 52.5547, 13.39816],
      ['Viktoriapark', 52.48747, 13.38081],
      ['Tempelhofer Feld', 52.47445, 13.40329],
    ] as const) {
      const hits = searchPlaces(index, name).filter((r: { inside: boolean }) => r.inside);
      expect(hits.length, name).toBeGreaterThan(0);
      const { distanceM } = bearingDistanceTo({ lat: hits[0].lat, lon: hits[0].lon }, { lat, lon });
      expect(distanceM, name).toBeLessThan(150);
    }
  });

  it('lists several rows for "Berliner Straße", told apart by distance and direction, and never chooses silently', () => {
    const results = searchPlaces(index, 'Berliner Straße');
    const exact = results.filter((r: { name: string }) => r.name === 'Berliner Straße');
    expect(exact.length).toBeGreaterThanOrEqual(4);
    for (const row of exact) {
      expect(row.fromTower).toMatch(/km [NESW]{1,2} of the TV tower$/);
    }
    expect(new Set(exact.map((r: { fromTower: string }) => r.fromTower)).size).toBe(exact.length);

    const decision = resolveSubmit(results, 'Berliner Straße');
    expect(decision.action).toBe('choose');
    expect(decision.choices.length).toBe(exact.length);
    expect(decision.message).toContain('Berliner Straße');
  });

  it('says when a name is not found or lies outside the 9 km model, and proposes no move', () => {
    const missing = searchPlaces(index, 'xyzabc');
    expect(missing).toEqual([]);
    const notFound = resolveSubmit(missing, 'xyzabc');
    expect(notFound.action).toBe('not-found');
    expect(notFound.message).toContain('xyzabc');

    const far = searchPlaces(index, 'Olympiastadion');
    expect(far.length).toBeGreaterThan(0);
    expect(far[0].inside).toBe(false);
    const outside = resolveSubmit(far, 'Olympiastadion');
    expect(outside.action).toBe('outside');
    expect(outside.message).toMatch(/outside the 9 km model/i);

    const coordsOut = parseCoordinates('52.5348, 13.1975', MODEL_HALF_M);
    expect(coordsOut?.inside).toBe(false);
    expect(resolveSubmit([coordsOut], '52.5348, 13.1975').action).toBe('outside');
  });

  it('matches upper and lower case, "ß"/"ss", "ü"/"ue"/"u", and "Str."/"Straße" alike', () => {
    const expectSameFirst = (a: string, b: string) => {
      const ra = searchPlaces(index, a);
      const rb = searchPlaces(index, b);
      expect(ra.length, a).toBeGreaterThan(0);
      expect(rb.length, b).toBeGreaterThan(0);
      expect(ra[0].name).toBe(rb[0].name);
      expect(ra[0].x).toBeCloseTo(rb[0].x, 3);
      expect(ra[0].z).toBeCloseTo(rb[0].z, 3);
    };

    expectSameFirst('Frankfurter Tor', 'FRANKFURTER TOR');
    expectSameFirst('Frankfurter Tor', 'frankfurter tor');
    expectSameFirst('Oberbaumbrücke', 'oberbaumbruecke');
    expectSameFirst('Oberbaumbrücke', 'oberbaumbrucke');
    expectSameFirst('Lichtenberger Brücke', 'lichtenberger bruecke');
    expectSameFirst('Lichtenberger Brücke', 'Lichtenberger Br.');
    expectSameFirst('Bösebrücke', 'boesebruecke');
    expectSameFirst('Bösebrücke', 'Bosebrucke');
    expectSameFirst('Oranienstraße', 'Oranienstr.');
    expectSameFirst('Oranienstraße', 'oranien strasse');
    expectSameFirst('Berliner Straße', 'Berliner Str.');
    expectSameFirst('Berliner Straße', 'berliner strasse');
    expect(foldPlace('Berliner Str.')).toBe(foldPlace('Berliner Straße'));
  });
});

describe('bridges: Lichtenberger Brücke deck dates and missing-bridge warnings', () => {
  it('stands on the Lichtenberger Brücke deck crest and lists 14 January and 21 February 2027', () => {
    const results = searchPlaces(index, 'Lichtenberger Brücke');
    const decision = resolveSubmit(results, 'Lichtenberger Brücke');
    expect(decision.action).toBe('stand');
    const place = decision.place;

    const crest = LICHTENBERGER_BRUECKE.points.find((p) => p.id === 'sued-mitte')!;
    expect(place.lat).toBeCloseTo(crest.lat, 5);
    expect(place.lon).toBeCloseTo(crest.lon, 5);

    // Independent geometry check: Fernsehturm base is 36.8 m DHHN2016, deck crest is 48.2 m DHHN2016.
    const towerBaseM = 36.8;
    const eye = { x: place.x, y: crest.surfaceOrthometric + EYE_HEIGHT, z: place.z };
    const start = Date.UTC(2027, 0, 1);
    const end = Date.UTC(2027, 2, 15);
    const shots = findShots({
      eye,
      base: towerBaseM,
      start,
      end,
      targets: [TARGETS[0]],
      bodyAt: (body: 'sun' | 'moon', t: number) => sampleBody(body, new Date(t), place.lat, place.lon),
      moonLit: (t: number) => getMoonIllumination(new Date(t)).fraction,
      minMoonLit: MIN_MOON_ILLUMINATION,
      northOffsetDeg: gridConvergenceDeg(place.lat, place.lon, FERNSEHTURM.lon),
    });
    const days = shots.map((s: { peak: number }) =>
      new Date(s.peak).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }),
    );
    expect(days).toContain('2027-01-14');
    expect(days).toContain('2027-02-21');
  });

  it('keeps missing-bridge coordinates inside missingBridgeAt so the warning fires', () => {
    for (const bridgeName of ['Oberbaumbrücke', 'Bösebrücke', 'Elsenbrücke']) {
      const hit = searchPlaces(index, bridgeName)[0];
      expect(hit, bridgeName).toBeTruthy();
      const missing = missingBridgeAt(hit.lat, hit.lon);
      expect(missing?.name, bridgeName).toBe(bridgeName);
    }
  });
});

describe('map long-press gesture recognition', () => {
  function fakeClock() {
    let now = 0;
    let nextId = 1;
    const tasks = new Map<number, { at: number; fn: () => void }>();
    return {
      setTimer: (fn: () => void, ms: number) => {
        const id = nextId++;
        tasks.set(id, { at: now + ms, fn });
        return id;
      },
      clearTimer: (id: number) => {
        tasks.delete(id);
      },
      advance: (ms: number) => {
        now += ms;
        for (const [id, task] of [...tasks.entries()]) {
          if (task.at <= now) {
            tasks.delete(id);
            task.fn();
          }
        }
      },
    };
  }

  it('fires on a stationary single-finger hold and suppresses the release tap', () => {
    const clock = fakeClock();
    const holds: Array<{ x: number; y: number }> = [];
    const lp = createLongPress({ onHold: (p: { x: number; y: number }) => holds.push(p), ...clock });

    lp.down({ pointerId: 1, x: 180, y: 320 });
    clock.advance(490);
    expect(holds).toHaveLength(0);
    clock.advance(20);
    expect(holds).toEqual([{ x: 180, y: 320, pointerId: 1 }]);
    expect(lp.up({ pointerId: 1 })).toBe(true);
  });

  it('does not fire on a normal tap, a drag, or a two-finger pinch', () => {
    const clock = fakeClock();
    const holds: unknown[] = [];
    const lp = createLongPress({ onHold: (p: unknown) => holds.push(p), ...clock });

    // Normal tap (< 500 ms)
    lp.down({ pointerId: 1, x: 100, y: 100 });
    clock.advance(140);
    expect(lp.up({ pointerId: 1 })).toBe(false);
    clock.advance(500);
    expect(holds).toHaveLength(0);

    // Drag (> 8 px movement)
    lp.down({ pointerId: 2, x: 100, y: 100 });
    clock.advance(120);
    lp.move({ pointerId: 2, x: 112, y: 104 });
    clock.advance(500);
    expect(holds).toHaveLength(0);
    expect(lp.up({ pointerId: 2 })).toBe(false);

    // Pinch (second finger comes down while first finger holds still)
    lp.down({ pointerId: 3, x: 140, y: 200 });
    clock.advance(100);
    lp.down({ pointerId: 4, x: 220, y: 200 });
    clock.advance(800);
    expect(holds).toHaveLength(0);
    expect(lp.up({ pointerId: 4 })).toBe(false);
    expect(lp.up({ pointerId: 3 })).toBe(false);
  });
});
