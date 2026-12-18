// node scripts/sync.mjs [--check]
// Reads dist/colors.json of le-language-server (see scripts/server.mjs) and writes to package.json
// contributes.semanticTokenTypes and the rules of editor.semanticTokenColorCustomizations in
// contributes.configurationDefaults. All other keys stay. VS Code cannot show a background color:
// the script reports it. With --check it writes nothing, and exits with 1 when package.json differs.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repository, serverFolder } from './server.mjs';

const check = process.argv.includes('--check');
const source = join(serverFolder(), 'dist/colors.json');
if (!existsSync(source)) {
  console.error(`sync: ${source} is missing. Build it: pnpm --dir ${serverFolder()} build (or set LE_LANGUAGE_SERVER)`);
  process.exit(1);
}
const colors = JSON.parse(readFileSync(source, 'utf8'));

const types = [];
const rules = {};
for (const { type, description, color, italic, bold, background } of colors) {
  types.push({ id: type, description });
  rules[type] = { ...(color && { foreground: color }), ...(italic && { italic: true }), ...(bold && { bold: true }) };
  if (background && !check) console.warn(`sync: ${type}: VS Code cannot show the background ${background}`);
}

const file = join(repository, 'package.json');
const text = readFileSync(file, 'utf8');
const manifest = JSON.parse(text);
const contributes = (manifest.contributes ??= {});
contributes.semanticTokenTypes = types;
const defaults = (contributes.configurationDefaults ??= {});
const customizations = (defaults['editor.semanticTokenColorCustomizations'] ??= {});
customizations.rules = rules;
const result = `${JSON.stringify(manifest, null, 2)}\n`;

if (check) {
  if (result !== text) {
    console.error(`sync --check: package.json does not agree with ${source}. Run: node scripts/sync.mjs`);
    process.exit(1);
  }
  console.log(`sync --check: package.json agrees with ${source} (${types.length} token types)`);
} else {
  if (result !== text) writeFileSync(file, result);
  console.log(`sync: ${types.length} token types from ${source}; package.json ${result === text ? 'unchanged' : 'changed'}`);
}
