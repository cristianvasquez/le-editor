import { resolve } from 'node:path';
import { analyze } from './analyze';
import type { Analysis, Input, ReadFile } from './types';

export interface FolderAnalysis {
  analysis: Analysis;
  /** The siblings that are analyzed with `main`, as normalized paths. */
  kept: string[];
}

// The quality of an analysis for main, as [rank, value]; less is better.
// Complete: the number of errors of main. Not complete, stopped in main: a
// later line of the stopping error is better. Stopped in another file: worst.
type Score = [number, number];
function score(analysis: Analysis, main: string): Score {
  if (analysis.complete) return [0, analysis.errors.filter((error) => error.file === main).length];
  const stop = analysis.errors.at(-1);
  if (stop?.file === main) return [1, -stop.line];
  return [2, 0];
}
const better = (a: Score, b: Score) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

/**
 * Analyzes `main` alone. When it has errors or is not complete, it tries each
 * sibling, in alphabetical order, as one more input, and keeps the siblings
 * that make the result of `main` better. It repeats the pass over the other
 * siblings until no sibling helps. A sibling that cannot be read is not kept.
 */
export function analyzeInFolder(main: Input, siblings: string[], readFile: ReadFile): FolderAnalysis {
  const mainPath = resolve(main.path);
  const first: Input = { path: mainPath, text: main.text };
  let best = analyze([first], readFile);
  let bestScore = score(best, mainPath);
  const kept: Input[] = [];
  const candidates = new Map<string, string>();
  for (const path of [...new Set(siblings.map((path) => resolve(path)))].filter((path) => path !== mainPath).sort()) {
    try {
      candidates.set(path, String(readFile(path)));
    } catch {
      // not kept
    }
  }
  const done = () => bestScore[0] === 0 && bestScore[1] === 0;
  let changed = true;
  while (changed && !done()) {
    changed = false;
    for (const [path, text] of candidates) {
      if (done()) break;
      const sibling = { path, text };
      const analysis = analyze([first, ...kept, sibling], readFile);
      const value = score(analysis, mainPath);
      if (better(value, bestScore)) {
        kept.push(sibling);
        candidates.delete(path);
        best = analysis;
        bestScore = value;
        changed = true;
      }
    }
  }
  return { analysis: best, kept: kept.map((input) => input.path) };
}
