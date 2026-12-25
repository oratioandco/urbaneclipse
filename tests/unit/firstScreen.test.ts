// The home page's first screen on a cloudy day (issue #25): what it is, who makes it, what it
// costs, and the next date that could work. In the browser: scripts/usertest/firstscreen.mjs.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AHEAD_DAYS, dayAhead, lookAhead } from '../../src/home/grid.js';
import { COPY } from '../../src/home/copy';
import { PRESS_PHONE, telHref } from '../../src/lib/contact';
import { wallToInstant } from '../../src/miniature/berlinClock.js';

const HOUR = 3_600_000;
// Thursday 24 December 2026, 10:00 in Berlin.
const now = wallToInstant('2026-12-24', 600);
type Day = { i: number; date: string; from: number };
const shotsOf = (day: Day) => [{ t: day.from + 9 * HOUR, body: 'sun', kind: 'street', title: day.date, short: 'x', score: 1 }];
const grades = { clear: 'good', mixed: 'fair', grey: 'poor' } as Record<string, string>;
const rateOf = (_: Day, forecast: string) => () => ({ grade: grades[forecast] ?? null, word: '', reason: '' });
const search = (forecast: (i: number) => string | null, shots: (day: Day) => unknown[] = shotsOf) => {
  const asked: number[] = [];
  return lookAhead({ now, shotsOf: shots, rateOf, forecastOf: async (day: Day) => (asked.push(day.i), forecast(day.i)) } as never).then((found: any) => ({ ...found, asked }));
};

describe('the next chance after three days with nothing', () => {
  it('is the first later day with a Go or a Maybe, and the search stops there', async () => {
    const found = await search((i) => (i === 6 ? 'mixed' : i > 6 ? 'clear' : 'grey'));
    // 24 December + 6 days.
    expect(found).toMatchObject({ status: 'found', day: { date: '2026-12-30' }, rated: { verdict: { grade: 'fair' } } });
    expect(found.asked).toEqual([3, 4, 5, 6]);
  });
  it('is the first day past the forecast, without a verdict, when all 16 are grey', async () => {
    const found = await search((i) => (i < 16 ? 'grey' : 'none'));
    expect(found).toMatchObject({ status: 'found', day: { date: '2027-01-09' }, rated: { verdict: { grade: null } } });
  });
  it('is not claimed when a forecast on the way did not load', async () => {
    const found = await search((i) => (i === 5 ? null : i > 5 ? 'clear' : 'grey'));
    expect(found.status).toBe('failed');
    expect(found.rated).toBeUndefined();
    expect(found.asked).toEqual([3, 4, 5]);
  });
  it('passes over days where nothing lines up, and ends', async () => {
    expect(await search(() => 'clear', (day) => (day.i < 8 ? [] : shotsOf(day)))).toMatchObject({ status: 'found', day: { i: 8 } });
    const none = await search(() => 'none', () => []);
    expect(none.status).toBe('none');
    expect(none.asked).toHaveLength(AHEAD_DAYS - 3);
  });
  it('is named by its date, and keeps the length of a day when the clocks change', () => {
    expect(dayAhead(now, 5).name).toBe('Tue 29 Dec');
    expect(dayAhead(now, 5, 'de').name).toBe('Di., 29. Dez.');
    // 28 March 2027, four days on: 23 hours.
    const spring = dayAhead(wallToInstant('2027-03-24', 600), 4);
    expect([spring.date, (spring.to - spring.from) / HOUR]).toEqual(['2027-03-28', 23]);
  });
});

describe('what the first screen says', () => {
  const page = readFileSync('src/home/HomePage.astro', 'utf8');
  it('stands above the live list, in both languages', () => {
    expect(page.indexOf('{t.about.what}')).toBeGreaterThan(0);
    expect(page.indexOf('{t.about.what}')).toBeLessThan(page.indexOf('data-list'));
    expect(COPY.en.about.free).toBe('Free to use, no sign-up.');
    expect(COPY.de.about.free).toBe('Kostenlos und ohne Anmeldung.');
  });
  it('promises no photograph: the clips are drawn, and trees are only partly checked', () => {
    for (const copy of [COPY.en, COPY.de]) {
      expect(JSON.stringify(copy)).not.toMatch(/is what you get|what the photo would show|So sähe das Foto|ist auch auf dem Foto/);
    }
  });
  it('shows the press landline only when there is one, with its country code', () => {
    expect(PRESS_PHONE).toMatch(/^$|^\+\d[\d ]{6,}$/);
    expect(PRESS_PHONE).toBe('+49 30 92350227');
    expect(telHref(PRESS_PHONE)).toBe('tel:+493092350227');
    expect(page).toContain('{PRESS_PHONE && ');
    // 030 23125 000 to 999 is the range the Bundesnetzagentur keeps for made-up Berlin numbers.
    expect(telHref('+49 30 23125 000')).toBe('tel:+493023125000');
  });
});
