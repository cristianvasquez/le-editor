import { describe, expect, it } from 'vitest';
import { analyze, hiddenMisspellings } from '../src/analysis';
import { analyzeFixture, fixture, readFile } from './helpers';

describe('hiddenMisspellings', () => {
  it('finds "which proposal is adoptd" with the template "*a proposal* is adopted"', () => {
    const found = hiddenMisspellings(analyzeFixture('cases/misspelled.le'));
    expect(found).toHaveLength(1);
    expect(found[0].match.words.join(' ')).toBe('which proposal is adoptd');
    expect(found[0].template.text).toBe('*a proposal* is adopted');
  });

  it.each([
    'eu-council-voting-en.le',
    'diemen-social-assistance-en.le',
    'primer-en.le',
    'primer-es.le',
    'primer-what-if-en.le',
    'rdf/rules-en.le',
  ])('finds nothing in %s', (name) => {
    expect(hiddenMisspellings(analyzeFixture(name))).toEqual([]);
  });

  it('takes a template with more places, and not a word with an edit distance of 3 or more', () => {
    const text = (query: string) => `the target language is: prolog.

the templates are:
    *a proposal* is adopted by *a body*.

the knowledge base votes includes:

clean-air is adopted by the council.

query result is:
    ${query}.
`;
    const found = (query: string) => {
      const analysis = analyze([{ path: fixture('cases/virtual.le'), text: text(query) }], readFile);
      return hiddenMisspellings(analysis).length;
    };
    expect(found('which proposal is adoptd by which body')).toBe(1);
    expect(found('which proposal is adoptd bye which body')).toBe(0);
    expect(found('which proposal is adopxyz')).toBe(0);
    expect(found('which proposal is adoptd')).toBe(0);
  });

  it('does not take the copula or a fixed word of less than 4 characters: "the amount is 5" is not "* has *"', () => {
    const text = `the target language is: prolog.

the templates are:
    *a person* has *a thing*,
    *a proposal* is adopted,
    *a person* is in *a room*.

the knowledge base k includes:

clean-air is adopted.

query result is:
    which proposal is adoptd.

scenario s is:
    the amount is 5.
    Ann is on the moon.
`;
    const analysis = analyze([{ path: fixture('cases/virtual.le'), text }], readFile);
    expect(analysis.errors).toEqual([]);
    const words = (m: { words: string[] }) => m.words.join(' ');
    expect(analysis.matches.find((m) => words(m) === 'the amount is 5')).toMatchObject({ builtinIs: true, copula: 2 });
    expect(analysis.matches.find((m) => words(m) === 'ann is on the moon')).toMatchObject({
      builtinIs: true,
      copula: 1,
    });
    expect(hiddenMisspellings(analysis).map((f) => [words(f.match), f.template.text])).toEqual([
      ['which proposal is adoptd', '*a proposal* is adopted'],
    ]);
  });

  it('finds the copula at the end of a German verb-final condition', () => {
    const text = `die Zielsprache ist: prolog.

die Vorlagen sind:
    *eine Regel* gilt,
    *eine Person* zahlt *einen Betrag*.

die Wissensbasis k enthält:

eine Person zahlt einen Betrag
    wenn der Betrag 5 ist.
`;
    const analysis = analyze([{ path: fixture('cases/virtual.le'), text }], readFile);
    expect(analysis.errors).toEqual([]);
    expect(analysis.matches.find((m) => m.words.join(' ') === 'der betrag 5 ist')).toMatchObject({
      builtinIs: true,
      copula: 3,
    });
    expect(hiddenMisspellings(analysis)).toEqual([]);
  });

  it('needs exactly one different word and a template with the same number of fixed words', () => {
    const text = `the target language is: prolog.

the templates are:
    *a proposal* is adopted.

the knowledge base votes includes:

clean-air is adopted.

query result is:
    which proposal is adopted.

query other is:
    which proposal is adoptd.

query third is:
    which proposal is adoptedd now.
`;
    const found = hiddenMisspellings(analyze([{ path: fixture('cases/virtual.le'), text }], readFile));
    expect(found.map((f) => f.match.words.join(' '))).toEqual(['which proposal is adoptd']);
  });
});
