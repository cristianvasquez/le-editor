# Development of zed-le

The extension starts le-language-server with Node.js. The server gives the definitions, the references, the errors and the colors. The extension has no highlight query.

## Sync

`node scripts/sync.mjs` (or `pnpm sync:zed` at the root) reads the files of `../server/dist/` (or `$LE_LANGUAGE_SERVER/dist/`). It writes these files:

| File | Content |
|------|---------|
| `languages/le/semantic_token_rules.json` | The color of each token type |
| `extension.toml` | The `rev` of the grammar |
| `grammars/le.wasm` | The grammar |

The script also builds `extension.wasm` with `cargo build --release --target wasm32-wasip2`. The variable `LE_SERVER_PATH` puts the path of `server/dist/server.cjs` in the extension. The script uses the server of the main checkout (so a git worktree can disappear safely). Zed watches the folder and loads the extension.

## The server

The extension starts the server in this order:

1. **The setting `lsp.le-language-server.binary.path`:** Zed runs this program itself, with `binary.arguments`, and does not ask the extension. The file must be executable (`dist/server.cjs` is). Without arguments, the server uses `--stdio`.
2. **`le-language-server` on `PATH`:** the extension runs `le-language-server --stdio`. It runs the program directly, because the program can be a shell shim (pnpm).
3. **The server of a checkout:** the extension runs `node` with the path from `scripts/sync.mjs`.
4. **The npm package `le-language-server`:** a build without `LE_SERVER_PATH` installs the latest version. This works only after the publication of the package.

To change the server:

1. Change `server/`.
2. Run `pnpm --filter le-language-server build` (or `pnpm build` at the root).
3. Restart the server in Zed (`editor: restart language server`).

## Colors

The colors come from the palettes of `tree-sitter-le`. Building `server/` writes them to `server/dist/colors.json`. Do not edit `semantic_token_rules.json` by hand, because the next sync writes it again.

1. Change the palette in `../tree-sitter-le` and commit the change.
2. At the root of `le-editor`, run `pnpm update-plugins`.

## Grammar

Zed uses the grammar tree-sitter-le for the outline, the brackets and the overrides (`outline.scm`, `brackets.scm`, `overrides.scm`). `extension.toml` pins the grammar by its commit (`rev`). `scripts/sync.mjs` sets the `rev` that le-language-server uses.

The outline shows the sections with their names, the rules by their conclusion and their label, and the facts with a label. It also shows the quantity model and its scenarios.
