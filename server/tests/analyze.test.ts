import { describe, expect, it } from 'vitest';
import { analyze } from '../src/analysis';
import { analyzeFixture, fixture, fixtures, input, readFile } from './helpers';

const declared = (name: string) => analyzeFixture(name).matches.filter((match) => match.template !== null);

describe('analyze: the examples', () => {
  it.each([
    ['eu-council-voting-en.le', 19],
    ['diemen-social-assistance-en.le', 37],
    ['primer-en.le', 89],
    ['primer-es.le', 89],
    ['primer-what-if-en.le', 91],
    ['rdf/rules-en.le', 11],
  ])('%s has %i matches with a declared template and no errors', (name, count) => {
    const analysis = analyzeFixture(name);
    expect(analysis.errors).toEqual([]);
    expect(analysis.complete).toBe(true);
    expect(declared(name)).toHaveLength(count);
  });

  it('gives the matches of an included file with the path of that file', () => {
    const files = new Set(declared('primer-what-if-en.le').map((match) => match.file));
    expect(files).toEqual(new Set([fixture('primer-what-if-en.le'), fixture('primer-en.le')]));
  });

  it('gives the source text of each template and the position of each fill', () => {
    const analysis = analyzeFixture('eu-council-voting-en.le');
    const text = readFile(fixture('eu-council-voting-en.le'));
    expect(analysis.templates.map((t) => t.text)).toContain('*a proposal* has *a number* countries in favour');
    for (const template of analysis.templates) expect(text.slice(template.start, template.end)).toBe(template.text);
    const match = analysis.matches.find(
      (m) => text.slice(m.start, m.end) === 'the proposal has a number countries in favour',
    );
    expect(match?.template?.text).toBe('*a proposal* has *a number* countries in favour');
    expect(match?.fills.map((fill) => fill && text.slice(fill.start, fill.end))).toEqual(['the proposal', 'a number']);
  });

  it('marks the built-in "* is *" and the "A is B" without a template', () => {
    const builtin = analyzeFixture('rdf/rules-en.le').matches.filter((m) => m.template === null);
    expect(builtin.length).toBeGreaterThan(0);
    expect(builtin.every((m) => !m.builtinIs)).toBe(true); // "is before", "is an adult", "days after"
    const misspelled = analyzeFixture('cases/misspelled.le').matches.find(
      (m) => m.words.join(' ') === 'which proposal is adoptd',
    );
    expect(misspelled).toMatchObject({ template: null, builtinIs: true });
  });
});

describe('analyze: errors', () => {
  it('reports three wrong sentences in one file, each with its line', () => {
    const analysis = analyzeFixture('cases/three-errors.le');
    expect(analysis.complete).toBe(true);
    expect(analysis.errors).toEqual([
      { file: fixture('cases/three-errors.le'), line: 10, reason: 'no template matches "Ben is hapy"' },
      { file: fixture('cases/three-errors.le'), line: 12, reason: 'no template matches "Carl likse coffee"' },
      { file: fixture('cases/three-errors.le'), line: 13, reason: 'no template matches "Dan lieks water"' },
    ]);
    expect(analysis.matches.map((m) => m.words.join(' '))).toEqual(['ann is happy', 'ann likes tea']);
  });

  it('is not complete when an error stops the compilation before the sentences', () => {
    const analysis = analyzeFixture('cases/unclosed.le');
    expect(analysis.complete).toBe(false);
    expect(analysis.matches).toEqual([]);
    expect(analysis.errors).toEqual([
      { file: fixture('cases/unclosed.le'), line: 4, reason: 'a place in a template needs a closing *' },
    ]);
  });

  it('gives 24 errors for rdf/scenarios-en alone', () => {
    const analysis = analyzeFixture('rdf/scenarios-en.le');
    expect(analysis.complete).toBe(true);
    expect(analysis.errors).toHaveLength(24);
  });

  it('is not complete for rdf/mapping-en alone', () => {
    const analysis = analyzeFixture('rdf/mapping-en.le');
    expect(analysis.complete).toBe(false);
    expect(analysis.errors).toEqual([
      { file: fixture('rdf/mapping-en.le'), line: 25, reason: 'no template is "*a person* was born on *a date*"' },
    ]);
  });

  it('reports an include that cannot be read, and does not throw', () => {
    const text = 'the target language is: prolog.\n\nthe knowledge base k includes these resources:\n    missing.\n';
    const analysis = analyze([{ path: fixture('cases/virtual.le'), text }], readFile);
    expect(analysis.complete).toBe(false);
    expect(analysis.errors).toHaveLength(1);
    expect(analysis.errors[0]).toMatchObject({ file: fixture('cases/virtual.le'), line: 3 });
  });

  it('does not throw for text that is not Logical English', () => {
    const analysis = analyze([{ path: fixture('cases/noise.le'), text: '*** "unclosed\n\0 if if if.' }], readFile);
    expect(analysis.complete).toBe(false);
    expect(analysis.errors.length).toBeGreaterThan(0);
  });

  it('gives no templates and no sentences for a quantity model', () => {
    const analysis = analyze([{ path: fixture('cases/model.le'), text: 'model m\n\nx = 1 m\n' }], readFile);
    expect(analysis.templates).toEqual([]);
    expect(analysis.matches).toEqual([]);
  });
});

describe('analyze: text and paths', () => {
  it('gives the same positions for CRLF text', () => {
    const lf = input('eu-council-voting-en.le');
    const crlf = { path: lf.path, text: lf.text.replace(/\n/g, '\r\n') };
    const analysis = analyze([crlf], readFile);
    expect(analysis.errors).toEqual([]);
    expect(analysis.matches.filter((m) => m.template)).toHaveLength(19);
    const slices = (text: string, spans: Array<{ start: number; end: number }>) =>
      spans.map((span) => text.slice(span.start, span.end).replace(/\r\n/g, '\n'));
    const plain = analyze([lf], readFile);
    expect(slices(crlf.text, analysis.matches)).toEqual(slices(lf.text, plain.matches));
    expect(slices(crlf.text, analysis.templates)).toEqual(slices(lf.text, plain.templates));
    expect(analysis.templates.map((t) => t.text)).toEqual(plain.templates.map((t) => t.text));
  });

  it('gives the template after a comment its own position', () => {
    const analysis = analyzeFixture('cases/comment-before-template.le');
    const text = readFile(fixture('cases/comment-before-template.le'));
    expect(analysis.templates).toHaveLength(1);
    const [template] = analysis.templates;
    expect(template.text).toBe('*a person* is happy');
    expect(template.start).toBe(text.indexOf('*a person* is happy'));
    expect(analysis.matches[0].template).toMatchObject({ start: template.start });
  });

  it('gives one normalized path to a file that is included through ../ and is also an input', () => {
    const alone = analyzeFixture('cases/sub/uses-shared.le');
    expect(alone.templates.map((t) => t.file)).toEqual([fixture('cases/shared.le')]);
    expect(alone.matches[0].template?.file).toBe(fixture('cases/shared.le'));
    const both = analyzeFixture('cases/sub/uses-shared.le', 'cases/shared.le');
    expect(both.errors).toEqual([]);
    expect(both.templates).toEqual(alone.templates);
    expect(both.matches).toEqual(alone.matches);
  });

  it('normalizes the paths of the inputs', () => {
    const shared = input('cases/shared.le');
    const analysis = analyze([{ path: `${fixtures}/cases/sub/../shared.le`, text: shared.text }], readFile);
    expect(analysis.templates[0].file).toBe(fixture('cases/shared.le'));
  });
});
