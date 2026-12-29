import { afterEach, describe, expect, it, vi } from 'vitest';
import { camera, commonFocals, FORMATS, fovForLens, setFormat, snapSliderFocal } from '../../src/miniature/eye.js';

const fullFrame = FORMATS.find((format) => format.id === 'ff')!;

afterEach(() => {
  camera.format = fullFrame;
  vi.unstubAllGlobals();
});

describe('planner camera format', () => {
  it('keeps 400 mm on APS-C and gives the tighter framing for its sensor', () => {
    vi.stubGlobal('innerWidth', 390);
    vi.stubGlobal('innerHeight', 844);
    const state = { lens: 400 };
    const fullFrameFov = fovForLens(state.lens);

    expect(setFormat(state, 'apsc', () => {})).toBe(false);
    expect(state.lens).toBe(400);
    const apscFov = fovForLens(state.lens);
    const magnification = Math.tan(fullFrameFov * Math.PI / 360) / Math.tan(apscFov * Math.PI / 360);
    expect(magnification).toBeCloseTo(36 / 23.6, 8);
    expect(magnification).toBeCloseTo(1.5, 1);

    setFormat(state, 'ff', () => {});
    expect(state.lens).toBe(400);
    expect(fovForLens(state.lens)).toBeCloseTo(fullFrameFov);
  });

  it.each([[800, 600], [8, 12]])('reports a clamp from %i mm to %i mm', (requested, applied) => {
    const state = { lens: requested };
    const [from, to] = requested > applied ? ['ff', 'apsc'] : ['apsc', 'ff'];
    camera.format = FORMATS.find((format) => format.id === from)!;
    expect(setFormat(state, to, () => expect(state.lens).toBe(applied))).toBe(true);
    expect(state.lens).toBe(applied);
  });

  it('continues to choose the nearest fixed lens by framing', () => {
    const state = { lens: 50 };
    setFormat(state, 'phone', () => {});
    expect(state.lens).toBe(48);
    setFormat(state, 'apsc', () => {});
    expect(state.lens).toBeCloseTo(48 * 23.6 / 36);
  });
});

describe('planner lens slider', () => {
  const EXACT = [85, 100, 135, 200, 300, 400, 600];
  const REACHABLE = [70, 85, 90, 100, 105, 135, 150, 180, 200, 210, 250, 280, 300, 400, 420, 500, 560, 600];

  it.each(EXACT)('snaps nearby slider values to %i mm', (focal) => {
    expect(snapSliderFocal(focal * 0.97, 12, 800)).toBe(focal);
    expect(snapSliderFocal(focal * 1.02, 12, 800)).toBe(focal);
  });

  it('keeps other values and skips marks outside the supported range', () => {
    expect(snapSliderFocal(350, 12, 800)).toBe(350);
    expect(snapSliderFocal(470, 20, 500)).toBe(470);
    expect(snapSliderFocal(395, 7, 400)).toBe(400);
    expect(snapSliderFocal(595, 8, 600)).toBe(600);
    expect(snapSliderFocal(500, 20, 500)).toBe(500);
    expect(snapSliderFocal(595, 12, 595)).toBe(595);
  });

  // The slider has 1001 positions (0 to 1000) on a log scale, as in eyeLevel.js.
  const positions = (min: number, max: number) =>
    Array.from({ length: 1001 }, (_, i) => snapSliderFocal(min * (max / min) ** (i / 1000), min, max));

  it.each([['full frame', 12, 800], ['APS-C', 8, 600]])('reaches every common lens on %s', (_name, min, max) => {
    const values = positions(min, max);
    for (const focal of REACHABLE) {
      const nearest = values.reduce((b, v) => (Math.abs(v - focal) < Math.abs(b - focal) ? v : b));
      expect(Math.abs(nearest / focal - 1), `${focal} mm`).toBeLessThanOrEqual(0.01);
    }
    for (const focal of EXACT) expect(values, `${focal} mm exactly`).toContain(focal);
  });

  it.each([['full frame', 12, 800], ['APS-C', 8, 600]])('lets arrow keys walk the whole range on %s', (_name, min, max) => {
    const values = positions(min, max);
    // Never moves the wrong way, and a snap stop spans at most its +-5 % zone (about 24 positions).
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
    let run = 1;
    for (let i = 1; i < values.length; i++) {
      run = values[i] === values[i - 1] ? run + 1 : 1;
      expect(run).toBeLessThanOrEqual(26);
    }
    expect(values[0]).toBe(min);
    expect(values[1000]).toBeCloseTo(max, 6);
  });

  it('offers a button for every common lens in the camera range', () => {
    expect(commonFocals(8, 600)).toEqual([85, 90, 100, 105, 135, 200, 210, 280, 300, 400, 420, 600]);
    expect(commonFocals(7, 400)).toEqual([85, 90, 100, 105, 135, 200, 210, 280, 300, 400]);
    // Each button sets its exact lens, so 400 and 420 mm are one tap on a phone.
    for (const mm of commonFocals(12, 800)) expect(snapSliderFocal(mm, 12, 800)).toBe(mm);
  });
});
