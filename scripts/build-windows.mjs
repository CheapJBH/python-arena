import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const stage = path.join(root, 'dist-windows');
const app = path.join(stage, 'app');

await rm(stage, { recursive: true, force: true });
await mkdir(app, { recursive: true });

const shared = {
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: ['@electric-sql/pglite'],
  banner: {
    js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);",
  },
  logLevel: 'warning',
};

await build({ ...shared, entryPoints: [path.join(root, 'apps/server/src/index.ts')], outfile: path.join(app, 'server.mjs') });
await build({ ...shared, entryPoints: [path.join(root, 'apps/server/scripts/migrate.ts')], outfile: path.join(app, 'migrate.mjs') });
await build({ ...shared, entryPoints: [path.join(root, 'apps/server/scripts/seed.ts')], outfile: path.join(app, 'seed.mjs') });

await cp(path.join(root, 'apps/web/dist'), path.join(app, 'web'), { recursive: true, dereference: true });
await cp(path.join(root, 'templates'), path.join(app, 'templates'), { recursive: true, dereference: true });
await cp(path.join(root, 'database'), path.join(app, 'database'), { recursive: true, dereference: true });
await cp(path.join(root, 'docs'), path.join(app, 'docs'), { recursive: true, dereference: true });
await cp(path.join(root, 'apps/worker/runner.py'), path.join(app, 'worker', 'runner.py'));

const pglite = path.join(root, 'node_modules/@electric-sql/pglite');
await cp(pglite, path.join(app, 'node_modules/@electric-sql/pglite'), { recursive: true, dereference: true });

const meta = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
await writeFile(path.join(stage, 'version.json'), JSON.stringify({ version: meta.version, builtAt: new Date().toISOString() }, null, 2));

console.log('staged to', app);
