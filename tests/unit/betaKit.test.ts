// What the user test of 23 December 2026 asked for (docs/beta/FINDINGS.md, issue #4).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COPY } from '../../src/home/copy';
import { CONTACT_EMAIL } from '../../src/lib/contact';
import { missingBridgeAt, missingBridgeSearch } from '../../src/miniature/bridgesMissing.js';
import { awayFromBerlin } from '../../src/miniature/time.js';

describe('the feedback link', () => {
  it('is on the home page in both languages and in the planner’s introduction', () => {
    const home = readFileSync('src/home/HomePage.astro', 'utf8');
    const plan = readFileSync('src/pages/plan.astro', 'utf8');
    expect(home).toContain('mailto:${CONTACT_EMAIL}');
    expect(plan).toContain('mailto:${CONTACT_EMAIL}');
    expect(CONTACT_EMAIL).toMatch(/^\S+@\S+\.\S+$/);
    for (const copy of [COPY.en, COPY.de]) expect(copy.feedback && copy.feedbackSubject).toBeTruthy();
  });
});

describe('Berlin time', () => {
  const winter = Date.UTC(2027, 1, 20, 5, 25);
  it('is said to a viewer whose clock shows another time, and only then', () => {
    expect(awayFromBerlin(winter, 'America/New_York')).toBe(true);
    expect(awayFromBerlin(winter, 'Europe/London')).toBe(true);
    expect(awayFromBerlin(winter, 'Europe/Berlin')).toBe(false);
    expect(awayFromBerlin(winter, 'Europe/Vienna')).toBe(false);
  });
  it('tells two zones apart only on the days they differ', () => {
    // Tunis keeps UTC+1 all year: Berlin's time in winter, an hour behind it in summer.
    expect(awayFromBerlin(winter, 'Africa/Tunis')).toBe(false);
    expect(awayFromBerlin(Date.UTC(2027, 5, 10), 'Africa/Tunis')).toBe(true);
  });
  it('is on the home page and in the calendar entry', () => {
    expect(COPY.en.next.foot).toContain('Berlin time');
    expect(COPY.de.next.foot).toContain('Uhrzeiten gelten für Berlin');
    expect(readFileSync('src/miniature/share.js', 'utf8')).toContain('at ${formatClock(t)} Berlin time');
  });
});

describe('a bridge the model lacks', () => {
  it('keeps its warning beside the year’s answer', () => {
    const bridge = missingBridgeAt(52.5017, 13.4457);
    expect(bridge?.name).toBe('Oberbaumbrücke');
    expect(missingBridgeSearch(bridge)).toMatch(/not the answer for the Oberbaumbrücke/);
  });
});

describe('what the home page says about trees', () => {
  it('fits the shots, which do name a tree in the way', () => {
    for (const copy of [COPY.en, COPY.de]) {
      const said = JSON.stringify([copy.next.foot, copy.honest]);
      expect(said).not.toMatch(/trees are not\b|not checked|Bäume nicht|nicht geprüft/);
    }
  });
});
