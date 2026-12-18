---
space-uri: https://res.internal/space/34a87679fe6b359339ded457a040dea6c08f7106
tags: [repo/pkm]
layout: node.js
---
# [le-editor](https://res.internal/repo/34a87679fe6b359339ded457a040dea6c08f7106)

Language server and editor extensions for Logical English (files `.le`). It gives an editor error messages, spelling warnings, navigation and highlighting.

Logical English (LE) is a language for rules that people can read and a computer can run. You declare sentence templates. Then you write facts, rules and queries with those sentences. The [LE specification of eyemind](https://eyereasoner.github.io/eyemind/LE-SPEC) defines the language.

```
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

The answer to the query is `Alice is eligible for housing support.` To run a program, use [eyemind](https://github.com/eyereasoner/eyemind).

## Packages

- [`server/`](server/readme.md) (`le-language-server`): the LSP server (`server/dist/server.cjs`). Gives errors, spelling warnings, go-to-definition, find-references and semantic highlighting.
- [`vscode/`](vscode/readme.md) (`vscode-le`): the extension for VS Code.
- [`zed/`](zed/readme.md) (`zed-le`): the extension for Zed.

The grammar, highlight query and color palettes live in [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le).

## Install

There are no published packages yet. Build from a checkout. You need Node.js 22 or later and pnpm.

```sh
pnpm install
pnpm build
```

- **VS Code** (1.91 or later): run `pnpm install:vscode` and reload the VS Code window.
- **Zed** (needs Rust with target `wasm32-wasip2`): run `pnpm sync:zed`, link `zed/` into `~/.local/share/zed/extensions/installed/le`, and enable `"semantic_tokens": "full"` for `"Logical English"` in `~/.config/zed/settings.json`. See [`zed/readme.md`](zed/readme.md).
- **Other LSP editors:** run `node server/dist/server.cjs --stdio`.

## Develop

See [docs/development.md](docs/development.md).

## License

[MIT](LICENSE). `server/dist/third-party-notices.txt` and `vscode/dist/third-party-notices.txt` have the licenses of the bundled packages.
