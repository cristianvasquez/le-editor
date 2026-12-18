import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { afterAll, describe, expect, it } from 'vitest';
import { fixture, readFile } from './helpers';

const root = resolve(import.meta.dirname, '..');
const out = mkdtempSync(join(tmpdir(), 'vscode-le-'));
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe('the build', () => {
  it('bundles the analysis with the patched eyemind to one CommonJS file for Node.js 22', async () => {
    const outfile = join(out, 'analysis.cjs');
    await build({
      absWorkingDir: root,
      entryPoints: ['src/analysis/index.ts'],
      outfile,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      logLevel: 'silent',
    });
    expect(readdirSync(out)).toEqual(['analysis.cjs']);
    const bundled = createRequire(outfile)(outfile) as typeof import('../src/analysis');
    const path = fixture('eu-council-voting-en.le');
    const analysis = bundled.analyze([{ path, text: readFile(path) }], readFile);
    expect(analysis.matches.filter((m) => m.template)).toHaveLength(19);
  });

  it('src/analysis imports neither vscode nor vscode-languageserver', () => {
    const dir = join(root, 'src/analysis');
    for (const name of readdirSync(dir)) expect(readFileSync(join(dir, name), 'utf8')).not.toMatch(/from 'vscode/);
  });
});
