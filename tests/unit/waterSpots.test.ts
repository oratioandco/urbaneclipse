/**
 * No shot stands on open water (issue #15). The places and the rivers are OpenStreetMap's: the
 * water points below were looked up in its natural=water outlines on 2026-12-20, independently
 * of the grid that scripts/build_water.py makes of them.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeStreets } from '../../src/lib/streets';
import { applySceneMask, applyWater, decodeViewshed, sampleViewshed, VIEW_VISIBLE, VIEW_WATER } from '../../src/lib/viewshed';
import { berlinDayStart } from '../../src/miniature/berlinClock.js';
import { dayShots } from '../../src/miniature/dayShots.js';

type Row = Record<string, any>;
const dir = 'public/viewshed';
const json = (name: string) => JSON.parse(readFileSync(`${dir}/${name}`, 'utf8'));
const bytes = (name: string) => new Uint8Array(readFileSync(`${dir}/${name}`));
const load = (id: string) => decodeViewshed(json(`${id}.json`), bytes(json(`${id}.json`).binary));
const header = json('fernsehturm.json');
const spots = json(header.sceneMask).spots;
const before = applySceneMask(load('fernsehturm'), spots);
const shed = applySceneMask(applyWater(load('fernsehturm'), bytes(header.water)), spots);
const sheds = { siegessaeule: load('siegessaeule'), 'brandenburger-tor': load('brandenburger-tor') };
const views = decodeStreets(JSON.parse(readFileSync('public/streets/berlin.json', 'utf8')));
/** Wet by the water grid itself, whatever the buildings say of the place. */
const water = decodeViewshed(header, bytes(header.water));
const wet = (at: number[]) => sampleViewshed(water, at[0], at[1]) === 1;
const offered = (row: Row): number[][] => [row.at, ...(row.alternates ?? []).map((a: Row) => a.at), ...(row.standOthers ?? []), ...(row.towerStreet ? [row.towerStreet.at] : [])];

/** The issue's examples: antenna moonsets the planner opened in the Spree. */
const EXAMPLES: [string, string, [number, number]][] = [
  ['2026-12-21', '04:35', [52.49783, 13.47251]],
  ['2026-12-22', '06:00', [52.49786, 13.45896]],
  ['2026-12-24', '08:20', [52.49793, 13.45594]],
];

describe('open water', () => {
  it.each(EXAMPLES)('%s %s: the spot in the Spree is water, and the moonset moves to a dry one', (date, time, at) => {
    expect(sampleViewshed(before, ...at)).toBe(VIEW_VISIBLE);
    expect(sampleViewshed(shed, ...at)).toBe(VIEW_WATER);
    const t = Date.parse(`${date}T${time}:00+01:00`);
    const rows = (dayShots(berlinDayStart(date), { shed, views, sheds }) as Row[]).filter((r) => r.where === 'antenna' && Math.abs(r.t - t) < 30 * 60_000);
    expect(rows).toHaveLength(1);
    for (const spot of offered(rows[0])) expect(wet(spot), String(spot)).toBe(false);
  });

  it('a wide walkable bridge is not water, the river beside it is', () => {
    // The middle of the Jannowitzbrücke, and the Spree by the Molecule Man.
    expect(wet([52.51423, 13.41786])).toBe(false);
    expect(wet([52.4979, 13.459])).toBe(true);
  });

  it('no row, and no other spot a row offers, is on water in the covered days', () => {
    let rows = 0;
    const { from, to } = json(header.sceneMask).covered;
    // Every fifth day here, to keep the suite quick.
    for (let t = Date.parse(`${from}T12:00:00Z`); t <= Date.parse(`${to}T12:00:00Z`); t += 5 * 86_400_000) {
      const date = new Date(t).toISOString().slice(0, 10);
      for (const row of dayShots(berlinDayStart(date), { shed, views, sheds }) as Row[]) {
        rows++;
        if (row.at) for (const spot of offered(row)) expect(wet(spot), `${date} ${row.title} ${spot}`).toBe(false);
      }
    }
    expect(rows).toBeGreaterThan(1000);
  }, 120_000);
});
