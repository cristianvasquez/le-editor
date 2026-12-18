# Logical English for VS Code

Write Logical English (`.le`) in VS Code with diagnostics, navigation, and semantic highlighting.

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

- **Errors and warnings:** shows invalid sentences and likely template misspellings in the Problems panel.
- **Go to Definition (`F12`):** jump from a sentence to its template declaration.
- **Peek References (`Shift+F12`):** find all sentences using a template across the folder and included files.
- **Semantic highlighting:** distinct colors for variables, values, numbers, negations, and fixed template words.
- **Comments and brackets:** line comments (`%`), block comments (`/* */`), and auto-closing `[`, `(`, and `"`.

## Install

The extension is not published on the Marketplace yet. Build it from a checkout of [le-editor](https://github.com/cristianvasquez/le-editor) (requires VS Code 1.91+, Node.js 22+, and pnpm):

1. At the root of `le-editor`, run `pnpm install` and `pnpm build`.
2. Run `pnpm install:vscode`.
3. Reload the VS Code window.

## Limitations

- Does not execute LE programs.
- Unsaved/untitled buffers not on disk do not receive diagnostics, navigation, or highlighting; save the file first.
- Default token colors target dark themes.

## Related projects

- [le-editor](https://github.com/cristianvasquez/le-editor): monorepo containing `server/`, `vscode/`, and `zed/`.
- [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le): Tree-sitter grammar, highlight query, and color palettes.

## Develop

See [docs/vscode.md](https://github.com/cristianvasquez/le-editor/blob/main/docs/vscode.md).

## License

MIT. `dist/third-party-notices.txt` contains the licenses of packages bundled in the extension.
