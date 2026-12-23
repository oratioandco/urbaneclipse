// The German home page (/de/, issue #6): the live grid's words and the shot cards in German,
// from the same shots and verdicts as the English page. The English lines stay as they were
// (tests/unit/homeGrid.test.ts).
import { describe, expect, it } from 'vitest';
import { answer, countsLine, dayLine, groupDay, threeDays } from '../../src/home/grid.js';
import { DE_CAUTION, DE_REASON, deCard, deTitle, deClock, deCountdown, deStand } from '../../src/home/words.js';
import { COPY } from '../../src/home/copy';
import { wallToInstant } from '../../src/miniature/berlinClock.js';

const HOUR = 3_600_000;
const verdictOf = (grade: string | null, reason = '') => ({ grade, word: grade ?? 'No forecast', reason, label: '' });
const shotAt = (day: { from: number }, hour: number, name: string) => ({ t: day.from + hour * HOUR, body: 'sun', kind: 'street', title: name, short: name });
const GRADES: Record<string, [string | null, string]> = { g: ['good', 'clear light'], f: ['fair', 'mixed cloud'], p: ['poor', 'overcast'], r: ['poor', 'rain likely'], n: [null, ''] };
const rate = (shot: { title: string }) => verdictOf(...GRADES[shot.title[0]]);

describe('the German home grid', () => {
  // Tuesday 24 November 2026, noon in Berlin.
  const [a, b, c] = threeDays(wallToInstant('2026-11-24', 12 * 60), 'de');
  const now = a.from + 12 * HOUR;
  const groups = (x: string[], y: string[], z: string[]) => [
    groupDay(a, x.map((n, i) => shotAt(a, 13 + i, n)), rate, now),
    groupDay(b, y.map((n, i) => shotAt(b, 8 + i, n)), rate, now),
    groupDay(c, z.map((n, i) => shotAt(c, 8 + i, n)), rate, now),
  ];

  it('names the days in German, the weekday on the Berlin calendar', () => {
    expect([a.name, b.name, c.name]).toEqual(['Heute', 'Morgen', 'Donnerstag']);
    expect(a.weekday).toBe('Dienstag');
    // The English page is unchanged.
    expect(threeDays(wallToInstant('2026-11-24', 12 * 60))[2].name).toBe('Thursday');
  });
  it('answers the question in German', () => {
    expect(answer(groups(['g'], ['g', 'f'], ['p']), 'ok', 'de')).toBe('Ja, heute und morgen: 2 lohnen sich, 1 vielleicht.');
    expect(answer(groups(['g'], ['p'], ['f']), 'ok', 'de')).toBe('Ja, heute und am Donnerstag: 1 lohnt sich, 1 vielleicht.');
    expect(answer(groups(['f'], ['g'], ['g']), 'ok', 'de')).toBe('Ja, an allen drei Tagen: 2 lohnen sich, 1 vielleicht.');
    expect(answer(groups(['p'], ['r', 'r'], []), 'ok', 'de')).toBe('In den nächsten drei Tagen lohnt sich nichts: Regen wahrscheinlich, bedeckt.');
    expect(answer(groups([], [], []), 'ok', 'de')).toBe('In den nächsten drei Tagen steht nichts in einer Linie.');
    expect(answer(groups(['n'], [], []), 'loading', 'de')).toBe('In den nächsten drei Tagen gibt es ein Motiv. Die Wettervorhersage wird geprüft …');
  });
  it('counts and explains a day in German', () => {
    const day = groupDay(a, [shotAt(a, 13, 'g'), shotAt(a, 14, 'f'), shotAt(a, 15, 'p'), shotAt(a, 16, 'p')], rate, now);
    expect(countsLine(day, 'de')).toBe('1 lohnt sich · 1 vielleicht · 2 lohnen nicht');
    expect(dayLine(day, false, 'de')).toEqual({ text: '2 weitere ausgeblendet: bedeckt.', hidden: 2 });
    expect(dayLine(groupDay(b, [], rate, now), false, 'de')).toEqual({ text: 'An diesem Tag steht nichts in einer Linie.', hidden: 0 });
    expect(dayLine(groupDay(a, [shotAt(a, 8, 'g')], rate, now), false, 'de')).toEqual({ text: 'Heute kommt nichts mehr.', hidden: 0 });
  });
});

