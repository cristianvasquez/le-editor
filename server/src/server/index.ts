// The language server for .le files: go to definition, find references,
// diagnostics and highlighting. It contains protocol code and state only; the LE logic is in
// src/analysis. createConnection() reads the transport (--stdio, --node-ipc, --socket=N, --pipe=NAME)
// from argv. Without a transport the server uses --stdio.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  createConnection,
  DiagnosticSeverity,
  DidChangeWatchedFilesNotification,
  SemanticTokensBuilder,
  TextDocuments,
  TextDocumentSyncKind,
  type Diagnostic,
  type Location,
  type LocationLink,
  type Range,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { analyzeInFolder, definitionAt, hiddenMisspellings, mapOffset, referencesTo, type Analysis, type Span } from '../analysis';
import { highlighter, TOKEN_TYPES } from '../highlight';
import runtime from 'web-tree-sitter/web-tree-sitter.wasm';
import grammar from '../../grammar/le.wasm';
import query from '../../grammar/highlights.scm';

const DELAY = 200;

/** An analysis, with the text of each file that it read. Its offsets are in those texts. */
interface Result {
  analysis: Analysis;
  texts: Map<string, string>;
  /** The main file, the kept siblings and each file that has a template, a match or an error. */
  uses: Set<string>;
  /** The main file and each file that the analysis read or tried to read. */
  reads: Set<string>;
}

interface State {
  uri: string;
  path: string;
  /** Set while a change waits for its analysis. */
  timer?: NodeJS.Timeout;
  current?: Result;
  lastComplete?: Result;
}

if (!process.argv.some((arg) => /^--(stdio|node-ipc|socket=|pipe=)/.test(arg))) process.argv.push('--stdio');
const connection = createConnection();
const documents = new TextDocuments(TextDocument);
const states = new Map<string, State>();
let linkSupport = false;

const pathOf = (uri: string): string | null => {
  if (!uri.startsWith('file:')) return null;
  try {
    return resolve(fileURLToPath(uri));
  } catch {
    return null;
  }
};

function openDocuments(): Map<string, TextDocument> {
  const open = new Map<string, TextDocument>();
  for (const document of documents.all()) {
    const path = pathOf(document.uri);
    if (path) open.set(path, document);
  }
  return open;
}

const uriOf = (path: string) => openDocuments().get(path)?.uri ?? pathToFileURL(path).href;

/** The text of a file now: from the editor when it is open, else from the disk. undefined when it cannot be read. */
function textNow(path: string): string | undefined {
  const document = openDocuments().get(path);
  if (document) return document.getText();
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return undefined;
  }
}

/** The .le files of a folder (not of subfolders), on the disk and open in the editor. */
function leFilesIn(folder: string): string[] {
  const files = new Set<string>();
  try {
    for (const name of readdirSync(folder)) {
      if (!name.endsWith('.le')) continue;
      const path = join(folder, name);
      try {
        if (statSync(path).isFile()) files.add(path);
      } catch {
        // not a file
      }
    }
  } catch {
    // no folder
  }
  for (const path of openDocuments().keys()) if (dirname(path) === folder && path.endsWith('.le')) files.add(path);
  return [...files];
}

function analyzeText(path: string, text: string): Result {
  const texts = new Map<string, string>([[path, text]]);
  const reads = new Set([path]);
  const readFile = (file: string) => {
    reads.add(resolve(file));
    const read = textNow(resolve(file));
    if (read === undefined) throw new Error(`cannot read ${file}`);
    texts.set(resolve(file), read);
    return read;
  };
  const { analysis, kept } = analyzeInFolder({ path, text }, leFilesIn(dirname(path)), readFile);
  const uses = new Set([path, ...kept]);
  for (const item of [...analysis.templates, ...analysis.matches, ...analysis.errors]) uses.add(item.file);
  return { analysis, texts, uses, reads };
}

/** The state of an open document, with an analysis of its current text. */
function refresh(uri: string): State | null {
  const document = documents.get(uri);
  const path = pathOf(uri);
  if (!document || !path) return null;
  let state = states.get(uri);
  if (!state) {
    state = { uri, path };
    states.set(uri, state);
  }
  if (state.timer || !state.current) {
    clearTimeout(state.timer);
    state.timer = undefined;
    state.current = analyzeText(path, document.getText());
    if (state.current.analysis.complete) state.lastComplete = state.current;
    publish(state, document);
  }
  return state;
}

/** The result for navigation: the current one when it is complete, else the last complete one. */
const usable = (state: State): Result => (state.current!.analysis.complete ? state.current! : state.lastComplete ?? state.current!);

