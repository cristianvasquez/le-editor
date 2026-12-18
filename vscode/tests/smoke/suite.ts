// The suite of `pnpm smoke`. scripts/smoke.js bundles it and gives it to VS Code as
// --extensionTestsPath. It runs in the extension host, in a workspace that is a temporary
// copy of tests/fixtures. It writes one line for each check to ../smoke-report.txt and
// throws on the first failure; then VS Code exits with code 1.
import { appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as vscode from 'vscode';

const EXTENSION = 'cristianvasquez.vscode-le';
const TIMEOUT = 30_000;

let report = '';
const log = (line: string) => appendFileSync(report, `${line}\n`);

function check(name: string, ok: boolean, detail: string): void {
  log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`);
  if (!ok) throw new Error(`${name}: ${detail}`);
}

async function open(root: string, name: string): Promise<vscode.TextDocument> {
  const document = await vscode.workspace.openTextDocument(vscode.Uri.file(join(root, name)));
  await vscode.window.showTextDocument(document);
  return document;
}

function positionOf(document: vscode.TextDocument, needle: string, delta: number): vscode.Position {
  const at = document.getText().indexOf(needle);
  if (at < 0) throw new Error(`"${needle}" is not in ${document.uri.fsPath}`);
  return document.positionAt(at + delta);
}

async function textOf(uri: vscode.Uri, range: vscode.Range): Promise<string> {
  return (await vscode.workspace.openTextDocument(uri)).getText(range);
}

/** The diagnostics of a document when `done` accepts them. Rejects after TIMEOUT. */
function diagnosticsOf(
  uri: vscode.Uri,
  done: (d: readonly vscode.Diagnostic[]) => boolean,
): Promise<readonly vscode.Diagnostic[]> {
  return new Promise((resolve, reject) => {
    const test = () => {
      const diagnostics = vscode.languages.getDiagnostics(uri);
      if (!done(diagnostics)) return false;
      clearTimeout(timer);
      listener.dispose();
      resolve(diagnostics);
      return true;
    };
    const timer = setTimeout(() => {
      listener.dispose();
      reject(
        new Error(
          `no diagnostics for ${uri.fsPath} after ${TIMEOUT / 1000} s: ${JSON.stringify(vscode.languages.getDiagnostics(uri).map((d) => d.message))}`,
        ),
      );
    }, TIMEOUT);
    const listener = vscode.languages.onDidChangeDiagnostics(test);
    test();
  });
}

export async function run(): Promise<void> {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!root) throw new Error('no workspace folder');
  report = join(dirname(root), 'smoke-report.txt');

  const eu = await open(root, 'eu-council-voting-en.le');
  check('language of a .le file', eu.languageId === 'le', eu.languageId);
  const extension = vscode.extensions.getExtension(EXTENSION);
  if (!extension) throw new Error(`${EXTENSION} is not loaded`);
  await extension.activate();
  check('extension active', extension.isActive, EXTENSION);

  // Go to definition, in the same file.
  const sentence = 'clean-air has 20 countries in favour';
  const definitions = await vscode.commands.executeCommand<Array<vscode.Location | vscode.LocationLink>>(
    'vscode.executeDefinitionProvider',
    eu.uri,
    positionOf(eu, sentence, 4),
  );
  check('definition count', definitions.length === 1, `${definitions.length} result(s) for "${sentence}"`);
  const [definition] = definitions;
  const targetUri = 'targetUri' in definition ? definition.targetUri : definition.uri;
  const targetRange = 'targetRange' in definition ? definition.targetRange : definition.range;
  const target = await textOf(targetUri, targetRange);
  check(
    'definition target',
    targetUri.fsPath === eu.uri.fsPath && target === '*a proposal* has *a number* countries in favour',
    `${vscode.workspace.asRelativePath(targetUri)}:${targetRange.start.line + 1} "${target}"`,
  );

  // Highlighting.
  const legend = await vscode.commands.executeCommand<vscode.SemanticTokensLegend>(
    'vscode.provideDocumentSemanticTokensLegend',
    eu.uri,
  );
  const colors = await vscode.commands.executeCommand<vscode.SemanticTokens>(
    'vscode.provideDocumentSemanticTokens',
    eu.uri,
  );
  const used = new Set<string>();
  for (let i = 3; i < colors.data.length; i += 5) used.add(legend.tokenTypes[colors.data[i]]);
  const colorRules =
    vscode.workspace
      .getConfiguration('editor')
      .get<{ rules?: Record<string, unknown> }>('semanticTokenColorCustomizations')?.rules ?? {};
  const uncolored = [...used].filter((type) => !colorRules[type]);
  check(
    'highlighting',
    used.size >= 7 && uncolored.length === 0,
    `${colors.data.length / 5} tokens, ${used.size} types, without a color: ${uncolored.length}`,
  );

  // Find references from a template declaration, in the files of its folder.
  const rules = await open(root, 'rdf/rules-en.le');
  const references = await vscode.commands.executeCommand<vscode.Location[]>(
    'vscode.executeReferenceProvider',
    rules.uri,
    positionOf(rules, '*a person* lives in *a place*', 12),
  );
  const count = (name: string) => references.filter((l) => l.uri.fsPath === join(root, name)).length;
  const counts = `rules-en ${count('rdf/rules-en.le')}, scenarios-en ${count('rdf/scenarios-en.le')}, mapping-en ${count('rdf/mapping-en.le')}`;
  check(
    'references with the declaration',
    references.length === 9 &&
      count('rdf/rules-en.le') === 2 &&
      count('rdf/scenarios-en.le') === 6 &&
      count('rdf/mapping-en.le') === 1,
    `${references.length} locations (${counts})`,
  );

  // Diagnostics of a file with two wrong sentences.
  const wrong = await open(root, 'cases/two-errors.le');
  const diagnostics = await diagnosticsOf(wrong.uri, (d) => d.length >= 2);
  const lines = diagnostics.map(
    (d) => `${d.range.start.line + 1} ${vscode.DiagnosticSeverity[d.severity]} [${d.source}] ${d.message}`,
  );
  check(
    'diagnostics',
    diagnostics.length === 2 &&
      diagnostics.every((d) => d.severity === vscode.DiagnosticSeverity.Error && d.source === 'le') &&
      diagnostics[0].message === 'no template matches "Ben is hapy"' &&
      diagnostics[1].message === 'no template matches "Carl likse coffee"',
    lines.join(' | '),
  );
}
