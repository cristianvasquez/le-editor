# le-language-server

A language server for Logical English (files `.le`). It gives an editor error messages, navigation and highlighting.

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

## Functions

- **Errors:** the server shows each wrong sentence, and continues after the first error.
- **Spelling warnings:** the server warns when a sentence differs from a template by a small spelling error.
- **Go to definition:** go from a sentence to its template.
- **Find references:** find the sentences that use a template.
- **Highlighting:** the server sends semantic tokens, also for a text with errors.

The server also uses the templates of included files and of other `.le` files in the same folder.

## Install

There is no published package yet. Build the server from a checkout of [le-editor](https://github.com/cristianvasquez/le-editor). You need Node.js 22 or later and pnpm.

```sh
pnpm install
pnpm --filter le-language-server build
```

The result is `server/dist/server.cjs`. This one file runs without `node_modules`.

## Use

For VS Code, use [`vscode/`](../vscode/readme.md). For Zed, use [`zed/`](../zed/readme.md). For another editor with support for the Language Server Protocol, set this command for `.le` files:

```sh
node server/dist/server.cjs --stdio
```

## Limits

- The server does not run programs.
- The server uses files of other folders only through an include.
- A wrong sentence can match a template of another file in the folder. Then the server shows no error.
- If one sentence needs the templates of two other files in the folder, the server does not find them.
- A quantity model (`model NAME`) gets errors and highlighting, but no navigation.

## Related projects

- [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le): the grammar, the highlight query and the colors.
- [le-editor](https://github.com/cristianvasquez/le-editor): this repository, containing the server, VS Code extension and Zed extension.

## Develop

See [docs/development.md](docs/development.md).

## License

[MIT](LICENSE). `dist/third-party-notices.txt` has the licenses of the packages in `dist/server.cjs`.
