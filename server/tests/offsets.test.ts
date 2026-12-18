import { describe, expect, it } from 'vitest';
import { mapOffset } from '../src/analysis';

describe('mapOffset', () => {
  const before = 'Ann is happy.\nBen likes tea.\n';
  const after = 'Ann is very happy.\nBen likes tea.\n';

  it('keeps an offset before the change', () => {
    expect(mapOffset(before, after, 0)).toBe(0);
    expect(mapOffset(before, after, 6)).toBe(6);
  });

  it('moves an offset at the point of an insertion with the text after it', () => {
    expect(mapOffset(before, after, 7)).toBe(after.indexOf('happy'));
  });

  it('moves an offset after the change by the change in length', () => {
    const ben = before.indexOf('Ben');
    expect(mapOffset(before, after, ben)).toBe(after.indexOf('Ben'));
    expect(mapOffset(before, after, before.length)).toBe(after.length);
    expect(mapOffset(after, before, after.indexOf('Ben'))).toBe(ben);
  });

  it('gives null inside the changed part', () => {
    const old = 'Ann is happy.';
    const changed = 'Ann is sad.';
    expect(mapOffset(old, changed, old.indexOf('appy'))).toBeNull();
    expect(mapOffset(old, changed, old.indexOf('.'))).toBe(changed.indexOf('.'));
  });

  it('keeps every offset for the same text, and gives null outside the text', () => {
    expect(mapOffset(before, before, 5)).toBe(5);
    expect(mapOffset(before, before, before.length)).toBe(before.length);
    expect(mapOffset(before, after, -1)).toBeNull();
    expect(mapOffset(before, after, before.length + 1)).toBeNull();
  });

  it('handles a deletion and CRLF text', () => {
    const old = 'a\r\nb\r\nc\r\n';
    const changed = 'a\r\nc\r\n';
    expect(mapOffset(old, changed, old.indexOf('c'))).toBe(changed.indexOf('c'));
    expect(mapOffset(old, changed, old.indexOf('b'))).toBeNull();
  });
});
