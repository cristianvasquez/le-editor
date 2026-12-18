# Logical English for VS Code

Write Logical English (`.le` files) in VS Code with error messages, navigation, and highlighting.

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

- **Errors and warnings:** the Problems panel shows each wrong sentence and possible spelling errors.
- **Go to Definition (`F12`):** jump from a sentence to its template.
- **Peek References (`Shift+F12`):** show all sentences that use a template.
- **Highlighting:** variables, values, numbers, negations, and the fixed words of a template have different colors.
- **Comments and brackets:** VS Code comments lines with `%` and blocks with `/* */`. It closes `[`, `(`, and `"`.

## Install

No published extension exists yet. Build the extension from a checkout of [le-editor](https://github.com/cristianvasquez/le-editor). You need VS Code 1.91 or later, Node.js 22 or later, and pnpm.

1. At the root of `le-editor`, run `pnpm install`.
2. Run `pnpm build`.
3. Run `pnpm install:vscode`.
4. Reload the VS Code window.

## Limits

- The extension does not run LE programs.
- A file that is not on disk gets no errors, navigation, or highlighting. Save the file first.
- The colors are for a dark theme.

## Related projects

- [le-editor](https://github.com/cristianvasquez/le-editor): the repository with `server/`, `vscode/`, and `zed/`.
- [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le): the grammar, highlight query, and color palettes.

## Develop

See [docs/vscode.md](https://github.com/cristianvasquez/le-editor/blob/main/docs/vscode.md).

## License

MIT. The file `dist/third-party-notices.txt` lists the licenses of the packages in the extension.