// Offsets between the texts of a result and the texts now. null when the offset is in a changed part.
function toNow(result: Result, file: string, offset: number): number | null {
  const then = result.texts.get(file);
  const now = textNow(file);
  return then === undefined || now === undefined ? null : mapOffset(then, now, offset);
}
function fromNow(result: Result, file: string, offset: number): number | null {
  const then = result.texts.get(file);
  const now = textNow(file);
  return then === undefined || now === undefined ? null : mapOffset(now, then, offset);
}

/** The location now of a span of a result. null when a part of it changed. */
function locate(result: Result, file: string, span: Span): Location | null {
  const start = toNow(result, file, span.start);
  const last = toNow(result, file, Math.max(span.start, span.end - 1));
  if (start === null || last === null) return null;
  const text = textNow(file)!;
  const document = TextDocument.create('', 'le', 0, text);
  const end = span.end > span.start ? last + 1 : start;
  return { uri: uriOf(file), range: { start: document.positionAt(start), end: document.positionAt(end) } };
}

const contains = (span: Span, offset: number) => span.start <= offset && offset <= span.end;

// The stars tight around the words: "* a proposal *" is "*a proposal*".
const tight = (text: string) => text.replace(/\s+/g, ' ').replace(/\*\s*([^*]*?)\s*\*/g, '*$1*').trim();

/** The text of a line without the indentation and the trailing white space. `line` starts at 0. */
function lineRange(text: string, line: number): Range {
  const lines = text.split('\n');
  const at = Math.min(Math.max(line, 0), lines.length - 1);
  const content = lines[at];
  const start = content.length - content.trimStart().length;
  const end = content.trimEnd().length;
  return end > start ? { start: { line: at, character: start }, end: { line: at, character: end } } : { start: { line: at, character: 0 }, end: { line: at, character: content.length } };
}

function publish(state: State, document: TextDocument): void {
  const result = state.current!;
  const text = result.texts.get(state.path)!;
  const diagnostics: Diagnostic[] = [];
  const { analysis } = result;
  for (const error of analysis.errors) {
    if (error.file !== state.path) continue;
    diagnostics.push({ range: lineRange(text, error.line - 1), severity: DiagnosticSeverity.Error, source: 'le', message: error.reason });
  }
  const stop = analysis.errors.at(-1);
  if (!analysis.complete && stop && stop.file !== state.path) {
    const name = relative(dirname(state.path), stop.file);
    diagnostics.push({ range: lineRange(text, 0), severity: DiagnosticSeverity.Error, source: 'le', message: `${name}: line ${stop.line}: ${stop.reason}` });
  }
  const shown = TextDocument.create('', 'le', 0, text);
  for (const { match, template } of hiddenMisspellings(analysis)) {
    if (match.file !== state.path) continue;
    diagnostics.push({
      range: { start: shown.positionAt(match.start), end: shown.positionAt(match.end) },
      severity: DiagnosticSeverity.Warning,
      source: 'le',
      message: `this sentence matches the built-in "* is *"; did you mean "${tight(template.text)}"?`,
    });
  }
  void connection.sendDiagnostics({ uri: state.uri, version: document.version, diagnostics });
}

function schedule(uri: string): void {
  const state = states.get(uri) ?? { uri, path: pathOf(uri) ?? '' };
  if (!state.path) return;
  states.set(uri, state);
  clearTimeout(state.timer);
  state.timer = setTimeout(() => guard('analysis', () => refresh(uri)), DELAY);
}

/** Analyzes again the other open documents that read `path` or are in its folder. */
function scheduleDependents(path: string): void {
  for (const state of states.values()) {
    if (state.path === path || !documents.get(state.uri)) continue;
    if (dirname(state.path) === dirname(path) || state.current?.reads.has(path)) schedule(state.uri);
  }
}

