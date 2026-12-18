import { chmodSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { noticesOf } from '../../scripts/notices.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);

// dist/analysis.cjs proves that esbuild makes one CommonJS file for Node.js 22
// from the patched eyemind. dist/server.cjs is the language server: one file
// with all its dependencies, that runs without node_modules.
const common = {
  absWorkingDir: root,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: true,
  logLevel: 'warning',
};
await build({ ...common, entryPoints: ['src/analysis/index.ts'], outfile: 'dist/analysis.cjs' });
// The grammar and the highlight query are in the file too. It is the program "le-language-server" of package.json.
// Resolve web-tree-sitter via CJS require so the CommonJS bundle does not pull its ESM build (which breaks in CJS).
const webTreeSitterCjs = {
  name: 'web-tree-sitter-cjs',
  setup(b) {
    b.onResolve({ filter: /^web-tree-sitter$/ }, () => ({ path: require.resolve('web-tree-sitter') }));
  },
};

const server = await build({
  ...common,
  plugins: [webTreeSitterCjs],
  metafile: true,
  entryPoints: ['src/server/index.ts'],
  outfile: 'dist/server.cjs',
  loader: { '.wasm': 'binary', '.scm': 'text' },
  banner: { js: '#!/usr/bin/env node' },
});
chmodSync(join(root, 'dist/server.cjs'), 0o755);
writeFileSync(join(root, 'dist/third-party-notices.txt'), noticesOf(root, server.metafile));

// For the plugins: the grammar, its commit, and the colors of the token types.
copyFileSync(join(root, 'grammar/le.wasm'), join(root, 'dist/le.wasm'));
copyFileSync(join(root, 'grammar/source.json'), join(root, 'dist/source.json'));

const bundle = await build({
  ...common,
  entryPoints: ['src/highlight/colors.ts'],
  format: 'esm',
  sourcemap: false,
  write: false,
});
const { colorsOf } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);
const palettes = JSON.parse(readFileSync(join(root, 'grammar/palettes.json'), 'utf8'));
writeFileSync(join(root, 'dist/colors.json'), `${JSON.stringify(colorsOf(palettes, palettes.active), null, 2)}\n`);
