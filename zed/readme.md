# Logical English for Zed

Write Logical English (files `.le`) in Zed with error messages, navigation and highlighting.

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

- **Errors and warnings:** Zed shows each wrong sentence and possible spelling errors.
- **Go to definition:** go from a sentence to its template.
- **Find references:** find the sentences that use a template.
- **Highlighting:** variables, values, numbers, negations and the fixed words of a template have different colors.
- **Outline:** see the sections, the rules and the facts with a label.
- **Comments and brackets:** Zed comments lines with `%` and blocks with `/* */`. It matches `[ ]`, `( )` and the stars of a place (`*a person*`).

## Install

The extension is not in the Zed extension registry. Install it from a checkout of [le-editor](https://github.com/cristianvasquez/le-editor). You need Node.js 22 or later, pnpm, and Rust with the target `wasm32-wasip2`.

1. At the root of `le-editor`, run `pnpm install` and `pnpm build`.
2. Build and link the Zed extension (the path is for Linux):

   ```sh
   pnpm sync:zed
   ln -s "$PWD/zed" ~/.local/share/zed/extensions/installed/le
   ```

3. Add these settings to `~/.config/zed/settings.json`:

   ```json
   "languages": {
     "Logical English": { "semantic_tokens": "full" }
   }
   ```

Without the setting `semantic_tokens`, Zed shows no colors.

## Limits

- The extension does not run programs.
- The outline does not show facts without a label, because a file can have hundreds of them.
- The colors are for a dark theme.

## Related projects

- [le-editor](https://github.com/cristianvasquez/le-editor): this repository, containing `server/`, `vscode/` and `zed/`.
- [tree-sitter-le](https://github.com/cristianvasquez/tree-sitter-le): the grammar, which gives the outline and the brackets.

## Develop

See [docs/development.md](docs/development.md).

## License

[MIT](LICENSE)
