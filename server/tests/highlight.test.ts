import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { colorsOf, type Palettes } from '../src/highlight/colors';
import { roleOf, TOKEN_TYPES, typeOf } from '../src/highlight/roles';

const grammar = resolve(import.meta.dirname, '../grammar');
const palettes: Palettes = JSON.parse(readFileSync(resolve(grammar, 'palettes.json'), 'utf8'));

/** The capture names of a query: "@name" outside strings and comments. */
function capturesOf(query: string): Set<string> {
  const names = new Set<string>();
  for (const line of query.split('\n')) {
    const code = line.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/;.*/, '');
    for (const [, name] of code.matchAll(/@([\w.]+)/g)) names.add(name);
  }
  return names;
}

describe('the roles', () => {
  it('give each token type to the capture "le" + the role with a capital', () => {
    for (const type of TOKEN_TYPES) {
      expect(`le${roleOf(type)[0].toUpperCase()}${roleOf(type).slice(1)}`).toBe(type);
      expect(typeOf(roleOf(type))).toBe(type);
    }
    expect(typeOf('variable.ordinal')).toBe('leVariable');
    expect(typeOf('punctuation.bracket')).toBe('lePunctuation');
    expect(typeOf('type.le')).toBeUndefined();
  });

  it('map each capture name of grammar/highlights.scm to a token type', () => {
    const captures = capturesOf(readFileSync(resolve(grammar, 'highlights.scm'), 'utf8'));
    expect(captures.size).toBeGreaterThanOrEqual(TOKEN_TYPES.length);
    for (const name of captures) expect(typeOf(name), name).toBeDefined();
    // Each token type has a capture.
    expect(new Set([...captures].map(typeOf))).toEqual(new Set(TOKEN_TYPES));
  });
});

describe('the colors', () => {
  it.each(Object.keys(palettes.palettes))('give each token type once, with a color, for the palette %s', (name) => {
    const colors = colorsOf(palettes, name);
    expect(colors.map((entry) => entry.type)).toEqual([...TOKEN_TYPES]);
    for (const entry of colors) {
      expect(entry.color).toMatch(/^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
      expect(entry.description).toMatch(/^Logical English: /);
    }
  });

  it('take italic, bold (font_weight >= 600) and background from the palette, and leave out the keys without a value', () => {
    const test: Palettes = {
      active: 't',
      common: {
        comment: { color: '#111111', font_style: 'italic' },
        function: { color: '#222222' },
        punctuation: { color: '#333333' },
      },
      palettes: {
        t: {
          about: 'test',
          variable: { color: '#444444', font_weight: 600, background_color: '#00000080' },
          short: { color: '#555555', font_weight: 500 },
          relation: { color: '#666666' },
          value: { color: '#777777' },
          number: { color: '#888888' },
          structure: { color: '#999999' },
          negation: { color: '#aaaaaa' },
          comment: { color: '#bbbbbb' },
        },
      },
    };
    const colors = colorsOf(test, 't');
    expect(colors[0]).toEqual({
      type: 'leVariable',
      description: 'Logical English: A place or a variable',
      color: '#444444',
      bold: true,
      background: '#00000080',
    });
    expect(colors[1]).toEqual({
      type: 'leShort',
      description: 'Logical English: The short name of a variable',
      color: '#555555',
    });
    expect(colors[9]).toEqual({
      type: 'leComment',
      description: 'Logical English: A comment',
      color: '#bbbbbb',
      italic: true,
    });
    expect(() => colorsOf(test, 'none')).toThrow(/no palette "none"/);
  });
});
