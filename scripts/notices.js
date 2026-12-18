// The licenses of the packages that esbuild put in a bundle.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The text of the notices, from the metafile of esbuild. It throws when a package has no license file. */
export function noticesOf(root, metafile) {
  const folders = new Set();
  for (const input of Object.keys(metafile.inputs)) {
    const folder = input.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1];
    if (folder) folders.add(folder);
  }
  const notices = [...folders].map((folder) => {
    const path = join(root, folder);
    const { name, version, license } = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'));
    const files = readdirSync(path)
      .filter((file) => /^(licen[cs]e|notice|thirdpartynotices)(\.|$)/i.test(file))
      .sort();
    if (!files.some((file) => /^licen/i.test(file))) throw new Error(`${name} ${version} has no license file`);
    const texts = files.map((file) => readFileSync(join(path, file), 'utf8').replace(/\r\n/g, '\n').trim());
    return `${name} ${version} (${license})\n\n${texts.join('\n\n')}\n`;
  });
  return notices.sort().join(`\n${'='.repeat(72)}\n\n`);
}
