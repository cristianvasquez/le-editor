// The semantic token types, one for each role of the highlight query of tree-sitter-le.
// The rule: the capture "variable" gives the type "leVariable" ("le" + the role with a capital).
// scripts/build.js writes their colors to dist/colors.json.
export const TOKEN_TYPES = [
  'leVariable',
  'leShort',
  'leRelation',
  'leValue',
  'leNumber',
  'leStructure',
  'leNegation',
  'leFunction',
  'lePunctuation',
  'leComment',
] as const;
export type TokenType = (typeof TOKEN_TYPES)[number];

/** The descriptions of the token types, for the plugins (semanticTokenTypes of VS Code). */
export const DESCRIPTIONS: Record<TokenType, string> = {
  leVariable: 'Logical English: A place or a variable',
  leShort: 'Logical English: The short name of a variable',
  leRelation: 'Logical English: The fixed words of a template',
  leValue: 'Logical English: A name or a text',
  leNumber: 'Logical English: A number or a date',
  leStructure: 'Logical English: A header, connective or operator',
  leNegation: 'Logical English: A negation',
  leFunction: 'Logical English: A built-in function',
  lePunctuation: 'Logical English: Punctuation',
  leComment: 'Logical English: A comment',
};

/** The role of a token type: "leVariable" gives "variable". */
export function roleOf(type: TokenType): string {
  return type[2].toLowerCase() + type.slice(3);
}

const BY_ROLE = new Map<string, TokenType>(TOKEN_TYPES.map((type) => [roleOf(type), type]));

/** The type of a capture. "variable.ordinal" falls back to "variable". undefined when no name fits. */
export function typeOf(capture: string): TokenType | undefined {
  for (let name = capture; name; name = name.slice(0, Math.max(name.lastIndexOf('.'), 0))) {
    const type = BY_ROLE.get(name);
    if (type) return type;
  }
  return undefined;
}
