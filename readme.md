---
space-uri: https://res.internal/space/34a87679fe6b359339ded457a040dea6c08f7106
tags: [repo/pkm]
layout: node.js
---
# [le-editor](https://res.internal/repo/34a87679fe6b359339ded457a040dea6c08f7106)

Language server and editor extensions for Logical English (`.le` files), providing diagnostics, spelling warnings, navigation, and semantic highlighting.

Logical English (LE) is a language for rules that people can read and computers can execute. You declare sentence templates, then write facts, rules, and queries using those templates. See the [eyemind LE specification](https://eyereasoner.github.io/eyemind/LE-SPEC) for the language definition.

```le
the templates are:
*a person* is eligible for *a benefit*.
*a person* lives in *a place*.

the knowledge base housing includes:
Alice lives in Diemen.
a person is eligible for housing support
if the person lives in Diemen.

query eligibility is:
which person is eligible for which benefit.
```

The query evaluates to `Alice is eligible for housing support.` To run LE programs, use [eyemind](https://github.com/eyereasoner/eyemind).

## Features

- **Diagnostics:** reports each invalid sentence without stopping at the first error.
- **Spelling warnings:** flags sentences that fall back to built-in `* is *` due to a likely typo in a declared template.
- **Navigation:** go to definition (sentence → template) and find references (template → sentences across the folder and included files).
- **Semantic highlighting:** colors variables, short names, template relations, values, numbers, structure, negations, and comments—even in files with syntax errors.

## Packages

- [`server/`](server/readme.md) (`le-language-server`): standalone LSP server (`server/dist/server.cjs`).
- [`vscode/`](vscode/readme.md) (`vscode-le`): VS Code extension.
- [`zed/`](zed/readme.md) (`zed-le`): Zed extension.

The Tree-sitter grammar, highlight query, and color palettes live in [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le).

## Install

Packages are not published yet; build from a checkout. Requires Node.js 22+ and pnpm.

```sh
pnpm install
pnpm build
```

- **VS Code** (1.91+): run `pnpm install:vscode` and reload the VS Code window.
- **Zed** (requires Rust with target `wasm32-wasip2`): run `pnpm sync:zed`, symlink `zed/` into `~/.local/share/zed/extensions/installed/le` (Linux), and enable `"semantic_tokens": "full"` for `"Logical English"` in `~/.config/zed/settings.json`. See [`zed/readme.md`](zed/readme.md).
- **Other LSP editors:** run `node server/dist/server.cjs --stdio`.

## Develop

See [docs/development.md](docs/development.md).

## License

[MIT](LICENSE). `server/dist/third-party-notices.txt` and `vscode/dist/third-party-notices.txt` contain the licenses of bundled packages.
