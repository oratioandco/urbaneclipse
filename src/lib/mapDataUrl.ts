declare const __MAP_DATA_PATHS__: Record<'viewshed' | 'streets', string>;

/** The build pairs each dataset with the URLs published for that snapshot. */
export function mapDataUrl(dataset: keyof typeof __MAP_DATA_PATHS__, name: string): string {
  return __MAP_DATA_PATHS__[dataset] + encodeURIComponent(name);
}
