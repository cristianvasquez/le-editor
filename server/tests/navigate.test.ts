import { describe, expect, it } from 'vitest';
import { type Analysis, definitionAt, type Match, referencesTo } from '../src/analysis';
import { analyzeFixture, fixture, offsetOf, readFile } from './helpers';

const eu = 'eu-council-voting-en.le';

describe('definitionAt', () => {
  it('gives the template of the sentence at the offset', () => {
    const analysis = analyzeFixture(eu);
    const offset = offsetOf(eu, 'a proposal has enough countries\n    if', 5);
    expect(definitionAt(analysis, fixture(eu), offset)).toMatchObject({
      file: fixture(eu),
      text: '*a proposal* has enough countries',
    });
  });

  it('gives the template itself for an offset in a template declaration', () => {
    const analysis = analyzeFixture(eu);
    const offset = offsetOf(eu, '*a proposal* can be blocked', 3);
    const template = definitionAt(analysis, fixture(eu), offset);
    expect(template).toMatchObject({
      text: '*a proposal* can be blocked',
      start: offsetOf(eu, '*a proposal* can be blocked'),
    });
  });

  it('gives null outside the sentences, and for another file', () => {
    const analysis = analyzeFixture(eu);
    expect(definitionAt(analysis, fixture(eu), 0)).toBeNull();
    expect(definitionAt(analysis, fixture('primer-en.le'), offsetOf(eu, 'a proposal has enough countries'))).toBeNull();
  });

  it('gives null in the comment before a template', () => {
    const name = 'cases/comment-before-template.le';
    expect(definitionAt(analyzeFixture(name), fixture(name), offsetOf(name, '*stars*', 2))).toBeNull();
  });

  it('gives the function template for a call with its last argument in brackets', () => {
    const name = 'cases/function-call.le';
    const analysis = analyzeFixture(name);
    const text = readFile(fixture(name));
    const call = analysis.matches.find((m) => text.slice(m.start, m.end) === 'the double of (2 + 1)');
    expect(call?.fills.map((fill) => fill && text.slice(fill.start, fill.end))).toEqual(['(2 + 1)']);
    const template = definitionAt(analysis, fixture(name), offsetOf(name, 'double of (2', 2));
    expect(template?.text).toBe('the double of *a number* is *a result*');
    for (const match of analysis.matches)
      expect([match.start, match.end]).toEqual([expect.any(Number), expect.any(Number)]);
  });

  it('gives one match for each occurrence of the same function call in one rule', () => {
    const name = 'cases/function-call.le';
    const analysis = analyzeFixture(name);
    const text = readFile(fixture(name));
    const calls = analysis.matches.filter((m) => text.slice(m.start, m.end) === 'the double of the thing');
    expect(calls.map((m) => m.start)).toEqual([
      offsetOf(name, 'the double of the thing'),
      text.lastIndexOf('the double of the thing'),
    ]);
    expect(calls[0].start).not.toBe(calls[1].start);
    expect(calls.every((m) => m.template?.text === 'the double of *a number* is *a result*')).toBe(true);
  });

  it('gives the smallest match with a template that contains the offset', () => {
    const ref = (start: number, end: number) => ({ file: '/w/t.le', start, end, text: 't' });
    const match = (start: number, end: number, template: Match['template']): Match => ({
      file: '/w/a.le',
      start,
      end,
      kind: 'clause',
      template,
      fills: [],
      builtinIs: false,
      words: [],
      copula: null,
    });
    const analysis: Analysis = {
      templates: [],
      errors: [],
      complete: true,
      matches: [match(0, 50, ref(1, 2)), match(10, 20, ref(3, 4)), match(12, 14, null)],
    };
    expect(definitionAt(analysis, '/w/a.le', 13)).toEqual(ref(3, 4));
    expect(definitionAt(analysis, '/w/a.le', 30)).toEqual(ref(1, 2));
  });
});

describe('referencesTo', () => {
  it('gives the matches of a template, also in other files', () => {
    const analysis = analyzeFixture('primer-what-if-en.le');
    const counts = new Map<string, number>();
    for (const m of analysis.matches)
      if (m.template)
        counts.set(
          `${m.template.file}:${m.template.start}`,
          (counts.get(`${m.template.file}:${m.template.start}`) ?? 0) + 1,
        );
    for (const template of analysis.templates) {
      const references = referencesTo(analysis, template);
      expect(references).toHaveLength(counts.get(`${template.file}:${template.start}`) ?? 0);
      expect(references.every((m) => m.template?.start === template.start && m.template.file === template.file)).toBe(
        true,
      );
    }
  });

  it('gives the sentences that use "*a proposal* is adopted"', () => {
    const analysis = analyzeFixture(eu);
    const template = analysis.templates.find((t) => t.text === '*a proposal* is adopted')!;
    const lines = referencesTo(analysis, template).map((m) => m.words.join(' '));
    expect(lines).toContain('a proposal is adopted');
    expect(lines).toContain('which proposal is adopted');
  });
});
