import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyzeInFolder, definitionAt, referencesTo } from '../src/analysis';
import { colorsOf } from '../src/highlight/colors';
import { TOKEN_TYPES } from '../src/highlight/roles';
import { fixture, input, offsetOf, readFile } from './helpers';
import { Client, positionOf, type Range, textOf, uriOf } from './lsp';

// The tests start a copy of dist/server.cjs, alone in an empty folder: the
// server must run without node_modules.
const root = resolve(import.meta.dirname, '..');
const work = mkdtempSync(join(tmpdir(), 'vscode-le-server-'));
const serverFolder = join(work, 'server');
const server = join(serverFolder, 'server.cjs');
const clients: Client[] = [];
const start = async (
  capabilities: object = { textDocument: { definition: { linkSupport: true } } },
  args?: string[],
) => {
  const client = await Client.start(server, capabilities, args);
  clients.push(client);
  return client;
};

beforeAll(() => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root });
  mkdirSync(serverFolder);
  copyFileSync(join(root, 'dist/server.cjs'), server);
}, 60_000);
afterAll(async () => {
  await Promise.all(clients.map((client) => client.stop()));
  rmSync(work, { recursive: true, force: true });
});

/** A new folder with these files. */
function folder(name: string, files: Record<string, string>): string {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text);
  return dir;
}

type Link = { originSelectionRange: Range; targetUri: string; targetRange: Range; targetSelectionRange: Range };

