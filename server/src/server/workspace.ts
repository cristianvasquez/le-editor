import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Location, TextDocuments } from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { type Analysis, analyzeInFolder, definitionAt, mapOffset, type Span, type TemplateRef } from '../analysis';

const DEBOUNCE_MS = 200;

/** An analysis together with the file texts it read; all offsets refer to those texts. */
export interface AnalysisResult {
  analysis: Analysis;
  texts: Map<string, string>;
  /** The main file, kept siblings, and every file with a template, match, or error. */
  uses: Set<string>;
  /** The main file and every file that the analysis read or tried to read. */
  reads: Set<string>;
}

export interface DocumentState {
  uri: string;
  path: string;
  /** Set while a change waits for its debounced analysis. */
  timer?: NodeJS.Timeout;
  current?: AnalysisResult;
  lastComplete?: AnalysisResult;
}

export interface TemplateHit {
  state: DocumentState;
  result: AnalysisResult;
  offset: number;
  template: TemplateRef;
}

export function pathOf(uri: string): string | null {
  if (!uri.startsWith('file:')) return null;
  try {
    return resolve(fileURLToPath(uri));
  } catch {
    return null;
  }
}

export function contains(span: Span, offset: number): boolean {
  return span.start <= offset && offset <= span.end;
}

interface WorkspaceOptions {
  documents: TextDocuments<TextDocument>;
  onAnalyzed: (state: DocumentState, document: TextDocument) => void;
  onError: (name: string, error: unknown) => void;
}

/** Tracks open `.le` documents, debounced folder analysis, and offset mapping across edits. */
export class Workspace {
  private readonly documents: TextDocuments<TextDocument>;
  private readonly onAnalyzed: (state: DocumentState, document: TextDocument) => void;
  private readonly onError: (name: string, error: unknown) => void;
  private readonly states = new Map<string, DocumentState>();

  constructor(options: WorkspaceOptions) {
    this.documents = options.documents;
    this.onAnalyzed = options.onAnalyzed;
    this.onError = options.onError;
  }

  openDocuments(): Map<string, TextDocument> {
    const open = new Map<string, TextDocument>();
    for (const document of this.documents.all()) {
      const path = pathOf(document.uri);
      if (path) open.set(path, document);
    }
    return open;
  }

  uriOf(path: string): string {
    return this.openDocuments().get(path)?.uri ?? pathToFileURL(path).href;
  }

  /** Current text of a file: from the editor when open, else from disk. */
  textNow(path: string): string | undefined {
    const document = this.openDocuments().get(path);
    if (document) return document.getText();
    try {
      return readFileSync(path, 'utf8');
    } catch {
      return undefined;
    }
  }

  /** All `.le` files directly inside `folder` (on disk and open in the editor). */
  leFilesIn(folder: string): string[] {
    const files = new Set<string>();
    try {
      for (const name of readdirSync(folder)) {
        if (!name.endsWith('.le')) continue;
        const path = join(folder, name);
        try {
          if (statSync(path).isFile()) files.add(path);
        } catch {
          // Skip entries that are not readable files.
        }
      }
    } catch {
      // Folder does not exist or is unreadable.
    }
    for (const path of this.openDocuments().keys()) {
      if (dirname(path) === folder && path.endsWith('.le')) files.add(path);
    }
    return [...files];
  }

  analyzeText(path: string, text: string): AnalysisResult {
    const texts = new Map<string, string>([[path, text]]);
    const reads = new Set([path]);
    const readFile = (file: string) => {
      const full = resolve(file);
      reads.add(full);
      const read = this.textNow(full);
      if (read === undefined) throw new Error(`cannot read ${file}`);
      texts.set(full, read);
      return read;
    };
    const { analysis, kept } = analyzeInFolder({ path, text }, this.leFilesIn(dirname(path)), readFile);
    const uses = new Set([path, ...kept]);
    for (const item of [...analysis.templates, ...analysis.matches, ...analysis.errors]) uses.add(item.file);
    return { analysis, texts, uses, reads };
  }

  /** Returns the document state, running analysis immediately if stale or pending. */
  refresh(uri: string): DocumentState | null {
    const document = this.documents.get(uri);
    const path = pathOf(uri);
    if (!document || !path) return null;
    let state = this.states.get(uri);
    if (!state) {
      state = { uri, path };
      this.states.set(uri, state);
    }
    if (state.timer || !state.current) {
      clearTimeout(state.timer);
      state.timer = undefined;
      state.current = this.analyzeText(path, document.getText());
      if (state.current.analysis.complete) state.lastComplete = state.current;
      this.onAnalyzed(state, document);
    }
    return state;
  }

  /** The result for navigation: current when complete, else the last complete result. */
  usable(state: DocumentState): AnalysisResult {
    const current = state.current;
    if (!current) throw new Error(`no analysis for ${state.uri}`);
    return current.analysis.complete ? current : (state.lastComplete ?? current);
  }

  toNow(result: AnalysisResult, file: string, offset: number): number | null {
    const then = result.texts.get(file);
    const now = this.textNow(file);
    return then === undefined || now === undefined ? null : mapOffset(then, now, offset);
  }

  fromNow(result: AnalysisResult, file: string, offset: number): number | null {
    const then = result.texts.get(file);
    const now = this.textNow(file);
    return then === undefined || now === undefined ? null : mapOffset(now, then, offset);
  }

  /** Maps a span from an analysis snapshot to its current LSP Location, or null if edited. */
  locate(result: AnalysisResult, file: string, span: Span): Location | null {
    const start = this.toNow(result, file, span.start);
    const last = this.toNow(result, file, Math.max(span.start, span.end - 1));
    if (start === null || last === null) return null;
    const text = this.textNow(file);
    if (text === undefined) return null;
    const document = TextDocument.create('', 'le', 0, text);
    const end = span.end > span.start ? last + 1 : start;
    return {
      uri: this.uriOf(file),
      range: { start: document.positionAt(start), end: document.positionAt(end) },
    };
  }

  /** Finds the template at an editor position in the usable analysis result. */
  templateAt(uri: string, position: { line: number; character: number }): TemplateHit | null {
    const state = this.refresh(uri);
    const document = this.documents.get(uri);
    if (!state || !document) return null;
    const result = this.usable(state);
    const offset = this.fromNow(result, state.path, document.offsetAt(position));
    if (offset === null) return null;
    const template = definitionAt(result.analysis, state.path, offset);
    return template ? { state, result, offset, template } : null;
  }

  schedule(uri: string): void {
    const path = pathOf(uri);
    if (!path) return;
    const state = this.states.get(uri) ?? { uri, path };
    this.states.set(uri, state);
    clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      try {
        this.refresh(uri);
      } catch (error) {
        this.onError('analysis', error);
      }
    }, DEBOUNCE_MS);
  }

  /** Re-schedules open documents that read `path` or live in the same folder. */
  scheduleDependents(path: string): void {
    const folder = dirname(path);
    for (const state of this.states.values()) {
      if (state.path === path || !this.documents.get(state.uri)) continue;
      if (dirname(state.path) === folder || state.current?.reads.has(path)) {
        this.schedule(state.uri);
      }
    }
  }

  close(uri: string): DocumentState | undefined {
    const state = this.states.get(uri);
    clearTimeout(state?.timer);
    this.states.delete(uri);
    return state;
  }
}
