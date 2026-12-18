# Logical English for Zed

Zed editor extension for Logical English (`.le`), part of [le-editor](../readme.md). Combines `le-language-server` (diagnostics, navigation, semantic highlighting) with [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le) (outline and bracket matching).

## Features

- **Errors and warnings:** highlights invalid sentences and likely template misspellings.
- **Navigation:** go to definition (sentence → template) and find references across the folder and included files.
- **Semantic highlighting:** distinct colors for variables, values, numbers, negations, and fixed template words.
- **Outline:** lists sections, rules, and labeled facts.
- **Comments and brackets:** `%` line comments, `/* */` block comments, and matching for `[ ]`, `( )`, and `*place*` stars.

## Install

Install from a checkout of `le-editor` (requires Node.js 22+, pnpm, and Rust with target `wasm32-wasip2`):

1. At the root of `le-editor`, build and symlink the extension (the extensions path below is for Linux; on macOS use `~/Library/Application Support/Zed/extensions/installed/le`):

   ```sh
   pnpm install
   pnpm build
   pnpm sync:zed
   ln -sfn "$PWD/zed" ~/.local/share/zed/extensions/installed/le
   ```

2. Add to `~/.config/zed/settings.json` (required for semantic colors):

   ```json
   "languages": {
     "Logical English": { "semantic_tokens": "full" }
   }
   ```

## Limitations

- Does not execute LE programs.
- Unlabeled facts are omitted from the outline to keep large files readable.
- Default token colors target dark themes.

## Develop

See [docs/zed.md](../docs/zed.md).

## License

[MIT](LICENSE)
