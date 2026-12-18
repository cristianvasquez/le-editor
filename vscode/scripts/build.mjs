// pnpm build: bundles src/extension.ts to dist/extension.js and copies dist/server.cjs
// of le-language-server (see scripts/server.mjs) to dist/server.cjs.
// dist/third-party-notices.txt has the licenses of the packages in the two files.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { noticesOf } from './notices.mjs';
import { repository, serverFolder } from './server.mjs';

const server = join(serverFolder(), 'dist/server.cjs');
const serverNotices = join(serverFolder(), 'dist/third-party-notices.txt');
if (!existsSync(server) || !existsSync(serverNotices)) {
  console.error(`build: ${existsSync(server) ? serverNotices : server} is missing. Build it: pnpm --dir ${serverFolder()} build (or set LE_LANGUAGE_SERVER)`);
  process.exit(1);
}
// VS Code gives the module vscode.
const extension = await build({
  absWorkingDir: repository,
  metafile: true,
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.js',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  external: ['vscode'],
  logLevel: 'warning',
});
mkdirSync(join(repository, 'dist'), { recursive: true });
copyFileSync(server, join(repository, 'dist/server.cjs'));
const notices = `Packages in dist/extension.js\n\n${noticesOf(repository, extension.metafile)}\n\nPackages in dist/server.cjs\n\n${readFileSync(serverNotices, 'utf8')}`;
writeFileSync(join(repository, 'dist/third-party-notices.txt'), notices);
console.log(`build: dist/extension.js, dist/server.cjs from ${server}`);
