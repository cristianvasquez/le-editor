// The colors of a .le text: the tree-sitter grammar and the highlight query of tree-sitter-le.
// Note: scripts/build.js aliases web-tree-sitter to its CommonJS entry for the standalone dist/server.cjs bundle.
import { Language, Parser, Query } from 'web-tree-sitter';
import { TOKEN_TYPES, typeOf } from './roles';

export { TOKEN_TYPES, typeOf } from './roles';

/** A token on one line. `type` is an index in TOKEN_TYPES. Offsets are in the text. */
export interface Token {
  line: number;
  character: number;
  length: number;
  type: number;
}

export interface Assets {
  /** web-tree-sitter.wasm */
  runtime: Uint8Array;
  /** The grammar, as WASM. */
  grammar: Uint8Array;
  /** The highlight query. */
  query: string;
}

/** Loads the grammar, and gives a function that makes the tokens of a text. */
export async function highlighter({ runtime, grammar, query: source }: Assets): Promise<(text: string) => Token[]> {
  await Parser.init({ wasmBinary: runtime });
  const language = await Language.load(grammar);
  const parser = new Parser();
  parser.setLanguage(language);
  const query = new Query(language, source);

  return (text) => {
    const tree = parser.parse(text);
    if (!tree) return [];
    try {
      const spans = query.captures(tree.rootNode).flatMap(({ name, node, patternIndex }) => {
        const type = typeOf(name);
        return type
          ? [{ start: node.startIndex, end: node.endIndex, patternIndex, type: TOKEN_TYPES.indexOf(type) }]
          : [];
      });
      // As in the editors: an inner node wins from an outer node, and for one node the later pattern wins.
      spans.sort((a, b) => b.end - b.start - (a.end - a.start) || a.patternIndex - b.patternIndex);
      const paint = new Uint8Array(text.length);
      for (const { start, end, type } of spans) paint.fill(type + 1, start, end);
      return tokens(text, paint);
    } finally {
      tree.delete();
    }
  };
}

// Equal neighbors make one token. A token does not contain a line end, or white space at its ends.
function tokens(text: string, paint: Uint8Array): Token[] {
  const result: Token[] = [];
  let line = 0;
  let lineStart = 0;
  for (let at = 0; at < text.length; ) {
    if (text[at] === '\n') {
      line++;
      lineStart = ++at;
      continue;
    }
    const type = paint[at];
    if (!type || /\s/.test(text[at])) {
      at++;
      continue;
    }
    let end = at + 1;
    while (end < text.length && text[end] !== '\n' && paint[end] === type) end++;
    const length = text.slice(at, end).trimEnd().length;
    result.push({ line, character: at - lineStart, length, type: type - 1 });
    at = end;
  }
  return result;
}
