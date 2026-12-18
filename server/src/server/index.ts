// The language server for .le files: go to definition, find references,
// diagnostics and highlighting. createConnection() reads the transport
// (--stdio, --node-ipc, --socket=N, --pipe=NAME) from argv; default is --stdio.
import { dirname } from 'node:path';
import {
  createConnection,
  DidChangeWatchedFilesNotification,
  type Location,
  type LocationLink,
  SemanticTokensBuilder,
  TextDocumentSyncKind,
  TextDocuments,
} from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import runtime from 'web-tree-sitter/web-tree-sitter.wasm';
import query from '../../grammar/highlights.scm';
import grammar from '../../grammar/le.wasm';
import { referencesTo, type Span } from '../analysis';
import { highlighter, TOKEN_TYPES } from '../highlight';
import { diagnosticsFor } from './diagnostics';
import { type AnalysisResult, contains, pathOf, Workspace } from './workspace';

if (!process.argv.some((arg) => /^--(stdio|node-ipc|socket=|pipe=)/.test(arg))) {
  process.argv.push('--stdio');
}

const connection = createConnection();
const documents = new TextDocuments(TextDocument);

function logError(name: string, error: unknown): void {
  const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
  connection.console.error(`${name} failed: ${detail}`);
}

function guard<T>(name: string, run: () => T): T | null {
  try {
    return run();
  } catch (error) {
    logError(name, error);
    return null;
  }
}

const workspace = new Workspace({
  documents,
  onError: logError,
  onAnalyzed(state, document) {
    const result = state.current;
    const text = result?.texts.get(state.path);
    if (!result || text === undefined) return;
    const diagnostics = diagnosticsFor(result.analysis, state.path, text);
    void connection.sendDiagnostics({ uri: state.uri, version: document.version, diagnostics });
  },
});

let linkSupport = false;
let watchRegistration = false;

connection.onInitialize((params) => {
  linkSupport = params.capabilities.textDocument?.definition?.linkSupport === true;
  watchRegistration = params.capabilities.workspace?.didChangeWatchedFiles?.dynamicRegistration === true;
  return {
    capabilities: {
      textDocumentSync: TextDocumentSyncKind.Incremental,
      definitionProvider: true,
      referencesProvider: true,
      semanticTokensProvider: {
        legend: { tokenTypes: [...TOKEN_TYPES], tokenModifiers: [] },
        full: true,
      },
    },
    serverInfo: { name: 'le-language-server' },
  };
});

connection.onInitialized(() => {
  if (watchRegistration) {
    void connection.client.register(DidChangeWatchedFilesNotification.type, {
      watchers: [{ globPattern: '**/*.{le,pl}' }],
    });
  }
});

connection.onDefinition((params) =>
  guard('definition', (): Location | LocationLink[] | null => {
    const found = workspace.templateAt(params.textDocument.uri, params.position);
    if (!found) return null;
    const { state, result, offset, template } = found;
    const target = workspace.locate(result, template.file, template);
    if (!target) return null;
    if (!linkSupport) return target;

    // Origin span: the template declaration at the offset, else the smallest match of that template.
    let origin: Span | undefined = result.analysis.templates.find((t) => t.file === state.path && contains(t, offset));
    if (!origin) {
      for (const match of result.analysis.matches) {
        if (
          match.file !== state.path ||
          !contains(match, offset) ||
          match.template?.file !== template.file ||
          match.template.start !== template.start
        ) {
          continue;
        }
        if (!origin || match.end - match.start < origin.end - origin.start) origin = match;
      }
    }
    const originRange = origin ? workspace.locate(result, state.path, origin)?.range : undefined;
    return [
      {
        originSelectionRange: originRange,
        targetUri: target.uri,
        targetRange: target.range,
        targetSelectionRange: target.range,
      },
    ];
  }),
);

connection.onReferences((params) =>
  guard('references', (): Location[] | null => {
    const found = workspace.templateAt(params.textDocument.uri, params.position);
    if (!found) return null;
    const { state, result, template } = found;
    const declaration = workspace.locate(result, template.file, template);
    const startNow = workspace.toNow(result, template.file, template.start);
    if (!declaration || startNow === null) return null;

    const results: AnalysisResult[] = [result];
    const open = workspace.openDocuments();
    const files = new Set([...result.uses, ...workspace.leFilesIn(dirname(template.file)), ...open.keys()]);
    files.delete(state.path);
    for (const file of files) {
      const document = open.get(file);
      if (document) {
        const other = workspace.refresh(document.uri);
        if (other) results.push(workspace.usable(other));
      } else {
        const text = workspace.textNow(file);
        if (text !== undefined) results.push(workspace.analyzeText(file, text));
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
      const start = workspace.fromNow(other, template.file, startNow);
      if (start === null) continue;
      for (const match of referencesTo(other.analysis, { file: template.file, start })) {
        add(workspace.locate(other, match.file, match));
      }
    }
    return [...locations.values()];
  }),
);

// Loaded lazily on first request; highlighting does not depend on analysis so broken files still get colors.
let highlight: ReturnType<typeof highlighter> | undefined;
connection.languages.semanticTokens.on(async ({ textDocument }) => {
  const builder = new SemanticTokensBuilder();
  try {
    highlight ??= highlighter({ runtime, grammar, query });
    const tokensOf = await highlight;
    const text = documents.get(textDocument.uri)?.getText() ?? '';
    for (const { line, character, length, type } of tokensOf(text)) {
      builder.push(line, character, length, type, 0);
    }
  } catch (error) {
    logError('semantic tokens', error);
  }
  return builder.build();
});

documents.onDidChangeContent(({ document }) => {
  guard('change', () => {
    workspace.schedule(document.uri);
    const path = pathOf(document.uri);
    if (path) workspace.scheduleDependents(path);
  });
});

documents.onDidClose(({ document }) => {
  guard('close', () => {
    const state = workspace.close(document.uri);
    void connection.sendDiagnostics({ uri: document.uri, diagnostics: [] });
    if (state) workspace.scheduleDependents(state.path);
  });
});

connection.onDidChangeWatchedFiles(({ changes }) => {
  guard('watched files', () => {
    for (const change of changes) {
      const path = pathOf(change.uri);
      if (path) workspace.scheduleDependents(path);
    }
  });
});

documents.listen(connection);
connection.listen();
