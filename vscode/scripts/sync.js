// node scripts/sync.js [--check]
// Reads dist/colors.json from ../server (or $LE_LANGUAGE_SERVER) and writes to package.json
// contributes.semanticTokenTypes and the rules of editor.semanticTokenColorCustomizations in
// contributes.configurationDefaults. All other keys stay. VS Code cannot show a background color:
// the script reports it. With --check it writes nothing, and exits with 1 when package.json differs.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const serverDir = process.env.LE_LANGUAGE_SERVER ? resolve(process.env.LE_LANGUAGE_SERVER) : resolve(root, '../server');
const check = process.argv.includes('--check');
const source = join(serverDir, 'dist/colors.json');

if (!existsSync(source)) {
  console.error(`sync: ${source} is missing. Build it: pnpm --dir ${serverDir} build`);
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

const file = join(root, 'package.json');
const text = readFileSync(file, 'utf8');
const manifest = JSON.parse(text);
manifest.contributes ??= {};
manifest.contributes.semanticTokenTypes = types;
manifest.contributes.configurationDefaults ??= {};
manifest.contributes.configurationDefaults['editor.semanticTokenColorCustomizations'] ??= {};
manifest.contributes.configurationDefaults['editor.semanticTokenColorCustomizations'].rules = rules;
const result = `${JSON.stringify(manifest, null, 2)}\n`;

if (check) {
  if (result !== text) {
    console.error(`sync --check: package.json does not agree with ${source}. Run: node scripts/sync.js`);
    process.exit(1);
  }
  console.log(`sync --check: package.json agrees with ${source} (${types.length} token types)`);
} else {
  if (result !== text) writeFileSync(file, result);
  console.log(
    `sync: ${types.length} token types from ${source}; package.json ${result === text ? 'unchanged' : 'changed'}`,
  );
}
