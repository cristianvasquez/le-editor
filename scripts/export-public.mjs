// node scripts/export-public.mjs [folder]
// Writes the public copies of tree-sitter-le and le-editor to a folder
// (default: ../public, next to the main checkout). Each copy is a git repository with its own history:
// the first run makes one commit, and each later run adds one commit when the files changed.
// It exports HEAD of each repository, without the private lines. It does not push. This script is not in the copies.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const git = (folder, ...args) => execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const siblings = dirname(dirname(resolve(root, git(root, 'rev-parse', '--git-common-dir'))));
const out = resolve(process.argv[2] ?? join(siblings, 'public'));
const identity = ['-c', 'user.name=Cristian Vasquez', '-c', 'user.email=cristianvasquez@users.noreply.github.com'];
const names = ['tree-sitter-le', 'le-editor'];
const PRIVATE = 'res\\.internal|/home/[a-z]|nas\\.local|gitea|roborev|kata|@gmail';

function fail(message) {
  console.error(`export-public: ${message}`);
  process.exit(1);
}

function edit(file, change) {
  const before = readFileSync(file, 'utf8');
  const after = change(before);
  if (after === before) fail(`${file}: the expected text is missing`);
  writeFileSync(file, after);
}

// Check all repositories before the first change.
for (const name of names) {
  if (git(join(siblings, name), 'status', '--porcelain')) fail(`${name} has uncommitted changes; commit them first`);
  const copy = join(out, name);
  if (existsSync(copy) && (!existsSync(join(copy, '.git')) || git(copy, 'status', '--porcelain'))) {
    fail(`${copy} is not a clean git repository`);
  }
}
// The public commit of the grammar replaces the private one, thus the grammar files must be the same.
const grammar = join(siblings, 'tree-sitter-le');
const { rev } = JSON.parse(readFileSync(join(root, 'server/grammar/source.json'), 'utf8'));
const changed = git(grammar, 'diff', '--name-only', rev, 'HEAD', '--', 'src', 'grammar.js', 'queries', 'palettes.json');
if (changed) fail(`the grammar changed after ${rev}; run pnpm update-plugins and commit first:\n${changed}`);

let publicRev;
for (const name of names) {
  const source = join(siblings, name);
  const copy = join(out, name);
  if (!existsSync(copy)) {
    mkdirSync(copy, { recursive: true });
    git(copy, 'init', '-q', '-b', 'main');
  }
  if (git(copy, 'ls-files')) git(copy, 'rm', '-rq', '.');
  const archive = execFileSync('git', ['-C', source, 'archive', 'HEAD'], { maxBuffer: 1 << 28 });
  execFileSync('tar', ['-x', '-C', copy], { input: archive });

  edit(join(copy, 'readme.md'), (text) =>
    text
      .replace(/^---\n[\s\S]*?\n---\n+/, '')
      .replace(/^# \[([^\]]+)\]\(https:\/\/res\.internal\/repo\/[^)]+\)/m, '# $1'),
  );
  edit(join(copy, '.gitignore'), (text) => text.replace(/^.*(roborev|kata).*\n?/gm, ''));
  for (const file of ['.kata.toml', 'scripts/export-public.mjs']) rmSync(join(copy, file), { force: true });
  if (name === 'le-editor') {
    edit(join(copy, 'server/grammar/source.json'), (text) => text.replace(rev, publicRev));
    edit(join(copy, 'zed/extension.toml'), (text) => text.replace(rev, publicRev));
  }

  git(copy, 'add', '-A');
  let found = '';
  try {
    found = git(copy, 'grep', '--cached', '-nIE', PRIVATE);
  } catch {
    // git grep gives exit code 1 when it finds nothing.
  }
  if (found) fail(`${copy} has private text:\n${found}`);
  const isNew = !git(copy, 'for-each-ref', 'refs/heads');
  if (isNew || git(copy, 'diff', '--cached', '--name-only')) {
    const versionFile = name === 'le-editor' ? join(copy, 'server/package.json') : join(copy, 'package.json');
    const { version } = JSON.parse(readFileSync(versionFile, 'utf8'));
    git(copy, ...identity, 'commit', '-q', '-m', isNew ? `${name} ${version}` : `Update ${name} ${version}`);
  }
  const head = git(copy, 'rev-parse', 'HEAD');
  if (name === 'tree-sitter-le') publicRev = head;
  console.log(`export-public: ${copy} ${head.slice(0, 7)}`);
}