describe('the German shot card', () => {
  it('has a German word for every reason the verdict gives (src/miniature/verdict.js)', async () => {
    const { readFileSync } = await import('node:fs');
    const source = readFileSync('src/miniature/verdict.js', 'utf8');
    const reasons = [...source.matchAll(/reason = '([^']+)'/g)].map((m) => m[1]);
    expect(reasons.length).toBeGreaterThan(10);
    for (const reason of reasons) expect(DE_REASON[reason], reason).toBeTruthy();
  });
  it('keeps every caution, in German (src/miniature/spectacle.js, landmarkShots.js)', async () => {
    const { TREES_BARE, TREES_IN_WAY, TREES_UNCHECKED } = await import('../../src/miniature/spectacle.js');
    const { LANDMARK_CAUTION } = await import('../../src/miniature/landmarkShots.js');
    for (const caution of [TREES_BARE, TREES_IN_WAY, TREES_UNCHECKED, LANDMARK_CAUTION]) expect(DE_CAUTION[caution], caution).toBeTruthy();
    const card = deCard({ t: 0, body: 'sun', kind: 'tower', short: 'TV tower', stand: '840 m N', caution: TREES_IN_WAY }, null);
    expect(card.what).toBe('Sonne · 840\u00a0m N · Straßenbäume im Weg');
    expect(deCard({ t: 0, body: 'sun', kind: 'tower', short: 'TV tower', stand: '840 m N', caution: 'something new' }, null).what).toBe('Sonne · 840\u00a0m N · something new');
  });
  it('titles every kind of shot in German, and an unknown one not at all', () => {
    expect(deTitle('Sun behind the TV tower’s sphere')).toBe('Sonne hinter der Kugel des Fernsehturms');
    expect(deTitle('Ring of sun round the TV tower’s sphere')).toBe('Sonnenkranz um die Kugel des Fernsehturms');
    expect(deTitle('Moon at the edge of the TV tower’s sphere')).toBe('Mond am Rand der Kugel des Fernsehturms');
    expect(deTitle('Big moon behind the TV tower, 1.8× the sphere')).toBe('Großer Mond hinter dem Fernsehturm, 1,8-mal so groß wie die Kugel');
    expect(deTitle('Moonset behind the TV tower’s antenna')).toBe('Monduntergang hinter der Antenne des Fernsehturms');
    expect(deTitle('Moon behind the Siegessäule’s Viktoria')).toBe('Mond hinter der Viktoria auf der Siegessäule');
    expect(deTitle('Big sun behind the Brandenburger Tor’s quadriga, 1.3× the figure')).toBe('Große Sonne hinter der Quadriga auf dem Brandenburger Tor, 1,3-mal so groß wie die Figur');
    expect(deTitle('Sun down Karl-Marx-Allee')).toBe('Sonne in der Straßenflucht: Karl-Marx-Allee');
    expect(deTitle('Something new')).toBe('');
  });
  it('says where to stand the German way: decimal comma, O for east', () => {
    expect(deStand('5.3 km SE')).toBe('5,3\u00a0km SO');
    expect(deStand('640 m ENE')).toBe('640\u00a0m ONO');
    expect(deStand('1.2 km west')).toBe('1,2\u00a0km westlich');
    expect(deStand('on Karl-Marx-Allee')).toBeNull();
  });
  it('puts German words on a tower shot', () => {
    // 10 June 2027, 21:04 in Berlin (19:04 UTC).
    const t = Date.UTC(2027, 5, 10, 19, 4);
    const card = deCard({ t, body: 'sun', kind: 'tower', short: 'TV tower', stand: '5.3 km SE' }, { grade: 'good', word: 'Go', reason: 'clear light' }, { day: 'Morgen' });
    expect(card).toMatchObject({ word: 'Lohnt sich', reason: 'klare Sicht', name: 'Fernsehturm', what: 'Sonne · 5,3\u00a0km SO', time: '21:04' });
    expect(card.label).toBe('Morgen 21:04, Sonne – Fernsehturm. Lohnt sich, klare Sicht.');
    expect(deClock(t)).toBe('21:04');
  });
  it('says which kind of no forecast there is, and the street shot’s height', () => {
    const card = deCard({ t: 0, body: 'moon', kind: 'street', short: 'Karl-Marx-Allee' }, { grade: null, word: 'No forecast yet', reason: '' }, { altitudeDeg: 3.4 });
    expect(card).toMatchObject({ word: 'Noch keine Vorhersage', reason: '', name: 'Karl-Marx-Allee', what: 'Mond · 3° hoch' });
  });
  it('counts down in German', () => {
    expect(deCountdown(25 * 60_000, 0)).toBe('in 25 Min.');
    expect(deCountdown(200 * 60_000, 0)).toBe('in 3 Std. 20 Min.');
    expect(deCountdown(180 * 60_000, 0)).toBe('in 3 Std.');
    expect(deCountdown(26 * HOUR, 0)).toBe('in einem Tag');
    expect(deCountdown(50 * HOUR, 0)).toBe('in 2 Tagen');
  });
});

describe('the two home pages’ copy', () => {
  it('has the same parts in both languages, and the same example shots', () => {
    const shape = (value: unknown): unknown => (Array.isArray(value) ? value.map(shape) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map((k) => [k, shape((value as Record<string, unknown>)[k])])) : typeof value);
    expect(shape(COPY.de)).toEqual(shape(COPY.en));
    expect(COPY.de.shots.map((s) => [s.id, s.href])).toEqual(COPY.en.shots.map((s) => [s.id, s.href]));
  });
  it('keeps the numbers of every fact the same', () => {
    // Facts stay identical across the languages: every distance, lens and count in the English
    // is in the German too (German decimals with a comma).
    const numbers = (text: string) => (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.'));
    const all = (copy: typeof COPY.en) => JSON.stringify([copy.shots.map((s) => [s.text, s.where]), copy.features, copy.honest, copy.steps.map((s) => s.text)]);
    expect(new Set(numbers(all(COPY.de)))).toEqual(new Set(numbers(all(COPY.en))));
  });
});
