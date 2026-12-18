import { resolve } from 'node:path';
import type { Analysis, Match, TemplateRef } from './types';

const contains = (span: { start: number; end: number }, offset: number) => span.start <= offset && offset <= span.end;

/**
 * The template at an offset of a file. In a template declaration, that
 * template. Else the template of the smallest match that contains the offset
 * and has a template with a position. null when there is none.
 */
export function definitionAt(analysis: Analysis, path: string, offset: number): TemplateRef | null {
  const file = resolve(path);
  const declared = analysis.templates.find((template) => template.file === file && contains(template, offset));
  if (declared) return { file: declared.file, start: declared.start, end: declared.end, text: declared.text };
  let best: Match | null = null;
  for (const match of analysis.matches) {
    if (match.file !== file || !match.template || !contains(match, offset)) continue;
    if (!best || match.end - match.start < best.end - best.start) best = match;
  }
  return best?.template ?? null;
}

/** The matches whose template has the same file and start as `template`. */
export function referencesTo(analysis: Analysis, template: { file: string; start: number }): Match[] {
  const file = resolve(template.file);
  return analysis.matches.filter((match) => match.template?.file === file && match.template.start === template.start);
}
