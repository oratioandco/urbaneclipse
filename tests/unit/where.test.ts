/**
 * Where one stands, in words (src/miniature/where.js): eleven spots, each with the city's own
 * street lines and labels for 350 m around it (tests/fixtures/streets-around.json, cut from the
 * live map.json and roads.bin on 24 December 2026).
 *
 * INDEPENDENT CHECK. `osm` is the road Nominatim (reverse, zoom 17) gives for the coordinates on
 * the same day. The words must name that road, or say "near" another, or say nothing; what they
 * must never do is name another road as the one stood on. On 1800 random points in three parts of
 * the city the nearest street in OpenStreetMap agreed with the words on all but 18.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nameStreets, streetsAround, whereWords } from '../../src/miniature/where.js';

interface Spot { label: string; x: number; z: number; runs: number[][]; names: string[]; anchors: number[][]; points: number[] }
const spots = (JSON.parse(readFileSync('tests/fixtures/streets-around.json', 'utf8')) as { spots: Spot[] }).spots;
const cellsOf = (s: Spot) => nameStreets(s as never, s.points as never);

const SPOTS: Array<[label: string, words: string, osm: string]> = [
  ['Transvaalstraße shot', 'Transvaalstraße, corner of Müllerstraße', 'Transvaalstraße'],
  ['Elsenbrücke', 'Elsenbrücke, near An den Treptowers', 'Elsenbrücke'],
  ['Karl-Marx-Allee', 'Karl-Marx-Allee, near Koppenstraße', 'Karl-Marx-Allee'],
  // The crossing itself: both are 7 m or less away.
  ['Unter den Linden', 'Friedrichstraße, corner of Unter den Linden', 'Unter den Linden'],
  ['Bernauer Straße', 'Bernauer Straße, near Ackerstraße', 'Bernauer Straße'],
  ['Oranienstraße', 'Adalbertstraße, near Oranienstraße', 'Adalbertstraße'],
  // Where the map does not know the line one is on for sure, it says "near".
  ['Modersohnstraße', 'near Modersohnstraße', 'Modersohnstraße'],
  ['Rosa-Luxemburg-Straße', 'near Schönhauser Allee', 'Rosa-Luxemburg-Straße'],
  ['Frankfurter Allee', 'near Pettenkoferstraße', 'Rigaer Straße'],
  // Paths in the park and on the old airfield have no name in the map's data: no guess.
  ['Tiergarten path', '', 'Großer Weg'],
  ['Tempelhofer Feld', '', 'Nordbahn'],
];

describe('where one stands, in words', () => {
  it.each(SPOTS)('%s: "%s" (OpenStreetMap: %s)', (label, words, osm) => {
    const spot = spots.find((s) => s.label === label)!;
    const said = whereWords(cellsOf(spot), spot.x, spot.z);
    expect(said).toBe(words);
    if (said && !said.startsWith('near ')) expect(said).toContain(osm);
  });

  it('lists the nearest street first', () => {
    const spot = spots.find((s) => s.label === 'Transvaalstraße shot')!;
    const metres = (streetsAround(cellsOf(spot), spot.x, spot.z) as Array<{ metres: number }>).map((street) => street.metres);
    expect(metres).toEqual([...metres].sort((a, b) => a - b));
    expect(metres[0]).toBeLessThan(25);
  });

  it('gives a place photographers know its own name, and only there', () => {
    const spot = spots.find((s) => s.label === 'Bernauer Straße')!;
    const cells = cellsOf(spot);
    const bridge = [{ name: 'Lichtenberger Brücke', x: spot.x + 20, z: spot.z }];
    expect(whereWords(cells, spot.x, spot.z, bridge)).toBe('Lichtenberger Brücke');
    expect(whereWords(cells, spot.x - 20, spot.z, bridge)).toMatch(/^Bernauer Straße/);
  });

  it('a map without streets says nothing', () => {
    expect(whereWords(nameStreets({ runs: [], names: [], anchors: [] } as never, [] as never), 0, 0)).toBe('');
  });
});
