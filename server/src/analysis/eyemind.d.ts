// eyemind 1.0.1 has no types. These are the parts that src/analysis uses,
// with the additions of patches/eyemind@1.0.1.patch.
declare module 'eyemind' {
  export interface LeToken {
    text: string;
    kind: string;
    start: number;
    end: number;
    line: number;
    folded?: string;
  }
  export type LeTemplatePart =
    | { word: string; text: string; alternate?: string | null }
    | { place: true; name: string };
  export interface LeTemplate {
    parts: LeTemplatePart[];
    text?: string;
    name?: string;
    arity?: number;
    builtin?: boolean;
    /** Only a declared template has tokens and a file. */
    tokens?: LeToken[];
    file?: string;
  }
  export interface LeTraceEntry {
    tokens: LeToken[];
    template: LeTemplate | null;
    fills: unknown[];
  }
  export interface LeSentence {
    kind: string;
    trace: LeTraceEntry[];
    tokens: LeToken[];
    file: string;
  }
  export interface LeObserver {
    templates?(templates: LeTemplate[]): void;
    sentence?(sentence: LeSentence): void;
    error?(error: unknown): void;
  }
  export function compileLe(
    inputs: Array<[string, string]>,
    io?: { readFile?(path: string): string } | null,
    options?: { observe?: LeObserver },
  ): unknown;
}
