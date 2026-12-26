import type { AstroIntegration } from 'astro';

interface MapDataSnapshot {
  name: 'viewshed' | 'streets';
  path: string;
  files: [string, Uint8Array][];
}

export function snapshotMapData(publicDir: URL): MapDataSnapshot[];
export function mapDataDefinitions(snapshot: MapDataSnapshot[]): Record<string, string>;
export function versionedMapData(): AstroIntegration;
