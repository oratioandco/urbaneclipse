/**
 * Where to stand on a home page card (src/home/stand.js), from the planner's own naming
 * (src/miniature/spotWords.js): the same spots as tests/unit/where.test.ts, from the same
 * fixture cut from the live map on 24 December 2026.
 *
 * INDEPENDENT CHECK. The expected words are the ones where.test.ts pins against OpenStreetMap's
 * road for each spot (Nominatim reverse, zoom 17); here the same spot goes in as latitude and
 * longitude, as a shot's `at` does, and must give the same words as the planner's `whereWords`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FERNSEHTURM } from '../../src/lib/landmarks.ts';
import { latLonFromScene } from '../../src/miniature/eye.js';
import { makeNamer } from '../../src/miniature/spotWords.js';
import { nameStreets, whereWords } from '../../src/miniature/where.js';
import { standWords, withStand } from '../../src/home/stand.js';

interface Spot { label: string; x: number; z: number; runs: number[][]; names: string[]; anchors: number[][]; points: number[] }
const spots = (JSON.parse(readFileSync('tests/fixtures/streets-around.json', 'utf8')) as { spots: Spot[] }).spots;
const spot = (label: string) => spots.find((s) => s.label === label)!;
const namerOf = (s: Spot) => makeNamer(s as never, Int16Array.from(s.points));
const latLon = (s: Spot) => latLonFromScene(s.x, s.z, FERNSEHTURM.lat, FERNSEHTURM.lon) as [number, number];

describe('the card names the spot as the planner does', () => {
  const FIVE: Array<[string, string, string]> = [
    ['Transvaalstraße shot', 'Transvaalstraße, corner of Müllerstraße', 'Transvaalstraße, Ecke Müllerstraße'],
    ['Karl-Marx-Allee', 'Karl-Marx-Allee, near Koppenstraße', 'Karl-Marx-Allee, Nähe Koppenstraße'],
    ['Unter den Linden', 'Friedrichstraße, corner of Unter den Linden', 'Friedrichstraße, Ecke Unter den Linden'],
    ['Modersohnstraße', 'near Modersohnstraße', 'Nähe Modersohnstraße'],
    ['Rosa-Luxemburg-Straße', 'near Schönhauser Allee', 'Nähe Schönhauser Allee'],
  ];
  it.each(FIVE)('%s', (label, en, de) => {
    const s = spot(label);
    const parts = namerOf(s).atLatLon(...latLon(s));
    expect(standWords(parts, 'en')).toBe(en);
    expect(standWords(parts, 'de')).toBe(de);
    // the planner's own words for the same spot
    expect(standWords(parts, 'en')).toBe(whereWords(nameStreets(s as never, Int16Array.from(s.points) as never), s.x, s.z));
  });

  it('keeps quiet where the map has no name: the card keeps distance and direction', () => {
    for (const label of ['Tiergarten path', 'Tempelhofer Feld']) {
      const s = spot(label);
      expect(standWords(namerOf(s).atLatLon(...latLon(s)), 'en')).toBe('');
      expect(standWords(namerOf(s).atLatLon(...latLon(s)), 'de')).toBe('');
    }
    expect(standWords(null, 'de')).toBe('');
  });

  it('gives a known place its own name in both languages', () => {
    expect(standWords({ place: 'Lichtenberger Brücke' }, 'de')).toBe('Lichtenberger Brücke');
  });

  it('puts the place in the screen reader label, and leaves it alone without one', () => {
    expect(withStand('Today 07:08, Sun – TV tower. Go.', 'Mollstraße', 'en')).toBe('Today 07:08, Sun – TV tower. Go. Spot: Mollstraße.');
    expect(withStand('Heute 07:08, Sonne – Fernsehturm. Lohnt sich.', 'Mollstraße', 'de')).toBe('Heute 07:08, Sonne – Fernsehturm. Lohnt sich. Standort: Mollstraße.');
    expect(withStand('x', '', 'en')).toBe('x');
  });
});
