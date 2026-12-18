// pnpm update-plugins [palette]
// Runs sync-grammar and builds server/, then syncs vscode/ and zed/,
// then runs "pnpm install-extension" in vscode/. Prints the files that the run changed. It does not commit.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
const run = (cwd, command, args, env = process.env) => {
  console.log(`\n> ${command} ${args.join(' ')}   (in ${cwd})`);
  try {
    execFileSync(command, args, { cwd, env, stdio: 'inherit' });
  } catch (error) {
    console.error(
      `update-plugins: "${command} ${args.join(' ')}" failed in ${cwd} (${error.status === null ? (error.signal ?? error.message) : `exit ${error.status}`}); the steps after it did not run`,
    );
    process.exit(1);
  }
};

const server = join(root, 'server');
const vscode = join(root, 'vscode');
const zed = join(root, 'zed');

/** The uncommitted files of a repository, with a hash of their content. */
function snapshot(dir) {
  const files = new Map();
  for (const line of git(dir, 'status', '--porcelain', '--untracked-files=all', '-z').split('\0')) {
    if (!line) continue;
    const path = line.slice(3);
    const file = join(dir, path);
    const exists = existsSync(file) && statSync(file).isFile();
    files.set(path, exists ? createHash('sha1').update(readFileSync(file)).digest('hex') : 'deleted');
  }
  return files;
}
const hasGit = existsSync(join(root, '.git'));
const before = hasGit ? snapshot(root) : new Map();

const palette = process.argv.slice(2);
const env = { ...process.env, LE_LANGUAGE_SERVER: server };
run(root, process.execPath, [join(root, 'scripts/sync-grammar.js'), ...palette]);
run(server, 'pnpm', ['build']);
run(vscode, process.execPath, ['scripts/sync.js'], env);
run(zed, process.execPath, ['scripts/sync.js'], env);
run(vscode, 'pnpm', ['install-extension'], env);

if (hasGit) {
  console.log('\nChanged by this run (not committed):');
  const now = snapshot(root);
  const paths = [...new Set([...before.keys(), ...now.keys()])]
    .filter((path) => before.get(path) !== now.get(path))
    .sort();
  if (paths.length === 0) console.log('  nothing');
  else for (const path of paths) console.log(`  ${path}`);
}
const { rev } = JSON.parse(readFileSync(join(server, 'grammar/source.json'), 'utf8'));
const { active } = JSON.parse(readFileSync(join(server, 'grammar/palettes.json'), 'utf8'));
console.log(`tree-sitter-le ${rev}, palette ${active}`);
