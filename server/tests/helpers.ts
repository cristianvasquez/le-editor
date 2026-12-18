import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type Analysis, analyze, type Input } from '../src/analysis';

export const fixtures = resolve(import.meta.dirname, 'fixtures');
export const fixture = (name: string) => resolve(fixtures, name);
export const readFile = (path: string) => readFileSync(path, 'utf8');
export const input = (name: string): Input => ({ path: fixture(name), text: readFile(fixture(name)) });
export const analyzeFixture = (...names: string[]): Analysis => analyze(names.map(input), readFile);
/** The offset of `needle` in a fixture, plus `delta`. */
export const offsetOf = (name: string, needle: string, delta = 0) => {
  const at = readFile(fixture(name)).indexOf(needle);
  if (at < 0) throw new Error(`${needle} is not in ${name}`);
  return at + delta;
};
