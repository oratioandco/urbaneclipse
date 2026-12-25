import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// A bracketed note to the operator ("[… vom Betreiber zu prüfen]") must never reach a page
// that visitors read. Fails on any file under src/pages/ that still has one.
const NOTE = /\[[^\]\n]*(prüfen|ergänzen|TODO|TBD|FIXME)[^\]\n]*\]/i;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

describe('pages carry no open placeholder notes', () => {
  it('detects a note', () => {
    expect(NOTE.test('x [Speicherdauer vom Betreiber zu prüfen]')).toBe(true);
    expect(NOTE.test('x [E-Mail-Anbieter vom Betreiber zu ergänzen]')).toBe(true);
    expect(NOTE.test('const a = [1, 2]; arr[i]')).toBe(false);
  });
  it('src/pages has none', () => {
    const bad = files('src/pages').filter((f) => NOTE.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
});
