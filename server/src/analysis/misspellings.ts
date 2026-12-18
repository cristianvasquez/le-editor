import type { Analysis, Match, Template, TemplatePart } from './types';

export interface HiddenMisspelling {
  match: Match;
  template: Template;
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

// The words match the parts when each place takes one word or more, and each
// fixed word is equal, except exactly one that has an edit distance of 1 or 2.
// That fixed word has 4 characters or more, and the word of the sentence is
// not the copula of the sentence: "the amount is 5" is not "* has *".
const MIN_LENGTH = 4;
function matchesWithOneTypo(parts: TemplatePart[], words: string[], copula: number | null): boolean {
  const visit = (i: number, j: number, typo: boolean): boolean => {
    if (i === parts.length) return j === words.length && typo;
    if (j === words.length) return false;
    const part = parts[i];
    if ('place' in part) {
      for (let k = j + 1; k <= words.length; k++) if (visit(i + 1, k, typo)) return true;
      return false;
    }
    const word = words[j];
    const fixed = [part.word.toLowerCase(), ...(part.alternate ? [part.alternate.toLowerCase()] : [])];
    if (fixed.includes(word)) return visit(i + 1, j + 1, typo);
    if (typo || j === copula || !/\p{L}/u.test(word)) return false;
    const distance = Math.min(...fixed.filter((f) => f.length >= MIN_LENGTH).map((f) => editDistance(f, word)));
    return distance >= 1 && distance <= 2 && visit(i + 1, j + 1, true);
  };
  return visit(0, 0, false);
}

/**
 * The sentences that eyemind reads with "* is *" (or as "A is B" without a
 * template) but that match a declared template with one fixed word misspelled.
 */
export function hiddenMisspellings(analysis: Analysis): HiddenMisspelling[] {
  const found: HiddenMisspelling[] = [];
  for (const match of analysis.matches) {
    if (!match.builtinIs) continue;
    const template = analysis.templates.find((t) => matchesWithOneTypo(t.parts, match.words, match.copula));
    if (template) found.push({ match, template });
  }
  return found;
}
