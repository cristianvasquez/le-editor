// `pnpm smoke` (not part of `pnpm verify`): starts VS Code headless with this extension
// (--extensionDevelopmentPath) and runs tests/smoke/suite.ts in it (--extensionTestsPath).
// - VS Code: $LE_VSCODE, else /usr/share/code/code (the Electron program, not the `code` script).
// - New temporary folders for the user data, the extensions and the workspace (a copy of
//   tests/fixtures, plus cases/two-errors.le). They are removed at the end.
// - Headless: --ozone-platform=headless, and no DISPLAY or WAYLAND_DISPLAY in the environment.
// - VS Code starts in a new process group. At the end the script stops that group only.
// Exit code 0 when all checks pass, else 1.
import { spawn } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const DEADLINE = 120_000;
const repository = fileURLToPath(new URL('..', import.meta.url));
const executable = process.env.LE_VSCODE ?? '/usr/share/code/code';
if (!existsSync(executable)) {
  console.error(`smoke: VS Code is not at ${executable}; set LE_VSCODE`);
  process.exit(1);
}
if (!existsSync(join(repository, 'dist/extension.cjs')) || !existsSync(join(repository, 'dist/server.cjs'))) {
  console.error('smoke: dist/extension.cjs or dist/server.cjs is missing; run pnpm build');
  process.exit(1);
}

const temp = mkdtempSync(join(tmpdir(), 'vscode-le-smoke-'));
const userData = join(temp, 'user-data');
const extensions = join(temp, 'extensions');
const workspace = join(temp, 'workspace');
const report = join(temp, 'smoke-report.txt');
const output = join(temp, 'vscode.log');
mkdirSync(join(userData, 'User'), { recursive: true });
mkdirSync(extensions);
writeFileSync(
  join(userData, 'User', 'settings.json'),
  JSON.stringify({
    'update.mode': 'none',
    'telemetry.telemetryLevel': 'off',
    'extensions.autoCheckUpdates': false,
    'extensions.autoUpdate': false,
    'workbench.startupEditor': 'none',
    'security.workspace.trust.enabled': false,
  }),
);
cpSync(resolve(repository, '../server/tests/fixtures'), workspace, { recursive: true });
// A file with two wrong sentences: three-errors.le with "Dan lieks water" corrected.
const three = readFileSync(join(workspace, 'cases/three-errors.le'), 'utf8');
writeFileSync(join(workspace, 'cases/two-errors.le'), three.replace('Dan lieks water.', 'Dan likes water.'));
const suite = join(temp, 'suite.cjs');
await build({
  entryPoints: [join(repository, 'tests/smoke/suite.ts')],
  outfile: suite,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['vscode'],
  logLevel: 'warning',
});

const env = { ...process.env };
for (const name of Object.keys(env)) {
  if (name.startsWith('VSCODE_') || name.startsWith('ELECTRON_') || name === 'DISPLAY' || name === 'WAYLAND_DISPLAY')
    delete env[name];
}
const args = [
  workspace,
  `--extensionDevelopmentPath=${repository}`,
  `--extensionTestsPath=${suite}`,
  `--user-data-dir=${userData}`,
  `--extensions-dir=${extensions}`,
  '--disable-extensions',
  '--disable-workspace-trust',
  '--skip-welcome',
  '--skip-release-notes',
  '--disable-gpu',
  '--password-store=basic',
  '--ozone-platform=headless',
];
const log = openSync(output, 'w');
const child = spawn(executable, args, { env, detached: true, stdio: ['ignore', log, log] });
const group = child.pid;

/** The processes of the group of VS Code that still run. */
function members() {
  const pids = [];
  for (const entry of readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, 'utf8');
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      if (Number(fields[2]) === group && fields[0] !== 'Z') pids.push(Number(entry));
    } catch {
      // The process ended.
    }
  }
  return pids;
}

function stopGroup(signal) {
  try {
    process.kill(-group, signal);
  } catch {
    // No process is left in the group.
  }
}

// The group of VS Code does not get the Ctrl-C of the terminal: stop it here.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    console.error(`smoke: ${signal}; stopping the process group of VS Code`);
    stopGroup('SIGKILL');
    rmSync(temp, { recursive: true, force: true });
    process.exit(1);
  });
}

const started = Date.now();
const code = await new Promise((resolve) => {
  const timer = setTimeout(() => {
    console.error(`smoke: VS Code did not end within ${DEADLINE / 1000} s`);
    stopGroup('SIGKILL');
    resolve(1);
  }, DEADLINE);
  child.on('error', (error) => {
    clearTimeout(timer);
    console.error(`smoke: VS Code did not start: ${error.message}`);
    resolve(1);
  });
  child.on('exit', (exitCode, signal) => {
    clearTimeout(timer);
    resolve(exitCode ?? (signal ? 1 : 0));
  });
});
const seconds = ((Date.now() - started) / 1000).toFixed(1);

// Stop what is left of the group (for example the language server), then make sure that nothing is left.
if (members().length > 0) {
  stopGroup('SIGTERM');
  for (let i = 0; i < 20 && members().length > 0; i++) await new Promise((r) => setTimeout(r, 100));
  stopGroup('SIGKILL');
}
const left = members();

const lines = existsSync(report) ? readFileSync(report, 'utf8').trimEnd().split('\n') : [];
for (const line of lines) console.log(line);
const failed = code !== 0 || lines.length === 0 || lines.some((l) => l.startsWith('FAIL')) || left.length > 0;
if (failed) {
  console.error(
    `smoke: VS Code exit code ${code}; ${lines.length} report line(s); processes left in its group: ${left.length}`,
  );
  const tail = readFileSync(output, 'utf8').trimEnd().split('\n').slice(-40).join('\n');
  console.error(`smoke: last lines of the output of VS Code:\n${tail}`);
}
console.log(
  `smoke: ${failed ? 'FAIL' : 'ok'}, VS Code ${executable}, exit code ${code}, ${seconds} s, processes left in its group: ${left.length}`,
);
rmSync(temp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
