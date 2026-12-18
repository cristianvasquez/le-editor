// pnpm sync-grammar [palette]
// Copies the grammar, the highlight query and the palettes of tree-sitter-le to server/grammar/:
// le.wasm (built from the commit), highlights.scm, palettes.json and source.json {"rev"}.
// tree-sitter-le is ../tree-sitter-le, next to the main checkout of this repository.
// TREE_SITTER_LE gives another path; LE_SIBLINGS gives another folder of the siblings.
// TREE_SITTER gives the tree-sitter CLI. A palette name overrides "active" in the copy only.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();

function fail(message) {
  console.error(`sync-grammar: ${message}`);
  process.exit(1);
}

/** The folder that contains the sibling repositories: the parent of the main checkout, also from a git worktree. */
function siblingsFolder() {
  if (process.env.LE_SIBLINGS) return resolve(process.env.LE_SIBLINGS);
  const common = resolve(root, git(root, 'rev-parse', '--git-common-dir'));
  return dirname(dirname(common));
}

function treeSitterCli() {
  if (process.env.TREE_SITTER) return process.env.TREE_SITTER;
  try {
    execFileSync('tree-sitter', ['--version'], { stdio: 'ignore' });
    return 'tree-sitter';
  } catch {
    const mason = join(
      process.env.HOME ?? '',
      '.local/share/nvim/mason/packages/tree-sitter-cli/tree-sitter-linux-x64',
    );
    if (existsSync(mason)) return mason;
    fail('no tree-sitter CLI: put it on PATH or set TREE_SITTER');
  }
}

const source = resolve(process.env.TREE_SITTER_LE ?? join(siblingsFolder(), 'tree-sitter-le'));
if (!existsSync(join(source, 'grammar.js'))) fail(`${source} is not a checkout of tree-sitter-le`);
const changes = git(source, 'status', '--porcelain');
if (changes) fail(`${source} has uncommitted changes; commit them first:\n${changes}`);
const rev = git(source, 'rev-parse', 'HEAD');

const palettes = JSON.parse(git(source, 'show', `${rev}:palettes.json`));
const palette = process.argv[2];
if (palette) {
  if (!palettes.palettes[palette])
    fail(`no palette "${palette}"; the palettes are: ${Object.keys(palettes.palettes).join(', ')}`);
  palettes.active = palette;
}

// Build from a copy of the commit, not from the working tree.
const cli = treeSitterCli();
const work = mkdtempSync(join(tmpdir(), 'sync-grammar-'));
try {
  execFileSync('sh', ['-c', `git -C "$1" archive "$2" | tar -x -C "$3"`, 'sh', source, rev, work], {
    stdio: 'inherit',
  });
  const out = join(root, 'server/grammar');
  mkdirSync(out, { recursive: true });
  execFileSync(cli, ['build', '--wasm', '-o', join(out, 'le.wasm'), work], { cwd: work, stdio: 'inherit' });
  writeFileSync(join(out, 'highlights.scm'), readFileSync(join(work, 'queries/highlights.scm')));
  writeFileSync(join(out, 'palettes.json'), `${JSON.stringify(palettes, null, 2)}\n`);
  writeFileSync(join(out, 'source.json'), `${JSON.stringify({ rev }, null, 2)}\n`);
  console.log(`sync-grammar: server/grammar/ from ${source} at ${rev}, palette ${palettes.active}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
