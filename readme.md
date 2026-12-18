---
space-uri: https://res.internal/space/34a87679fe6b359339ded457a040dea6c08f7106
tags: [repo/pkm]
layout: node.js
---
# [le-editor](https://res.internal/repo/34a87679fe6b359339ded457a040dea6c08f7106)

This repository contains the language server and editor extensions for Logical English (`.le` files). They give an editor error messages, spelling warnings, navigation, and highlighting.

Logical English (LE) is a language for rules that people can read and computers can run. You declare sentence templates. Then you write facts, rules, and queries with those templates. The [eyemind LE specification](https://eyereasoner.github.io/eyemind/LE-SPEC) defines the language.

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

The answer to the query is `Alice is eligible for housing support.` To run an LE program, use [eyemind](https://github.com/eyereasoner/eyemind).

## Features

- **Errors:** the server reports each wrong sentence and continues after the first error.
- **Spelling warnings:** the server warns when a sentence differs from a declared template by a small spelling error.
- **Navigation:** go from a sentence to its template, or find all sentences that use a template.
- **Highlighting:** the server sends semantic tokens for variables, values, numbers, negations, and template words. Highlighting also works in a file with errors.

## Packages

- [`server/`](server/readme.md) (`le-language-server`): the standalone LSP server (`server/dist/server.cjs`).
- [`vscode/`](vscode/readme.md) (`vscode-le`): the extension for VS Code.
- [`zed/`](zed/readme.md) (`zed-le`): the extension for Zed.

The grammar, highlight query, and color palettes live in [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le).

## Install

No published package exists yet. Build the packages from a checkout. You need Node.js 22 or later and pnpm.

1. Install the dependencies:

   ```sh
   pnpm install
   ```

2. Build the server and the VS Code extension:

   ```sh
   pnpm build
   ```

Then set up your editor:

- **VS Code (1.91 or later):** run `pnpm install:vscode`. Then reload the VS Code window.
- **Zed:** you need Rust with the target `wasm32-wasip2`. Follow the steps in [`zed/readme.md`](zed/readme.md).
- **Other LSP editors:** run `node server/dist/server.cjs --stdio`.

## Develop

See [docs/development.md](docs/development.md).

## License

[MIT](LICENSE). The files `server/dist/third-party-notices.txt` and `vscode/dist/third-party-notices.txt` list the licenses of the bundled packages.
