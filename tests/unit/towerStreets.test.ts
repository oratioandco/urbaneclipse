import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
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
  towerStreetAt,
  type XY,
} from '../../src/lib/towerStreets';

describe('the tangent plane at the tower', () => {
  it('puts the tower at the origin and round-trips a position', () => {
    expect(toXY(52.520815, 13.409419)).toEqual([0, 0]);
    const p = toLatLon(toXY(52.5163, 13.3777)); // Brandenburger Tor
    expect(p.lat).toBeCloseTo(52.5163, 9);
    expect(p.lon).toBeCloseTo(13.3777, 9);
  });

  it('measures distance and bearing like the ellipsoid, to the precision the rule needs', () => {
    // Independent check: Vincenty's inverse on WGS84 (written separately, run 2026-12-01) to
    // the tower (52.520815, 13.409419). The points are 2.2 km and 10.9 km out, the far edge
    // of the street data.
    const cases: Array<[number, number, number, number]> = [
      [52.5163, 13.3777, 76.8529, 2210.98],
      [52.43, 13.35, 21.7543, 10882.24],
      [52.6, 13.5, 214.9181, 10741.46],
    ];
    for (const [lat, lon, az, d] of cases) {
      const p = toXY(lat, lon);
      expect(Math.abs(bearing(p, [0, 0]) - az)).toBeLessThan(0.02);
      expect(Math.abs(Math.hypot(p[0], p[1]) - d) / d).toBeLessThan(0.0005);
    }
  });
});

describe('streets from OSM ways', () => {
  it('joins ways that carry on and keeps a corner apart', () => {
    const chains = joinWays([
      [
        [0, 0],
        [0, 100],
      ],
      [
        [0, 200],
        [0, 100],
      ],
      [
        [0, 200],
        [100, 200],
      ],
    ]);
    const lengths = chains.map((c) => c.length).sort();
    expect(lengths).toEqual([2, 3]);
  });

  it('cuts a chain into straight runs', () => {
    const chain: XY[] = [
      [0, 0],
      [0, 150],
      [1, 300],
      [0, 450],
      [200, 650],
    ];
    const runs = straightRuns(chain, 200);
    // The kink at [0, 450] ends the first run; the diagonal after it is a run of its own.
    expect(runs).toHaveLength(2);
    expect(runs[0].length).toBeCloseTo(450, 0);
    expect(runs[1].length).toBeCloseTo(283, 0);
  });
});

describe('the tower down the street', () => {
  it('is in the middle when the street points straight at it', () => {
    // A 600 m street from 3 km south, ending 2.4 km short of the tower.
    const f = framings([0, -3000], [0, -2400], 15);
    expect(f.length).toBe(36); // 0 to 350 m: the last 250 m frame it
    expect(f[0].offsetDeg).toBe(0);
    expect(framingWord(f[0].offsetDeg, f[0].gapDeg)).toBe('middle');
    expect(f[0].distanceM).toBe(3000);
  });

  it('is left out when it stands outside the far opening', () => {
    // Same street shifted 200 m sideways: from 3 km, 3.8 degrees off; the far end's
    // 15 m half-width spans 1.4 degrees.
    expect(framings([200, -3000], [200, -2400], 15)).toHaveLength(0);
  });

  it('is "down the street" between half the opening and the edge', () => {
    // 40 m off the axis: 0.76 degrees from the start, the opening there is 1.43.
    const f = framings([40, -3000], [40, -2400], 15);
    expect(f.length).toBeGreaterThan(0);
    expect(framingWord(f[0].offsetDeg, f[0].gapDeg)).toBe('street');
  });

  it('needs the tower ahead, not too near, and street left to frame it', () => {
    expect(framings([0, -2400], [0, -3000], 15)).toHaveLength(0); // looking away
    const f = framings([0, -1000], [0, -500], 15);
    // Stations stop where less than 250 m of street is left ahead.
    expect(Math.max(...f.map((x) => x.s))).toBeLessThanOrEqual(250);
    // A street that runs on to the tower stops 400 m short of it.
    const through = framings([0, -1000], [0, 1000], 15);
    expect(Math.max(...through.map((x) => x.distanceM))).toBe(1000);
    expect(Math.min(...through.map((x) => x.distanceM))).toBeGreaterThanOrEqual(400);
  });
});

