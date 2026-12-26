import { defineConfig } from 'vitest/config';
import { mapDataDefinitions, snapshotMapData } from './scripts/map-data.mjs';

export default defineConfig({
  define: mapDataDefinitions(snapshotMapData(new URL('./public/', import.meta.url))),
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
