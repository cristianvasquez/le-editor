/** A document to analyze. `path` is absolute. */
export interface Input {
  path: string;
  text: string;
}

/** Reads an included file. It gets a normalized absolute path. */
export type ReadFile = (path: string) => string;

/** Offsets in the text of a file: `start` is inclusive, `end` is exclusive. */
export interface Span {
  start: number;
  end: number;
}

/** The position and the source text of a declared template. */
export interface TemplateRef extends Span {
  file: string;
  text: string;
}

export type TemplatePart = { word: string; alternate?: string } | { place: true; name: string };

/** A template that a file of the analysis declares. */
export interface Template extends TemplateRef {
  parts: TemplatePart[];
}

/** One sentence, or one part of a sentence, and the template that it uses. */
export interface Match extends Span {
  file: string;
  /** The kind of the item of eyemind: clause, query, scenario clause, property, ... */
  kind: string;
  /** null for a built-in template, the template "X is a T", and "A is B" without a template. */
  template: TemplateRef | null;
  /** One entry for each place of the template. null when eyemind gives no tokens for the place. */
  fills: Array<Span | null>;
  /** true for the built-in template "* is *" in any language, and for "A is B" without a template. */
  builtinIs: boolean;
  /** The words of the sentence, in lower case. */
  words: string[];
  /** For a match with `builtinIs`: the index in `words` of the copula ("is", "es", ...), the one word in no fill. Else null. */
  copula: number | null;
}

export interface LeError {
  file: string;
  line: number;
  reason: string;
}

export interface Analysis {
  templates: Template[];
  matches: Match[];
  errors: LeError[];
  /** false when an error stopped the compilation before the sentences. */
  complete: boolean;
}