describe('the stretch to stand on', () => {
  it('bridges a short gap and picks the longest stretch', () => {
    const items = [0, 10, 20, 30, 40, 50, 60, 100, 110].map((s, i) => ({ s, ok: ![2, 7].includes(i) }));
    expect(longestStretch(items, (x) => x.ok)).toEqual([0, 6]);
    expect(longestStretch(items, (x) => x.ok, 10)).toEqual([3, 6]);
    expect(longestStretch(items, () => false)).toBeNull();
  });
});

describe('the lens for the whole tower', () => {
  it('goes longer with distance', () => {
    expect(towerStreetLens(1000)).toBeLessThanOrEqual(50);
    expect(towerStreetLens(4500)).toBeGreaterThanOrEqual(135);
    expect(towerStreetLens(9000)).toBeGreaterThanOrEqual(300);
  });
});

const DATA = 'public/streets/tower-streets.json';
describe.runIf(existsSync(DATA))('the published list', () => {
  const doc = JSON.parse(readFileSync(DATA, 'utf8'));

  it('keeps its format and every view inside the rule', () => {
    expect(doc.format).toBe('urban-eclipse-tower-streets');
    expect(doc.license).toMatch(/OpenStreetMap/);
    expect(doc.views.length).toBeGreaterThan(5);
    for (const v of doc.views) {
      expect(v.offsetDeg).toBeLessThanOrEqual(v.gapDeg);
      expect(v.distanceM).toBeGreaterThanOrEqual(400);
      // The bearing written is the bearing from the stand to the tower.
      expect(Math.abs(((bearing(toXY(v.lat, v.lon), [0, 0]) - v.bearingDeg + 540) % 360) - 180)).toBeLessThan(0.02);
    }
  });

  it('has the classic views: the tower down Karl-Marx-Allee and Frankfurter Allee', () => {
    // Independent check: photographs of the tower framed by Karl-Marx-Allee, looking west from
    // near the Frankfurter Tor, are a Berlin staple; OSM puts the avenue's axis 33 m from the
    // tower's foot, 3.1 km on. Unter den Linden is not one: its axis passes 270 m from the
    // tower, which stands over the roofs to the right of its far end.
    const kma = doc.views.find((v: { name: string }) => v.name === 'Karl-Marx-Allee');
    expect(kma?.fit).toBe('middle');
    expect(kma?.bearingDeg).toBeGreaterThan(275);
    expect(kma?.bearingDeg).toBeLessThan(285);
    expect(doc.views.some((v: { name: string }) => v.name === 'Frankfurter Allee')).toBe(true);
    expect(doc.views.some((v: { name: string }) => v.name === 'Unter den Linden')).toBe(false);
  });
});

describe('a spot on a tower street', () => {
  const street = { name: 'Test', lat: 0, lon: 0, ...(() => {
    const a = toLatLon([0, -3000]);
    const b = toLatLon([0, -2600]);
    return { fromLat: a.lat, fromLon: a.lon, toLat: b.lat, toLon: b.lon };
  })(), halfWidthM: 20, fit: 'middle' as const };

  it('counts within the middle half of the road and along the stretch', () => {
    const on = toLatLon([8, -2800]);
    expect(towerStreetAt(on.lat, on.lon, [street])?.name).toBe('Test');
    const end = toLatLon([0, -2590]);
    expect(towerStreetAt(end.lat, end.lon, [street])).not.toBeNull();
  });

  it('does not count beside the road or past the stretch', () => {
    const side = toLatLon([14, -2800]);
    expect(towerStreetAt(side.lat, side.lon, [street])).toBeNull();
    const past = toLatLon([0, -2500]);
    expect(towerStreetAt(past.lat, past.lon, [street])).toBeNull();
  });
});
