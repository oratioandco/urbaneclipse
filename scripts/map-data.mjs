import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

/** Snapshot both datasets. Viewshed headers and everything they name share one address prefix. */
export function snapshotMapData(publicDir) {
  return ['viewshed', 'streets'].map((name) => {
    const source = new URL(`${name}/`, publicDir);
    const files = readdirSync(source).sort().map((file) => [file, readFileSync(new URL(file, source))]);
    const hash = createHash('sha256');
    for (const [file, bytes] of files) {
      hash.update(JSON.stringify([file, bytes.length]));
      hash.update(bytes);
    }
    const path = `/${name}/${hash.digest('hex').slice(0, 20)}/`;
    return { name, path, files };
  });
}

export function mapDataDefinitions(snapshot) {
  return { __MAP_DATA_PATHS__: JSON.stringify(Object.fromEntries(snapshot.map(({ name, path }) => [name, path]))) };
}

export function versionedMapData() {
  let snapshot;
  return {
    name: 'versioned-map-data',
    hooks: {
      'astro:config:setup': ({ config, updateConfig }) => {
        snapshot = snapshotMapData(config.publicDir);
        const assets = new Map(snapshot.flatMap(({ path, files }) => files.map(([file, bytes]) => [path + file, bytes])));
        updateConfig({
          vite: {
            define: mapDataDefinitions(snapshot),
            plugins: [{
              name: 'serve-versioned-map-data',
              configureServer(server) {
                server.middlewares.use((request, response, next) => {
                  const path = request.url?.split('?')[0];
                  const bytes = assets.get(path);
                  if (!bytes) return next();
                  response.setHeader('Content-Type', path.endsWith('.json') ? 'application/json' : 'application/octet-stream');
                  response.end(bytes);
                });
              },
            }],
          },
        });
      },
      'astro:build:done': ({ dir }) => {
        for (const { path, files } of snapshot) {
          const output = new URL(path.slice(1), dir);
          mkdirSync(output, { recursive: true });
          for (const [file, bytes] of files) writeFileSync(new URL(file, output), bytes);
        }
      },
    },
  };
}