describe('the language server', () => {
  it('runs from dist/server.cjs alone in an empty folder', async () => {
    expect(readdirSync(serverFolder)).toEqual(['server.cjs']);
    const client = await start();
    const path = fixture('cases/shared.le');
    client.open(path, readFile(path));
    expect(await client.diagnosticsOf(uriOf(path))).toEqual([]);
  });

  it('gives the template line of "clean-air has 20 countries in favour" as a LocationLink', async () => {
    const client = await start();
    const path = fixture('eu-council-voting-en.le');
    const text = readFile(path);
    client.open(path, text);
    const links: Link[] = await client.definition(path, positionOf(text, 'clean-air has 20 countries in favour', 4));
    expect(links).toHaveLength(1);
    const [link] = links;
    expect(link.targetUri).toBe(uriOf(path));
    expect(textOf(text, link.targetRange)).toBe('*a proposal* has *a number* countries in favour');
    expect(link.targetRange.start.line).toBe(12);
    expect(link.targetSelectionRange).toEqual(link.targetRange);
    expect(textOf(text, link.originSelectionRange)).toBe('clean-air has 20 countries in favour');
  });

  it('gives a Location when the client does not support links', async () => {
    const client = await start({});
    const path = fixture('eu-council-voting-en.le');
    const text = readFile(path);
    client.open(path, text);
    const location = await client.definition(path, positionOf(text, 'clean-air has 20 countries in favour', 4));
    expect(location.uri).toBe(uriOf(path));
    expect(textOf(text, location.range)).toBe('*a proposal* has *a number* countries in favour');
  });

  it('goes to a template in an included file', async () => {
    const client = await start();
    const path = fixture('cases/sub/uses-shared.le');
    const text = readFile(path);
    client.open(path, text);
    const [link]: Link[] = await client.definition(path, positionOf(text, 'Ann is happy', 1));
    expect(link.targetUri).toBe(uriOf(fixture('cases/shared.le')));
    expect(textOf(readFile(fixture('cases/shared.le')), link.targetRange)).toBe('*a person* is happy');
  });

  it('goes to a template in a sibling file that is not open', async () => {
    const client = await start();
    const path = fixture('rdf/scenarios-en.le');
    const text = readFile(path);
    client.open(path, text);
    expect(await client.diagnosticsOf(uriOf(path))).toEqual([]);
    const [link]: Link[] = await client.definition(path, positionOf(text, 'Ana lives in Diemen', 5));
    expect(link.targetUri).toBe(uriOf(fixture('rdf/rules-en.le')));
    expect(textOf(readFile(fixture('rdf/rules-en.le')), link.targetRange)).toBe('*a person* lives in *a place*');
  });

  it('finds the references from a sentence, without duplicates', async () => {
    const client = await start();
    const path = fixture('eu-council-voting-en.le');
    const text = readFile(path);
    client.open(path, text);
    const analysis = analyzeInFolder(input('eu-council-voting-en.le'), [], readFile).analysis;
    const template = definitionAt(analysis, path, offsetOf('eu-council-voting-en.le', 'clean-air has 20', 2))!;
    const expected = referencesTo(analysis, template).length;
    const position = positionOf(text, 'clean-air has 20 countries in favour', 2);
    const without = (await client.references(path, position, false))!;
    expect(without).toHaveLength(expected);
    expect(without.map((l) => textOf(text, l.range))).toContain('clean-air has 20 countries in favour');
    const withDeclaration = (await client.references(path, position, true))!;
    expect(withDeclaration).toHaveLength(expected + 1);
    expect(withDeclaration.map((l) => textOf(text, l.range))).toContain(
      '*a proposal* has *a number* countries in favour',
    );
  });

  it('finds the references from a template declaration in the other files of its folder', async () => {
    const client = await start();
    const path = fixture('rdf/rules-en.le');
    const text = readFile(path);
    client.open(path, text);
    const position = positionOf(text, '*a person* lives in *a place*', 12);
    const count = (locations: Array<{ uri: string }>, file: string) =>
      locations.filter((l) => l.uri === uriOf(fixture(file))).length;
    const without = (await client.references(path, position, false))!;
    expect(count(without, 'rdf/scenarios-en.le')).toBe(6);
    expect(count(without, 'rdf/mapping-en.le')).toBe(1);
    expect(count(without, 'rdf/rules-en.le')).toBe(1);
    expect(without).toHaveLength(8);
    for (const location of without)
      expect(textOf(readFile(new URL(location.uri).pathname), location.range)).toMatch(/lives in/);
    const withDeclaration = (await client.references(path, position, true))!;
    expect(withDeclaration).toHaveLength(9);
    expect(
      withDeclaration.some((l) => l.uri === uriOf(path) && textOf(text, l.range) === '*a person* lives in *a place*'),
    ).toBe(true);
  });

  it('gives each error of a file on the text of its line, without the indentation', async () => {
    const client = await start();
    const path = fixture('cases/three-errors.le');
    const text = readFile(path);
    client.open(path, text);
    const diagnostics = await client.diagnosticsOf(uriOf(path));
    expect(diagnostics.map((d) => [d.severity, d.source, textOf(text, d.range), d.message])).toEqual([
      [1, 'le', 'Ben is hapy.', 'no template matches "Ben is hapy"'],
      [1, 'le', 'Carl likse coffee.', 'no template matches "Carl likse coffee"'],
      [1, 'le', 'Dan lieks water.', 'no template matches "Dan lieks water"'],
    ]);
    const dir = folder('indented', { 'main.le': text.replace('Ben is hapy.', '    Ben is hapy.   ') });
    client.open(join(dir, 'main.le'), readFile(join(dir, 'main.le')));
    const [first] = await client.diagnosticsOf(uriOf(join(dir, 'main.le')));
    expect(first.range.start.character).toBe(4);
    expect(textOf(readFile(join(dir, 'main.le')), first.range)).toBe('Ben is hapy.');
    client.close(join(dir, 'main.le'));
    expect(await client.diagnosticsOf(uriOf(join(dir, 'main.le')), (d) => d.length === 0)).toEqual([]);
  });

  it('warns about a sentence that matches "* is *" but is a misspelled template', async () => {
    const client = await start();
    const path = fixture('cases/misspelled.le');
    const text = readFile(path);
    client.open(path, text);
    const diagnostics = await client.diagnosticsOf(uriOf(path));
    expect(diagnostics.map((d) => [d.severity, d.source, textOf(text, d.range), d.message])).toEqual([
      [
        2,
        'le',
        'which proposal is adoptd',
        'this sentence matches the built-in "* is *"; did you mean "*a proposal* is adopted"?',
      ],
    ]);
  });

  it('answers from the last complete analysis when a * is not closed, also before the 200 ms', async () => {
    const client = await start();
    const good = [
      'the target language is: prolog.',
      '',
      'the templates are:',
      '    *a person* is happy,',
      '    *a person* likes *a thing*.',
      '',
      'the knowledge base people includes:',
      '',
      'Ann is happy.',
      'Ann likes tea.',
      '',
    ].join('\n');
    const dir = folder('unclosed', { 'main.le': good });
    const path = join(dir, 'main.le');
    client.open(path, good);
    expect(await client.diagnosticsOf(uriOf(path))).toEqual([]);
    // A request right after a change uses the changed text.
    const moved = `% a new first line\n${good}`;
    client.change(path, moved);
    const [first]: Link[] = await client.definition(path, positionOf(moved, 'Ann is happy', 1));
    expect(first.targetRange.start.line).toBe(4);
    const bad = moved.replace('*a thing*', '*a thing');
    client.change(path, bad);
    const [link]: Link[] = await client.definition(path, positionOf(bad, 'Ann is happy', 1));
    expect(link.targetRange.start.line).toBe(4);
    expect(textOf(bad, link.targetRange)).toBe('*a person* is happy');
    expect(textOf(bad, link.originSelectionRange)).toBe('Ann is happy');
    expect(await client.definition(path, positionOf(bad, 'Ann likes tea', 1))).toBeNull();
    const diagnostics = await client.diagnosticsOf(uriOf(path), (d) => d.length > 0);
    expect(diagnostics.map((d) => [d.severity, d.range.start.line, d.message])).toEqual([
      [1, 5, 'a place in a template needs a closing *'],
    ]);
  });

  it('puts the error of an included file on line 1 only when it stops the analysis', async () => {
    const client = await start();
    const lib = [
      'the target language is: prolog.',
      '',
      'the templates are:',
      '    *a person* is happy.',
      '',
      'the knowledge base lib includes:',
      '',
      'Ben is hapy.',
      '',
    ].join('\n');
    const main = [
      'the target language is: prolog.',
      '',
      'the knowledge base main includes these resources:',
      '    lib.',
      '',
      'the knowledge base main includes:',
      '',
      'Ann is happy.',
      '',
    ].join('\n');
    const dir = folder('included', { 'lib.le': lib, 'main.le': main });
    const path = join(dir, 'main.le');
    client.open(path, main);
    expect(await client.diagnosticsOf(uriOf(path))).toEqual([]);
    writeFileSync(join(dir, 'lib.le'), lib.replace('*a person* is', '*a person is'));
    client.notify('workspace/didChangeWatchedFiles', { changes: [{ uri: uriOf(join(dir, 'lib.le')), type: 2 }] });
    const diagnostics = await client.diagnosticsOf(uriOf(path), (d) => d.length > 0);
    expect(diagnostics.map((d) => [d.severity, d.range.start.line, d.message])).toEqual([
      [1, 0, 'lib.le: line 4: a place in a template needs a closing *'],
    ]);
  });

  it('analyzes a document again when a missing included file of another folder is created', async () => {
    const client = await start();
    const lib = ['the target language is: prolog.', '', 'the templates are:', '    *a person* is happy.', ''].join(
      '\n',
    );
    const main = [
      'the target language is: prolog.',
      '',
      'the knowledge base main includes these resources:',
      '    ../shared/lib.',
      '',
      'the knowledge base main includes:',
      '',
      'Ann is happy.',
      '',
    ].join('\n');
    const dir = folder('missing/main', { 'main.le': main });
    const path = join(dir, 'main.le');
    client.open(path, main);
    expect((await client.diagnosticsOf(uriOf(path), (d) => d.length > 0)).length).toBeGreaterThan(0);
    const shared = folder('missing/shared', { 'lib.le': lib });
    client.notify('workspace/didChangeWatchedFiles', { changes: [{ uri: uriOf(join(shared, 'lib.le')), type: 1 }] });
    expect(await client.diagnosticsOf(uriOf(path), (d) => d.length === 0)).toEqual([]);
  });

  it('uses the unsaved text of a sibling, and the disk again when it closes', async () => {
    const client = await start();
    const sibling = ['the target language is: prolog.', '', 'the templates are:', '    *a person* is happy.', ''].join(
      '\n',
    );
    const main = [
      'the target language is: prolog.',
      '',
      'the knowledge base main includes:',
      '',
      'Ann lives in Diemen.',
      '',
    ].join('\n');
    const dir = folder('unsaved', { 'main.le': main, 'sibling.le': sibling });
    const path = join(dir, 'main.le');
    client.open(path, main);
    const errors = await client.diagnosticsOf(uriOf(path), (d) => d.length > 0);
    expect(errors.map((d) => d.message)).toEqual(['no template matches "Ann lives in Diemen"']);
    const unsaved = sibling.replace(
      '    *a person* is happy.',
      '    *a person* is happy,\n    *a person* lives in *a place*.',
    );
    client.open(join(dir, 'sibling.le'), unsaved);
    expect(await client.diagnosticsOf(uriOf(path), (d) => d.length === 0)).toEqual([]);
    const [link]: Link[] = await client.definition(path, positionOf(main, 'Ann lives in', 5));
    expect(link.targetUri).toBe(uriOf(join(dir, 'sibling.le')));
    expect(textOf(unsaved, link.targetRange)).toBe('*a person* lives in *a place*');
    client.close(join(dir, 'sibling.le'));
    expect((await client.diagnosticsOf(uriOf(path), (d) => d.length > 0)).map((d) => d.message)).toEqual([
      'no template matches "Ann lives in Diemen"',
    ]);
  });

  it('logs a failed request and continues', async () => {
    const client = await start();
    expect(await client.request('textDocument/definition', {})).toBeNull();
    await client.until(() => client.logs.some((log) => log.type === 1 && log.message.startsWith('definition failed')));
    const path = fixture('cases/shared.le');
    client.open(path, readFile(path));
    expect(await client.diagnosticsOf(uriOf(path))).toEqual([]);
  });
});

