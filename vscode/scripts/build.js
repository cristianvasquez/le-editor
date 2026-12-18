// pnpm build: bundles src/extension.ts to dist/extension.cjs and copies dist/server.cjs
// from ../server (or $LE_LANGUAGE_SERVER) to dist/server.cjs.
// dist/third-party-notices.txt has the licenses of the packages in the two files.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { noticesOf } from '../../scripts/notices.js';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const serverDir = process.env.LE_LANGUAGE_SERVER ? resolve(process.env.LE_LANGUAGE_SERVER) : resolve(root, '../server');
const server = join(serverDir, 'dist/server.cjs');
const serverNotices = join(serverDir, 'dist/third-party-notices.txt');

if (!existsSync(server) || !existsSync(serverNotices)) {
  console.error(
    `build: ${existsSync(server) ? serverNotices : server} is missing. Build it: pnpm --dir ${serverDir} build`,
  );
  process.exit(1);
}

// VS Code gives the module vscode.
const extension = await build({
  absWorkingDir: root,
  metafile: true,
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.cjs',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  external: ['vscode'],
  logLevel: 'warning',
});

mkdirSync(join(root, 'dist'), { recursive: true });
copyFileSync(server, join(root, 'dist/server.cjs'));
const notices = `Packages in dist/extension.cjs\n\n${noticesOf(root, extension.metafile)}\n\nPackages in dist/server.cjs\n\n${readFileSync(serverNotices, 'utf8')}`;
writeFileSync(join(root, 'dist/third-party-notices.txt'), notices);
console.log(`build: dist/extension.cjs, dist/server.cjs from ${server}`);
