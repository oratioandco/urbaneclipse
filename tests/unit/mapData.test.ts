import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, expect, it, vi } from 'vitest';
import { snapshotMapData } from '../../scripts/map-data.mjs';
import { berlinDayStart } from '../../src/miniature/berlinClock.js';
import { dayShots } from '../../src/miniature/dayShots.js';
import { mapDataUrl } from '../../src/lib/mapDataUrl';
import { loadViewshed, sampleViewshed, VIEW_WATER } from '../../src/lib/viewshed';

const publicDir = new URL('../../public/', import.meta.url);

afterEach(() => vi.unstubAllGlobals());

it('changes the shared viewshed address if any member changes and leaves streets cacheable', () => {
  const temp = mkdtempSync(join(tmpdir(), 'map-data-'));
  const root = pathToFileURL(temp + '/');
  try {
    mkdirSync(new URL('viewshed/', root));
    mkdirSync(new URL('streets/', root));
    writeFileSync(new URL('viewshed/tower.json', root), '{"water":"water.bin"}');
    writeFileSync(new URL('viewshed/water.bin', root), Buffer.of(0));
    writeFileSync(new URL('streets/places.json', root), '[]');
    const before = snapshotMapData(root);
    expect(snapshotMapData(root).map(({ path }) => path)).toEqual(before.map(({ path }) => path));
    writeFileSync(new URL('viewshed/water.bin', root), Buffer.of(1));
    const after = snapshotMapData(root);
    expect(after[0].path).not.toBe(before[0].path);
    expect(after[1].path).toBe(before[1].path);
    expect(before[0].files.find(([name]) => name === 'water.bin')?.[1]).toEqual(Buffer.of(0));
    writeFileSync(new URL('streets/places.json', root), '[1]');
    expect(snapshotMapData(root)[1].path).not.toBe(after[1].path);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

it('routes page data fetches through content-addressed paths', () => {
  for (const { name, path, files } of snapshotMapData(publicDir)) {
    expect(path).toMatch(new RegExp(`^/${name}/[a-f0-9]{20}/$`));
    for (const [file] of files) expect(mapDataUrl(name, file)).toBe(path + file);
  }
  const src = new URL('../../src/', import.meta.url);
  for (const file of readdirSync(src, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || !/\.(?:[jt]sx?|astro)$/.test(file.name)) continue;
    const source = readFileSync(join(file.parentPath, file.name), 'utf8');
    expect(source, file.name).not.toMatch(/fetch\s*\(\s*['"`]\/(?:viewshed|streets)\//);
  }
});

it('rejects a missing water mask and retries the same snapshot with the mask', async () => {
  const viewshed = snapshotMapData(publicDir).find(({ name }) => name === 'viewshed')!;
  const { path, files } = viewshed;
  const responses = new Map(files);
  let failWater = true;
  const fetchData = vi.fn(async (url: string) => {
    expect(url.startsWith(path)).toBe(true);
    const name = url.slice(path.length);
    const bytes = responses.get(name);
    return !bytes || (name === 'water.bin' && failWater)
      ? new Response(null, { status: 404 })
      : new Response(new Uint8Array(bytes));
  });
  vi.stubGlobal('fetch', fetchData);
  const failed = loadViewshed();
  await expect(failed).rejects.toThrow('HTTP 404');
  const from = berlinDayStart('2027-01-20');
  expect(dayShots(from, { shed: await failed.catch(() => null) })).toEqual([]);
  failWater = false;
  const view = await loadViewshed();
  // The January 20 antenna spot in the Spree from issue #38's old/new data comparison.
  expect(dayShots(from, { shed: view }).some((row) => row.where === 'antenna')).toBe(true);
  expect(sampleViewshed(view, 52.49860, 13.45251)).toBe(VIEW_WATER);
  for (const name of ['fernsehturm.json', 'fernsehturm.bin', 'water.bin', 'fernsehturm-scene.json', 'trees-in-the-way.json']) {
    expect(fetchData).toHaveBeenCalledWith(path + name);
  }
});
