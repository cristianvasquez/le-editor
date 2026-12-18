import { beforeEach, describe, expect, it, vi } from 'vitest';

// A fake eyemind: the errors that the real one throws after the sentences
// are rare in Logical English text, so this test simulates them.
const script = vi.hoisted(() => ({ run: (_observe: any): void => {} }));
vi.mock('eyemind', () => ({
  compileLe: (_inputs: unknown, _io: unknown, options: { observe: unknown }) => script.run(options.observe),
}));

import { analyze } from '../src/analysis';

const token = (start: number, text: string) => ({ text, kind: 'word', start, end: start + text.length, line: 1 });
const sentence = {
  kind: 'clause',
  file: '/w/a.le',
  tokens: [token(0, 'x')],
  trace: [{ tokens: [token(0, 'x')], template: null, fills: [] }],
};
const thrown = Object.assign(new Error('/w/a.le: line 9: Logical English: after'), {
  reason: 'after',
  line: 9,
  file: '/w/a.le',
});
const run = () => analyze([{ path: '/w/a.le', text: 'x' }], () => '');

describe('analyze: errors thrown by eyemind', () => {
  beforeEach(() => {
    script.run = () => {};
  });

  it('ignores an error after the sentences when there are sentence errors', () => {
    script.run = (observe) => {
      observe.sentence(sentence);
      observe.error(Object.assign(new Error('x'), { reason: 'in a sentence', line: 1, file: '/w/a.le' }));
      throw thrown;
    };
    expect(run()).toMatchObject({ complete: true, errors: [{ file: '/w/a.le', line: 1, reason: 'in a sentence' }] });
  });

  it('reports an error after the sentences when there are no sentence errors', () => {
    script.run = (observe) => {
      observe.sentence(sentence);
      throw thrown;
    };
    const analysis = run();
    expect(analysis).toMatchObject({ complete: true, errors: [{ file: '/w/a.le', line: 9, reason: 'after' }] });
    expect(analysis.matches).toHaveLength(1);
  });

  it('reads file, line and reason from the message of an error without them', () => {
    script.run = () => {
      throw new Error('/w/b.le: line 3: Logical English: something');
    };
    expect(run()).toMatchObject({ complete: false, errors: [{ file: '/w/b.le', line: 3, reason: 'something' }] });
  });

  it('does not throw for an error of another kind', () => {
    script.run = () => {
      throw new TypeError('x is undefined');
    };
    expect(run()).toMatchObject({ complete: false, errors: [{ file: '/w/a.le', line: 1, reason: 'x is undefined' }] });
  });
});
