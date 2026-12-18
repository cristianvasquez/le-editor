import { dirname, relative } from 'node:path';
import { type Diagnostic, DiagnosticSeverity, type Range } from 'vscode-languageserver/node';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { type Analysis, hiddenMisspellings } from '../analysis';

// Keep stars tight around place words: "* a proposal *" -> "*a proposal*".
function tight(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\*\s*([^*]*?)\s*\*/g, '*$1*')
    .trim();
}

/** The text of a line without leading indentation or trailing whitespace. `line` starts at 0. */
export function lineRange(text: string, line: number): Range {
  const lines = text.split('\n');
  const at = Math.min(Math.max(line, 0), lines.length - 1);
  const content = lines[at];
  const start = content.length - content.trimStart().length;
  const end = content.trimEnd().length;
  if (end > start) {
    return { start: { line: at, character: start }, end: { line: at, character: end } };
  }
  return { start: { line: at, character: 0 }, end: { line: at, character: content.length } };
}

/** Builds LSP diagnostics (syntax/template errors and hidden-misspelling warnings) for one document. */
export function diagnosticsFor(analysis: Analysis, path: string, text: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  for (const error of analysis.errors) {
    if (error.file !== path) continue;
    diagnostics.push({
      range: lineRange(text, error.line - 1),
      severity: DiagnosticSeverity.Error,
      source: 'le',
      message: error.reason,
    });
  }

  const stop = analysis.errors.at(-1);
  if (!analysis.complete && stop && stop.file !== path) {
    const name = relative(dirname(path), stop.file);
    diagnostics.push({
      range: lineRange(text, 0),
      severity: DiagnosticSeverity.Error,
      source: 'le',
      message: `${name}: line ${stop.line}: ${stop.reason}`,
    });
  }

  const shown = TextDocument.create('', 'le', 0, text);
  for (const { match, template } of hiddenMisspellings(analysis)) {
    if (match.file !== path) continue;
    diagnostics.push({
      range: { start: shown.positionAt(match.start), end: shown.positionAt(match.end) },
      severity: DiagnosticSeverity.Warning,
      source: 'le',
      message: `this sentence matches the built-in "* is *"; did you mean "${tight(template.text)}"?`,
    });
  }

  return diagnostics;
}