describe('highlighting', () => {
  /** The tokens of a text as "type: words". */
  async function tokensOf(name: string, text: string): Promise<string[]> {
    const client = await start();
    const uri = client.open(join(folder('colors', {}), name), text);
    const { data } = await client.request<{ data: number[] }>('textDocument/semanticTokens/full', {
      textDocument: { uri },
    });
    const lines = text.split('\n');
    const found: string[] = [];
    for (let i = 0, line = 0, character = 0; i < data.length; i += 5) {
      if (data[i] > 0) character = 0;
      line += data[i];
      character += data[i + 1];
      found.push(`${TOKEN_TYPES[data[i + 3]]}: ${lines[line].slice(character, character + data[i + 2])}`);
    }
    return found;
  }

  it('gives the roles of the query of tree-sitter-le', async () => {
    const text = readFile(fixture('eu-council-voting-en.le'));
    const found = await tokensOf('eu.le', text);
    for (const token of [
      'leStructure: the templates are',
      'leVariable: a proposal',
      'leRelation: enough',
      'leShort: N',
      'leNumber: 20',
      'leValue: normal',
      'leStructure: if',
    ]) {
      expect(found).toContain(token);
    }
    expect(found.some((token) => token.startsWith('leComment: %'))).toBe(true);
  });

  it('gives colors for a negation, for Spanish, for characters of two units and for CRLF', async () => {
    const text = '% \u{1F600}\r\nel idioma de destino es: prolog.\r\n';
    expect((await tokensOf('emoji.le', text))[0]).toBe('leComment: % \u{1F600}');
    const found = await tokensOf('es.le', readFile(fixture('primer-es.le')));
    expect(found).toContain('leVariable: un tema');
    expect(found.some((token) => token.startsWith('leNegation: '))).toBe(true);
  });

  it('gives colors while the text is broken', async () => {
    const text = readFile(fixture('cases/unclosed.le'));
    expect((await tokensOf('broken.le', text)).length).toBeGreaterThan(3);
  });
});

