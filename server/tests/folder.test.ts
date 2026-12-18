import { describe, expect, it } from 'vitest';
import { analyzeInFolder, definitionAt } from '../src/analysis';
import { fixture, input, readFile } from './helpers';

const rdf = ['rdf/mapping-en.le', 'rdf/rules-en.le', 'rdf/scenarios-en.le'].map(fixture);

describe('analyzeInFolder', () => {
  it('gives 0 errors for rdf/scenarios-en with its folder, and keeps only rules-en.le', () => {
    const { analysis, kept } = analyzeInFolder(input('rdf/scenarios-en.le'), rdf, readFile);
    expect(analysis.errors).toEqual([]);
    expect(analysis.complete).toBe(true);
    expect(kept).toEqual([fixture('rdf/rules-en.le')]);
  });

  it('makes rdf/mapping-en complete with its folder, and finds the template of a property in rules-en.le', () => {
    const { analysis, kept } = analyzeInFolder(input('rdf/mapping-en.le'), rdf, readFile);
    expect(analysis.complete).toBe(true);
    expect(analysis.errors).toEqual([]);
    expect(kept).toEqual([fixture('rdf/rules-en.le')]);
    const text = readFile(fixture('rdf/mapping-en.le'));
    const offset = text.indexOf('*a person* was born on *a date* is ex:birthDate') + '*a person* was '.length;
    const template = definitionAt(analysis, fixture('rdf/mapping-en.le'), offset);
    expect(template).toMatchObject({ file: fixture('rdf/rules-en.le'), text: '*a person* was born on *a date*' });
    expect(readFile(fixture('rdf/rules-en.le')).slice(template!.start, template!.end)).toBe(template!.text);
  });

  it('does not keep a sibling in another language', () => {
    const siblings = [fixture('primer-es.le'), fixture('rdf/rules-en.le')];
    const { kept } = analyzeInFolder(input('rdf/scenarios-en.le'), siblings, readFile);
    expect(kept).toEqual([fixture('rdf/rules-en.le')]);
  });

  it('completes a main that needs two siblings, with a second pass', () => {
    const two = ['cases/two/a-rules.le', 'cases/two/b-rules.le'].map(fixture);
    expect(analyzeInFolder(input('cases/two/mapping.le'), [], readFile).analysis.complete).toBe(false);
    const { analysis, kept } = analyzeInFolder(input('cases/two/mapping.le'), two, readFile);
    expect(analysis.complete).toBe(true);
    expect(analysis.errors).toEqual([]);
    expect(kept).toEqual([fixture('cases/two/b-rules.le'), fixture('cases/two/a-rules.le')]);
  });

  it('keeps no sibling when main has no errors', () => {
    const { analysis, kept } = analyzeInFolder(input('rdf/rules-en.le'), rdf, readFile);
    expect(kept).toEqual([]);
    expect(analysis.errors).toEqual([]);
  });

  it('skips main in the list of siblings, and a sibling that cannot be read', () => {
    const siblings = [fixture('rdf/scenarios-en.le'), fixture('rdf/missing.le'), fixture('rdf/rules-en.le')];
    const { kept } = analyzeInFolder(input('rdf/scenarios-en.le'), siblings, readFile);
    expect(kept).toEqual([fixture('rdf/rules-en.le')]);
  });
});
