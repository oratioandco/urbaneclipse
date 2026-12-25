/**
 * A place's best dates as a calendar file (src/miniature/calendarFile.js, issue #31).
 *
 * INDEPENDENT CHECK of the times: the UTC instants are worked out by hand from the EU rule
 * (summer time from 28 March to 31 October 2027, 01:00 UTC; Berlin is UTC+1 in winter, UTC+2 in
 * summer), not with the code under test. The shots are made up.
 */
import { describe, expect, it } from 'vitest';
import { calendar, icsFold, shotEvents, shotLink } from '../../src/miniature/calendarFile.js';
import { asShot, highlights, restOfRun } from '../../src/miniature/fromHere.js';
import { UNCERTAIN, shotVerdict } from '../../src/miniature/verdict.js';
import { berlinDayStart } from '../../src/miniature/berlinClock.js';

const spot = { lat: 52.511101, lon: 13.4991829, place: 'Lichtenberger Brücke, 6.2 km E of the TV tower', lens: 400, cam: 'ff', base: 'https://example.org/plan/' };
const shotAt = (t: number, more = {}) =>
  asShot({ t, until: t + 120_000, body: 'moon', kind: 'tower', target: 'fernsehturm', state: 'hidden', what: 'Moon behind the sphere', distanceM: 6200, altDeg: 1.8, view: { heading: 280.14, pitch: 1.8, t: t + 5000 }, ...more } as never);
const NOW = Date.UTC(2026, 11, 24, 12, 0);
const events = (t: number, now = NOW) => shotEvents(shotAt(t), spot as never, now) as Array<Record<string, string & number>>;

describe('a shot in the calendar', () => {
  it('starts 20 minutes early, and its weather check stands three days before at 18:00 in Berlin', () => {
    // Sunday 21 February 2027, 06:58 in Berlin is 05:58 UTC; Thursday 18 February, 18:00 is 17:00 UTC.
    const [check, shot] = events(Date.UTC(2027, 1, 21, 5, 58));
    expect(shot.start).toBe(Date.UTC(2027, 1, 21, 5, 38, 5));
    expect(shot.alarm).toBe('-PT1H');
    expect(check.start).toBe(Date.UTC(2027, 1, 18, 17, 0));
    expect(check.summary).toMatch(/^Check the weather: .*moon/i);
    expect(check.url).toBe(shot.url);
  });

  it('keeps 18:00 on the wall clock when the clocks change in between', () => {
    // 29 March (summer time): the check on 26 March is still winter time, 17:00 UTC.
    expect(events(Date.UTC(2027, 2, 29, 17, 30))[0].start).toBe(Date.UTC(2027, 2, 26, 17, 0));
    // 2 November (winter time): the check on 30 October is still summer time, 16:00 UTC.
    expect(events(Date.UTC(2027, 10, 2, 5, 0))[0].start).toBe(Date.UTC(2027, 9, 30, 16, 0));
  });

  it('counts the days on Berlin’s calendar: 00:24 there is still the day before in UTC', () => {
    // 14 May 2027, 00:24 in Berlin = 13 May, 22:24 UTC: the check is on 11 May, 16:00 UTC.
    expect(events(Date.UTC(2027, 4, 13, 22, 24))[0].start).toBe(Date.UTC(2027, 4, 11, 16, 0));
  });

  it('has no weather check once its time is past', () => {
    const t = Date.UTC(2026, 11, 26, 10, 0);
    expect(events(t)).toHaveLength(1);
  });

  it('gives the same ids when the search is run again and falls some seconds apart, and different ones for another place', () => {
    const t = Date.UTC(2027, 1, 21, 5, 58);
    const ids = (list: Array<Record<string, unknown>>) => list.map((e) => e.uid);
    expect(ids(events(t + 9000))).toEqual(ids(events(t)));
    expect(new Set(ids(events(t))).size).toBe(2);
    expect(ids(shotEvents(shotAt(t), { ...spot, lat: 52.5125 } as never, NOW))).not.toEqual(ids(events(t)));
  });

  it('links to the shot at its own minute, on Berlin’s clock', () => {
    const q = new URL(shotLink(shotAt(Date.UTC(2027, 2, 29, 17, 30)), spot as never)).searchParams;
    // 17:30:05 UTC is 19:30:05 in Berlin: 1170 minutes and a twelfth.
    expect([q.get('date'), q.get('time'), q.get('at'), q.get('look'), q.get('lens'), q.get('shot'), q.get('here')]).toEqual(['2027-03-29', '1170.083', '52.511101,13.499183', '280.1,1.8', '400', 'sphere-moon', 'year']);
  });
});

describe('the file', () => {
  const text = calendar(events(Date.UTC(2027, 1, 21, 5, 58)) as never, NOW) as string;
  it('holds both entries, in lines of 75 octets at most', () => {
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(text.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
    for (const line of text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
  it('escapes commas, and unfolds to what went in', () => {
    const flat = text.replace(/\r\n /g, '');
    expect(flat).toContain('LOCATION:Lichtenberger Brücke\\, 6.2 km E of the TV tower (52.511101\\, 13.499183)');
    expect(flat).toContain('DTSTART:20270218T170000Z');
    const long = 'ü'.repeat(200);
    expect((icsFold(long) as string).replace(/\r\n /g, '')).toBe(long);
  });
});

describe('which dates go in', () => {
  const DAY = 86_400_000;
  // A week of evening suns, as the bridge has in April, and two moons.
  const sun = Array.from({ length: 7 }, (_, i) => shotAt(Date.UTC(2027, 3, 6, 17, 35) + i * DAY, { body: 'sun' }));
  const moons = [shotAt(Date.UTC(2027, 1, 21, 5, 58)), shotAt(Date.UTC(2027, 10, 11, 2, 45))];
  it('one of a run, whose entry names its other days', () => {
    const all = [...sun, ...moons];
    const picked = highlights(all, NOW, { max: Infinity }) as typeof sun;
    expect(picked.filter((s) => s.body === 'sun')).toHaveLength(1);
    expect(picked).toHaveLength(3);
    const one = picked.find((s) => s.body === 'sun')!;
    const rest = restOfRun(all, one) as typeof sun;
    expect(rest).toHaveLength(6);
    const [, entry] = shotEvents(one, spot as never, NOW, rest) as Array<{ description: string }>;
    expect(entry.description).toContain('It also comes on ');
    expect(restOfRun(all, moons[0])).toEqual([]);
  });
});

describe('a verdict more than three days ahead', () => {
  const day = { berlin: { low: Array(24).fill(0), mid: Array(24).fill(0), high: Array(24).fill(0) }, rain: { prob: Array(24).fill(0) }, vis: Array(24).fill(24_000), rise: null, set: null };
  const from = berlinDayStart('2027-06-10');
  const t = from + 13 * 3_600_000;
  const at = (now: number | null) => shotVerdict(day as never, from, t, { now } as never) as { uncertain?: boolean; label: string; grade: string };
  it('says that it is uncertain, and nearer does not', () => {
    expect(at(t - 5 * 86_400_000)).toMatchObject({ grade: 'good', uncertain: true });
    expect(at(t - 5 * 86_400_000).label).toContain(UNCERTAIN);
    expect(at(t - 2 * 86_400_000).uncertain).toBeUndefined();
    expect(at(t + 86_400_000).grade).toBe('past');
  });
});
