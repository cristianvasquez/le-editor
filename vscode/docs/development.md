# Development of vscode-le

The extension is a client of le-language-server. It does three things:

- It contributes the language `le` (files `.le`).
- It starts the language server `dist/server.cjs` for the `.le` files on the disk (scheme `file`, transport ipc).
- It gives each token type its color.

The server registers the file watcher. The client adds none.

```sh
pnpm install
pnpm verify
pnpm smoke
```

## Where to change what

- **The colors and the highlight query:** change `palettes.json` or `queries/highlights.scm` in `../tree-sitter-le`. Then run `pnpm update-plugins` at the root of `le-editor`. See [docs/development.md](../../docs/development.md).
- **Definition, references, diagnostics and highlighting:** change `server/`.
- **Comments and brackets:** change `language-configuration.json` in `vscode/`.

Do not edit `semanticTokenTypes` or the colors in `package.json` by hand. `pnpm sync` writes them from `dist/colors.json` of le-language-server, and keeps all other keys. VS Code cannot show a background color for a token. The script reports such a color.

In `language-configuration.json`, `colorizedBracketPairs` is empty, because the bracket colors of VS Code would replace those of the palette. `*` and `'` do not close automatically, because `*` also multiplies and `'` is also an apostrophe.

## The server folder

`pnpm build` and `pnpm sync` read the files of `server/` from `$LE_LANGUAGE_SERVER`, or `../server` by default.

`pnpm build` bundles `src/extension.ts` to `dist/extension.js` and copies `dist/server.cjs` of the server. It also writes the licenses of the packages in these two files to `dist/third-party-notices.txt`. If a file of the server is missing, the build stops and prints the command to build it.

## Checks

`pnpm verify` runs these commands:

1. `pnpm typecheck` checks the types.
2. `pnpm build` builds the extension.
3. `pnpm test` runs `node scripts/sync.mjs --check`. It fails when `package.json` does not agree with `dist/colors.json` of the server.

`pnpm smoke` tests the extension in a real VS Code. `pnpm verify` does not run it. The tests are in `tests/smoke/suite.ts`. They check definition, references, highlighting, and the diagnostics of a file with two wrong sentences.

- **Display:** VS Code starts headless (`--ozone-platform=headless`, no `DISPLAY` or `WAYLAND_DISPLAY`).
- **Files:** the user data, the extensions folder and the workspace are new temporary folders. The workspace is a copy of `tests/fixtures` and the file `cases/two-errors.le`. The test does not use the VS Code windows or the settings of the user.
- **End:** VS Code runs in a new process group. At the end, and on SIGINT (Ctrl-C), SIGTERM or SIGHUP, the script stops only that group. Then it removes the temporary folders. The test fails when a process of the group is left.
- **Program:** the script uses `/usr/share/code/code` (the Electron program, not the `code` script). To use another program, set `LE_VSCODE`.

## Package

`pnpm package` makes `dist/vscode-le.vsix`. `pnpm install-extension` makes this file and installs it with `code --install-extension`. `.vscodeignore` keeps only these files:

- `dist/extension.js`, `dist/server.cjs` and `dist/third-party-notices.txt`
- `package.json` and `language-configuration.json`
- `readme.md` and `LICENSE`
