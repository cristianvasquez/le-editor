// The colors of the token types, from palettes.json of tree-sitter-le. scripts/build.mjs writes
// them for the active palette to dist/colors.json; the plugins read that file.
import { DESCRIPTIONS, roleOf, TOKEN_TYPES, type TokenType } from './roles';

/** The style of a role in palettes.json. */
export interface Style {
  color?: string;
  font_style?: string;
  font_weight?: number;
  background_color?: string;
}

/** The structure of palettes.json. */
export interface Palettes {
  active: string;
  common?: Record<string, Style>;
  palettes: Record<string, Record<string, Style | string>>;
}

/** An entry of dist/colors.json. A key without a value is left out. */
export interface Color {
  type: TokenType;
  description: string;
  color: string;
  italic?: true;
  bold?: true;
  background?: string;
}

/** The colors of the token types for a palette plus "common", in the order of TOKEN_TYPES. bold when font_weight >= 600. */
export function colorsOf({ common = {}, palettes }: Palettes, name: string): Color[] {
  const palette = palettes[name];
  if (!palette) throw new Error(`palettes.json has no palette "${name}"`);
  return TOKEN_TYPES.map((type) => {
    const role = roleOf(type);
    const own = palette[role];
    const style: Style = { ...common[role], ...(typeof own === 'object' ? own : {}) };
    if (!style.color) throw new Error(`the palette "${name}" gives no color to the role "${role}"`);
    return {
      type,
      description: DESCRIPTIONS[type],
      color: style.color,
      ...(style.font_style === 'italic' && { italic: true as const }),
      ...((style.font_weight ?? 0) >= 600 && { bold: true as const }),
      ...(style.background_color && { background: style.background_color }),
    };
  });
}
