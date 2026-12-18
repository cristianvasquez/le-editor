import { resolve } from 'node:path';
import { compileLe, type LeTemplate, type LeToken } from 'eyemind';
import type { Analysis, Input, LeError, Match, ReadFile, Span, Template, TemplatePart, TemplateRef } from './types';

const spanOf = (tokens: LeToken[]): Span => ({ start: tokens[0].start, end: tokens[tokens.length - 1].end });
const hasSpan = (token: LeToken) => typeof token?.start === 'number' && typeof token.end === 'number';

// eyemind reads "the double of (N + 1)" as a call with a token "(…)" that has
// no position. The position of that token is the bracketed part of the
// sentence after the token before it. The span of a list of tokens is from
// the first to the last token with a position; null when there is none.
function spanner(entryTokens: LeToken[], sentenceTokens: LeToken[]): (tokens: unknown) => Span | null {
  const found = new Map<LeToken, Span>();
  entryTokens.forEach((token, i) => {
    if (hasSpan(token) || i === 0 || !hasSpan(entryTokens[i - 1])) return;
    const open = sentenceTokens.indexOf(entryTokens[i - 1]) + 1;
    if (open === 0 || sentenceTokens[open]?.text !== '(') return;
    let depth = 0;
    for (let at = open; at < sentenceTokens.length; at++) {
      if (sentenceTokens[at].text === '(') depth++;
      if (sentenceTokens[at].text === ')' && --depth === 0) {
        found.set(token, { start: sentenceTokens[open].start, end: sentenceTokens[at].end });
        return;
      }
    }
  });
  return (tokens) => {
    if (!Array.isArray(tokens)) return null;
    const spans = (tokens as LeToken[])
      .map((token) => (hasSpan(token) ? token : found.get(token)))
      .filter((span) => span !== undefined);
    return spans.length ? { start: spans[0].start, end: spans[spans.length - 1].end } : null;
  };
}
const lower = (token: LeToken) => (token.kind === 'word' ? (token.folded ?? token.text.toLowerCase()) : token.text);

// A quantity model ("model NAME" after the comments, or after a first line
// that declares the language) is expanded by eyemind to another text. Its
// positions do not agree with the file. The test is that of eyemind's isLeModel,
// which the package does not export.
const LEADING_COMMENTS = /^\s*(?:[%#][^\n]*\n\s*)*/;
const MODEL = /^model(?:\s|$)/;
function isModel(text: string): boolean {
  const first = text.replace(LEADING_COMMENTS, '');
  if (MODEL.test(first)) return true;
  const end = first.indexOf('\n');
  return end >= 0 && MODEL.test(first.slice(end + 1).replace(LEADING_COMMENTS, ''));
}

// "* is *" of LE and its translations: a place, one word, a place.
function isBuiltinIs(template: LeTemplate | null): boolean {
  if (!template) return true;
  const [a, b, c] = template.parts;
  return Boolean(template.builtin) && template.parts.length === 3 && 'place' in a && 'word' in b && 'place' in c;
}

// The copula of "* is *" and of "A is B" is the one token in no fill. The
// fills are slices of the same token objects. In the verb-final order of Dutch
// and German ("der Betrag 5 ist") it is the last token.
function copulaOf(tokens: LeToken[], fills: unknown[]): number | null {
  const filled = new Set(fills.flatMap((fill) => (Array.isArray(fill) ? fill : [])));
  const free = tokens.flatMap((token, i) => (filled.has(token) ? [] : [i]));
  return free.length === 1 ? free[0] : null;
}

const partsOf = (template: LeTemplate): TemplatePart[] =>
  template.parts.map((part) =>
    'place' in part
      ? { place: true, name: part.name }
      : part.alternate
        ? { word: part.word, alternate: part.alternate }
        : { word: part.word },
  );

/** The error of eyemind as file, line and reason. */
function errorOf(error: unknown, fileOf: (raw: string) => string, fallback: string): LeError {
  const e = error as { reason?: unknown; line?: unknown; file?: unknown; message?: unknown };
  if (typeof e?.reason === 'string' && typeof e.line === 'number') {
    return { file: fileOf(String(e.file ?? fallback)), line: e.line, reason: e.reason };
  }
  const message = typeof e?.message === 'string' ? e.message : String(error);
  const parsed = /^(.+?): line (\d+): [^:]+: ([\s\S]*)$/.exec(message);
  if (parsed) return { file: fileOf(parsed[1]), line: Number(parsed[2]), reason: parsed[3] };
  return { file: fallback, line: 1, reason: message };
}

/**
 * Compiles the inputs with the patched eyemind and returns the declared
 * templates, the template of each sentence, and all errors. It does not throw
 * for wrong Logical English text.
 */
export function analyze(inputs: Input[], readFile: ReadFile): Analysis {
  const normalized = inputs.map((input) => ({ path: resolve(input.path), text: input.text }));
  const texts = new Map(normalized.map((input) => [input.path, input.text]));
  const fileOf = (raw: string) => resolve(raw);
  const fallback = normalized[0]?.path ?? '';

  const templates: Template[] = [];
  const matches: Match[] = [];
  const sentenceErrors: LeError[] = [];
  let inLoop = false;

  const refOf = (template: LeTemplate): TemplateRef | null => {
    if (!template.tokens?.length || !template.file) return null;
    const file = fileOf(template.file);
    const { start, end } = spanOf(template.tokens);
    return { file, start, end, text: texts.get(file)?.slice(start, end) ?? template.text ?? '' };
  };

  // An include can name an input, or a file that is already read, with
  // another path (for example through "../"). Its text is given once.
  const io = {
    readFile(raw: string): string {
      const path = resolve(raw);
      if (texts.has(path)) return '';
      const text = String(readFile(path));
      texts.set(path, text);
      return text;
    },
  };

  if (normalized.length === 0) return { templates, matches, errors: [], complete: true };

  try {
    compileLe(
      normalized.map((input) => [input.text, input.path]),
      io,
      {
        observe: {
          templates(list) {
            for (const template of list) {
              const ref = refOf(template);
              if (ref) templates.push({ ...ref, parts: partsOf(template) });
            }
          },
          sentence({ kind, trace, tokens, file }) {
            if (kind !== 'property') inLoop = true;
            for (const entry of trace) {
              const span = spanner(entry.tokens, tokens);
              const sentence = span(entry.tokens);
              if (!sentence) continue;
              const { start, end } = sentence;
              matches.push({
                file: fileOf(file),
                start,
                end,
                kind,
                template: entry.template ? refOf(entry.template) : null,
                fills: entry.fills.map(span),
                builtinIs: isBuiltinIs(entry.template),
                words: entry.tokens.map(lower),
                copula: isBuiltinIs(entry.template) ? copulaOf(entry.tokens, entry.fills) : null,
              });
            }
          },
          error(error) {
            inLoop = true;
            sentenceErrors.push(errorOf(error, fileOf, fallback));
          },
        },
      },
    );
  } catch (error) {
    const thrown = errorOf(error, fileOf, fallback);
    if (!inLoop) return { templates: declared(), matches, errors: [...sentenceErrors, thrown], complete: false };
    // An error after the sentences can be a consequence of a sentence error.
    if (sentenceErrors.length === 0) sentenceErrors.push(thrown);
  }
  return { templates: declared(), matches, errors: sentenceErrors, complete: true };

  // eyemind reports no sentences for a model; its templates have wrong positions.
  function declared(): Template[] {
    return normalized.some((input) => isModel(input.text)) ? [] : templates;
  }
}
