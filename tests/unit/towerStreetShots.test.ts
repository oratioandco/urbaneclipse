/**
 * A sun or moon tower shot with a spot on a tower street carries the badge (dayShots.js
 * `towerStreet`): the tower down the street and the disc behind its sphere, one picture.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeViewshed } from '../../src/lib/viewshed';
import { towerStreetAt, toXY, bearing } from '../../src/lib/towerStreets';
import { berlinDayStart } from '../../src/miniature/berlinClock.js';
import { collectRows, computeDayPaths, dayShots, setTowerStreets, towerSeenFrom, towerStreetShot, TOWER_STREET_SCORE } from '../../src/miniature/dayShots.js';
import { planLink } from '../../src/home/grid.js';

const header = JSON.parse(readFileSync('public/viewshed/fernsehturm.json', 'utf8'));
const shed = decodeViewshed(header, new Uint8Array(readFileSync('public/viewshed/fernsehturm.bin')));
const streets = JSON.parse(readFileSync('public/streets/tower-streets.json', 'utf8')).views;
type Row = Record<string, any>;

describe('the tower-street badge', () => {
  it('marks Karl-Marx-Allee days, and its spot is on the avenue with the sun behind the sphere', () => {
    setTowerStreets(streets);
    // Scan a stretch of days for the avenue: in the year from 2026-12-02 it has 22 of them.
    let found: Row | null = null;
    for (let i = 0; i < 365 && !found; i++) {
      const date = new Date(Date.UTC(2026, 11, 2) + i * 86_400_000).toISOString().slice(0, 10);
      found = (dayShots(berlinDayStart(date), { shed }) as Row[]).find((row) => row.towerStreet?.name === 'Karl-Marx-Allee') ?? null;
    }
    expect(found).not.toBeNull();
    const row = found!;
    expect(row.kind).toBe('tower');
    expect(row.detail).toMatch(/tower down Karl-Marx-Allee at \d/);
    // The spot itself: on the avenue, looking west at the tower.
    const [lat, lon] = row.towerStreet.at;
    expect(towerStreetAt(lat, lon, streets)?.name).toBe('Karl-Marx-Allee');
    expect(bearing(toXY(lat, lon), [0, 0])).toBeGreaterThan(275);
    expect(bearing(toXY(lat, lon), [0, 0])).toBeLessThan(285);
    // The planner can open it: it is one of the row's alternates.
    expect(row.alternates.some((a: Row) => a.t === row.towerStreet.t)).toBe(true);
    // A tap on the badge stands one there (towerStreetShot): that spot and minute, looking at
    // the sun or moon, which is behind the sphere, so on the bearing to the tower within a degree.
    const there = towerStreetShot(row as never) as Row;
    expect(there.at).toEqual(row.towerStreet.at);
    expect(there.t).toBe(row.towerStreet.t);
    const off = Math.abs(((there.look[0] - bearing(toXY(lat, lon), [0, 0]) + 540) % 360) - 180);
    expect(off).toBeLessThan(1);
    // Its link says the spot is the one to stand on, not a start for a search.
    const link = new URL(planLink(there as never), 'https://x');
    expect(link.searchParams.get('here')).toBe('1');
    expect(link.searchParams.get('at')).toBe(`${lat.toFixed(6)},${lon.toFixed(6)}`);
    expect(towerStreetShot({ ...row, towerStreet: undefined } as never)).toBeNull();
  }, 120_000);

  it('takes the street minute from the row\'s own pass, also on paths unchecked through the night', () => {
    setTowerStreets(streets);
    // A row's street minute belongs to its own pass, while the body is up, never another one.
    const from = berlinDayStart('2026-12-03');
    // The home page's rows (checked paths), and the planner's (unchecked, plan.js `computeDayPaths(from)`).
    for (const all of [dayShots(from, { shed }), collectRows(computeDayPaths(from), [], from, { seesTower: towerSeenFrom(shed) })]) {
      const rows = (all as Row[]).filter((row) => row.towerStreet);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) expect(Math.abs(row.towerStreet.t - row.t)).toBeLessThan(3 * 3_600_000);
    }
  }, 120_000);

  it('ranks a shot up and leaves the day alone without the list', () => {
    expect(TOWER_STREET_SCORE).toBeGreaterThan(1);
    setTowerStreets([]);
    const rows = dayShots(berlinDayStart('2026-12-02'), { shed }) as Row[];
    expect(rows.some((row) => row.towerStreet)).toBe(false);
    setTowerStreets(streets);
    const badged = dayShots(berlinDayStart('2026-12-02'), { shed }) as Row[];
    // Same shots either way; only the badge, the note and the score differ.
    expect(badged.map((r) => r.t)).toEqual(rows.map((r) => r.t));
    setTowerStreets([]);
  });
});
