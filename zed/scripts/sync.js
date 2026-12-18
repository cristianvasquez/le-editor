// node scripts/sync.js
// Copies the files of ../server/dist into this extension:
// languages/le/semantic_token_rules.json (from colors.json), the grammar rev in extension.toml (from source.json) and grammars/le.wasm.
// Then builds extension.wasm, which contains the path of server/dist/server.cjs.
// LE_LANGUAGE_SERVER gives another server path. A file is written only when its content changes.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

function fail(message) {
  console.error(`sync: ${message}`);
  process.exit(1);
}

function mainServerFolder() {
  try {
    const common = execFileSync('git', ['-C', root, 'rev-parse', '--git-common-dir'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return join(dirname(resolve(root, common)), 'server');
  } catch {
    return resolve(root, '../server');
  }
}

function serverFolder() {
  return process.env.LE_LANGUAGE_SERVER ? resolve(process.env.LE_LANGUAGE_SERVER) : resolve(root, '../server');
}

/** Writes the file only when its content changes. */
function update(file, content) {
  const path = join(root, file);
  const data = Buffer.from(content);
  if (existsSync(path) && readFileSync(path).equals(data)) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  console.log(`sync: wrote ${file}`);
}

const server = serverFolder();
const dist = join(server, 'dist');
for (const name of ['colors.json', 'source.json', 'le.wasm', 'server.cjs']) {
  if (!existsSync(join(dist, name))) fail(`${join(dist, name)} is missing; run pnpm build in ${server}`);
}

// Colors: one rule for each token type.
const colors = JSON.parse(readFileSync(join(dist, 'colors.json'), 'utf8'));
const rules = colors.map((c) => {
  const rule = { token_type: c.type };
  if (c.color) rule.foreground_color = c.color;
  if (c.background) rule.background_color = c.background;
  if (c.bold) rule.font_weight = 'bold';
  if (c.italic) rule.font_style = 'italic';
  return rule;
});
update('languages/le/semantic_token_rules.json', `${JSON.stringify(rules, null, 2)}\n`);

// Grammar: the rev in extension.toml and the wasm file.
const { rev } = JSON.parse(readFileSync(join(dist, 'source.json'), 'utf8'));
if (!/^[0-9a-f]{40}$/.test(rev ?? '')) fail(`no rev in ${join(dist, 'source.json')}`);
const toml = readFileSync(join(root, 'extension.toml'), 'utf8');
const pattern = /(\[grammars\.le\][^[]*?\nrev = ")[0-9a-f]*(")/;
if (!pattern.test(toml)) fail('extension.toml has no rev in [grammars.le]');
update('extension.toml', toml.replace(pattern, `$1${rev}$2`));
update('grammars/le.wasm', readFileSync(join(dist, 'le.wasm')));

// Extension: cargo builds only what changed. LE_SERVER_PATH puts the path of the server in the extension.
// A git worktree can disappear, thus the server of the main checkout comes first.
const main = join(mainServerFolder(), 'dist/server.cjs');
const env = { ...process.env, LE_SERVER_PATH: existsSync(main) ? main : join(dist, 'server.cjs') };
execFileSync('cargo', ['build', '--release', '--target', 'wasm32-wasip2'], { cwd: root, stdio: 'inherit', env });
update('extension.wasm', readFileSync(join(root, 'target/wasm32-wasip2/release/le.wasm')));
console.log(`sync: from ${server}, grammar rev ${rev}`);
