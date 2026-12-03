/** The map's taps on a phone (pointer.js): the nearest of overlapping boxes wins, marks first. */
import { describe, expect, it } from 'vitest';
import { tapAt } from '../../src/miniature/tapAt.js';

const label = (body: string, cx: number, cy: number) => ({ kind: 'path', label: true, body, x: cx - 30, y: cy - 18, w: 60, h: 36 });

describe('tapAt', () => {
  it('gives an hour label to the finger nearest its middle, not to the first in the list', () => {
    // The sun's 6 AM listed first, the moon's 7 AM 26 px below it: their boxes overlap.
    const taps = [label('sun', 100, 100), label('moon', 100, 126)];
    expect(tapAt(taps, 100, 118)?.body).toBe('moon');
    expect(tapAt(taps, 100, 108)?.body).toBe('sun');
  });
  it('puts marks before labels and labels before dots on a path', () => {
    const dot = { kind: 'path', body: 'sun', x: 90, y: 90, w: 18, h: 18 };
    const pill = { kind: 'pill', body: 'moon', x: 60, y: 80, w: 120, h: 40 };
    expect(tapAt([dot, label('moon', 120, 99)], 99, 99)?.label).toBe(true);
    expect(tapAt([dot, label('moon', 99, 99), pill], 99, 99)?.kind).toBe('pill');
    expect(tapAt([dot], 300, 300)).toBeUndefined();
  });
  it('gives a photo spot on the path (overlay.js `drawShotSpots`) before the hour label beside it and the path under it', () => {
    const spot = { kind: 'shotSpot', body: 'sun', x: 82, y: 82, w: 36, h: 36 };
    const dot = { kind: 'path', body: 'sun', x: 91, y: 91, w: 18, h: 18 };
    expect(tapAt([dot, label('sun', 112, 100), spot], 108, 100)?.kind).toBe('shotSpot');
  });
});