function guard<T>(name: string, run: () => T): T | null {
  try {
    return run();
  } catch (error) {
    connection.console.error(`${name} failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    return null;
  }
}

/** The template at a position, in the usable result of the document. */
function templateAt(uri: string, position: { line: number; character: number }) {
  const state = refresh(uri);
  const document = documents.get(uri);
  if (!state || !document) return null;
  const result = usable(state);
  const offset = fromNow(result, state.path, document.offsetAt(position));
  if (offset === null) return null;
  const template = definitionAt(result.analysis, state.path, offset);
  return template ? { state, result, offset, template } : null;
}

let watchRegistration = false;
connection.onInitialize((params) => {
  linkSupport = params.capabilities.textDocument?.definition?.linkSupport === true;
  watchRegistration = params.capabilities.workspace?.didChangeWatchedFiles?.dynamicRegistration === true;
  return {
    capabilities: { textDocumentSync: TextDocumentSyncKind.Incremental, definitionProvider: true, referencesProvider: true,
      semanticTokensProvider: { legend: { tokenTypes: [...TOKEN_TYPES], tokenModifiers: [] }, full: true } },
    serverInfo: { name: 'le-language-server' },
  };
});

connection.onInitialized(() => {
  if (watchRegistration) void connection.client.register(DidChangeWatchedFilesNotification.type, { watchers: [{ globPattern: '**/*.{le,pl}' }] });
});

connection.onDefinition((params) =>
  guard('definition', (): Location | LocationLink[] | null => {
    const found = templateAt(params.textDocument.uri, params.position);
    if (!found) return null;
    const { state, result, offset, template } = found;
    const target = locate(result, template.file, template);
    if (!target) return null;
    if (!linkSupport) return target;
    // The origin: the template declaration at the offset, else the smallest match of that template.
    let origin: Span | undefined = result.analysis.templates.find((t) => t.file === state.path && contains(t, offset));
    if (!origin) {
      for (const match of result.analysis.matches) {
        if (match.file !== state.path || !contains(match, offset) || match.template?.file !== template.file || match.template.start !== template.start) continue;
        if (!origin || match.end - match.start < origin.end - origin.start) origin = match;
      }
    }
    const originRange = origin ? locate(result, state.path, origin)?.range : undefined;
    return [{ originSelectionRange: originRange, targetUri: target.uri, targetRange: target.range, targetSelectionRange: target.range }];
  }),
);

connection.onReferences((params) =>
  guard('references', (): Location[] | null => {
    const found = templateAt(params.textDocument.uri, params.position);
    if (!found) return null;
    const { state, result, template } = found;
    const declaration = locate(result, template.file, template);
    const startNow = toNow(result, template.file, template.start);
    if (!declaration || startNow === null) return null;
    const results: Result[] = [result];
    const files = new Set([...result.uses, ...leFilesIn(dirname(template.file)), ...openDocuments().keys()]);
    files.delete(state.path);
    for (const file of files) {
      const document = openDocuments().get(file);
      if (document) {
        const other = refresh(document.uri);
        if (other) results.push(usable(other));
      } else {
        const text = textNow(file);
        if (text !== undefined) results.push(analyzeText(file, text));
      }
    }
    const locations = new Map<string, Location>();
    const add = (location: Location | null) => {
      if (!location) return;
      const { start, end } = location.range;
      locations.set(`${location.uri}:${start.line}:${start.character}:${end.line}:${end.character}`, location);
    };
    if (params.context.includeDeclaration) add(declaration);
    for (const other of results) {
      const start = fromNow(other, template.file, startNow);
      if (start === null) continue;
      for (const match of referencesTo(other.analysis, { file: template.file, start })) add(locate(other, match.file, match));
    }
    return [...locations.values()];
  }),
);

// Loaded with the first request. The colors do not need the analysis: they come also for a text with errors.
let highlight: ReturnType<typeof highlighter> | undefined;
connection.languages.semanticTokens.on(async ({ textDocument }) => {
  const builder = new SemanticTokensBuilder();
  try {
    highlight ??= highlighter({ runtime, grammar, query });
    const tokensOf = await highlight;
    const text = documents.get(textDocument.uri)?.getText() ?? '';
    for (const { line, character, length, type } of tokensOf(text)) builder.push(line, character, length, type, 0);
  } catch (error) {
    connection.console.error(`semantic tokens failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  }
  return builder.build();
});

documents.onDidChangeContent(({ document }) => {
  guard('change', () => {
    schedule(document.uri);
    const path = pathOf(document.uri);
    if (path) scheduleDependents(path);
  });
});

documents.onDidClose(({ document }) => {
  guard('close', () => {
    const state = states.get(document.uri);
    clearTimeout(state?.timer);
    states.delete(document.uri);
    void connection.sendDiagnostics({ uri: document.uri, diagnostics: [] });
    if (state) scheduleDependents(state.path);
  });
});

connection.onDidChangeWatchedFiles(({ changes }) => {
  guard('watched files', () => {
    for (const change of changes) {
      const path = pathOf(change.uri);
      if (path) scheduleDependents(path);
    }
  });
});

documents.listen(connection);
connection.listen();