describe('the files for the plugins', () => {
  const json = (name: string) => JSON.parse(readFileSync(join(root, name), 'utf8'));

  it('makes dist/server.cjs a program that uses --stdio without a transport argument', async () => {
    expect(readFileSync(server, 'utf8').startsWith('#!/usr/bin/env node\n')).toBe(true);
    expect(statSync(join(root, 'dist/server.cjs')).mode & 0o111).toBe(0o111);
    expect(json('package.json').bin).toEqual({ 'le-language-server': 'dist/server.cjs' });
    const client = await start({}, []);
    expect(
      await client.request('textDocument/semanticTokens/full', { textDocument: { uri: 'file:///none.le' } }),
    ).toMatchObject({ data: [] });
  });

  it('writes dist/colors.json for the active palette, and copies the grammar and its commit', () => {
    const palettes = json('grammar/palettes.json');
    const colors = json('dist/colors.json');
    expect(colors).toEqual(colorsOf(palettes, palettes.active));
    expect(colors.map((entry: { type: string }) => entry.type)).toEqual([...TOKEN_TYPES]);
    expect(readFileSync(join(root, 'dist/le.wasm'))).toEqual(readFileSync(join(root, 'grammar/le.wasm')));
    expect(json('dist/source.json')).toEqual(json('grammar/source.json'));
    expect(json('dist/source.json').rev).toMatch(/^[0-9a-f]{40}$/);
  });
});
