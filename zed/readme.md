# Logical English for Zed

Zed editor extension for Logical English (`.le`), part of [le-editor](../readme.md). Uses `le-language-server` for errors, spelling warnings, navigation and semantic highlighting, and [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le) for outline and bracket matching.

## Install

Install from a checkout of `le-editor` (needs Node.js 22+, pnpm, and Rust with target `wasm32-wasip2`):

1. At the root of `le-editor`, run:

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

## Limits

- The extension does not run programs.
- The outline does not show facts without a label, because a file can have hundreds of them.
- The colors are for a dark theme.

## Develop

See [docs/zed.md](../docs/zed.md).

## License

[MIT](LICENSE)
