// Issue #45: the home page must not promise accuracy "to the second" (docs/product/BRAND.md).
// The slider's 5-second steps stay as a description of the control, not of the prediction.
import { describe, expect, it } from 'vitest';
import { COPY } from '../../src/home/copy';

describe('home page copy makes no to-the-second claim', () => {
  for (const lang of ['en', 'de'] as const) {
    it(lang, () => {
      const text = JSON.stringify(COPY[lang]);
      expect(text).not.toMatch(/to the second|auf die sekunde|sekundengenau/i);
    });
  }
  it('still describes the slider steps', () => {
    expect(JSON.stringify(COPY.en)).toMatch(/5-second steps/);
    expect(JSON.stringify(COPY.de)).toMatch(/5-Sekunden-Schritten/);
  });
});
