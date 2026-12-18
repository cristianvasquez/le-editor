# Logical English for Zed

This package is the Zed extension for Logical English (`.le` files), part of [le-editor](../readme.md). It uses `le-language-server` for errors, navigation, and colors. It uses [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le) for the outline and brackets.

## Features

- **Errors and warnings:** Zed shows each wrong sentence and possible spelling errors.
- **Navigation:** go from a sentence to its template, or find all sentences that use a template.
- **Highlighting:** variables, values, numbers, negations, and the fixed words of a template have different colors.
- **Outline:** Zed lists sections, rules, and labeled facts.
- **Comments and brackets:** Zed comments lines with `%` and blocks with `/* */`. It matches `[ ]`, `( )`, and `*place*` stars.

## Install

The extension is not in the Zed extension registry. Build it from a checkout of `le-editor`. You need Node.js 22 or later, pnpm, and Rust with the target `wasm32-wasip2`.

1. At the root of `le-editor`, run `pnpm install`.
2. Run `pnpm build`.
3. Run `pnpm sync:zed`.
4. On Linux, link `zed/` into the Zed extensions folder:

   ```sh
   ln -sfn "$PWD/zed" ~/.local/share/zed/extensions/installed/le
   ```

   On macOS, link `zed/` to `~/Library/Application Support/Zed/extensions/installed/le`.

5. Add these lines to `~/.config/zed/settings.json`:

   ```json
   "languages": {
     "Logical English": { "semantic_tokens": "full" }
   }
   ```

Without the `semantic_tokens` setting, Zed shows no colors.

## Limits

- The extension does not run LE programs.
- The outline omits facts without a label, because a file can have hundreds of them.
- The colors are for a dark theme.

## Develop

See [docs/zed.md](../docs/zed.md).

## License

[MIT](LICENSE)
