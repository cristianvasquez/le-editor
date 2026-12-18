# Development of le-language-server

Use Node.js 22 or later and pnpm.

```sh
pnpm install
pnpm verify
```

`pnpm verify` runs these commands:

1. `pnpm typecheck` checks the types.
2. `pnpm build` writes the bundles and the files for the plugins to `dist/`.
3. `pnpm test` runs the tests.

The tests in `tests/server.test.ts` copy `dist/server.cjs` alone to an empty folder. They start it with `--stdio` and speak LSP to it (`tests/lsp.ts`). `tests/highlight.test.ts` checks that each capture name has a token type. It also checks that each palette gives each token type one color.

The files in `tests/fixtures` are copies of the examples of logic-as-english. Do not change a copy to agree with a new version of the examples. Copy the new files and change the counts in the tests. `diemen-social-assistance-en.le` comes from eyemind (MIT, Jos De Roo). `LICENSE` has its notice.

## Analysis

`src/analysis` compiles LE files with a patched eyemind. It gives the template of each sentence and all errors. It does not import `vscode` or `vscode-languageserver`. `pnpm build` bundles it to `dist/analysis.js`.

Offsets start at 0 in the text of a file. A span has an inclusive start and an exclusive end. Paths are absolute and normalized. A sibling is another `.le` file of the same folder.

### `analyze(inputs, readFile)`

`inputs` is a list of `{path, text}`. `readFile(path)` reads an included file. The result is `{templates, matches, errors, complete}`. The function does not throw for wrong LE text.

- **Template:** it has the file, the start, the end, the source text and the parts.
- **Match:** it is one sentence, one function call in a sentence, or the template part of an RDF property. It has these values:
  - the file, the start, the end and the kind
  - the template, with its file, start, end and text
  - the start and the end of each fill
  - the words
  - `builtinIs`, and for a `builtinIs` match the index of the copula in the words
- **Null template:** the template of a match is null for a built-in template and for "X is a T". It is also null for "A is B" without a template.
- **Error:** it has the file, the line and the reason. One wrong sentence gives one error, and the compilation continues.
- **`complete`:** it is false when an error stops the compilation before the sentences, for example an unclosed `*`. Then there are no sentence matches.

If there are sentence errors, `analyze` ignores an error that comes after the sentences. That error can be a consequence of the sentence errors.

A quantity model (`model NAME`) gives errors, but no templates and no matches. Its positions are not those of the file.

### `analyzeInFolder(main, siblings, readFile)`

This function analyzes `main` alone first. If `main` has errors or is not complete, the function tries each sibling as one more input, in alphabetical order. It keeps a sibling that makes the result of `main` better. It repeats the pass over the other siblings until no sibling helps. Thus a main file that needs two siblings completes.

These rules compare two results:

1. A complete result is better than a result that is not complete.
2. Between two complete results, the result with fewer errors in `main` is better.
3. Between two results that are not complete, a stop error at a later line of `main` is better. A stop error in another file is the worst.

The function returns `{analysis, kept}`. `kept` has the order of the passes. For example, `rdf/scenarios-en.le` uses the templates of `rdf/rules-en.le`, but does not include that file.

### Other functions

- `definitionAt(analysis, path, offset)` gives the template of the smallest match at the offset. In a template declaration, it gives that template. In other places, it gives null.
- `referencesTo(analysis, template)` gives the matches of a template.
- `hiddenMisspellings(analysis)` gives the sentences that hide a spelling error. See the next section.
- `mapOffset(oldText, newText, offset)` gives the offset in the changed text. It gives null when the offset is in the changed part. Use it to keep the last analysis while the text changes.

### Hidden misspellings

eyemind can read a misspelled sentence with the built-in `* is *`, or as "A is B" without a template. Then eyemind gives no error. `hiddenMisspellings` finds such a sentence when all these conditions are true:

- The sentence matches a declared template after a change of one fixed word.
- The edit distance of that change is 1 or 2.
- The fixed word has 4 characters or more.
- The changed word of the sentence is not its copula.

For example, "which proposal is adoptd" matches `*a proposal* is adopted`. "the amount is 5" does not match `*a person* has *a thing*`.

## Server

`src/server` is the language server. `pnpm build` bundles it with all its dependencies to `dist/server.cjs`. You can start it in three ways:

```sh
node dist/server.cjs --stdio
node dist/server.cjs --node-ipc
le-language-server            # the program of package.json (bin); without a transport argument it uses --stdio
```

### Requests

- **Definition (`textDocument/definition`):** the server goes from a sentence, or a part of a sentence, to its template. The result is a LocationLink when the client supports links. If not, the result is a Location.
- **References (`textDocument/references`):** the server starts from a sentence or from a template declaration. It obeys `includeDeclaration` and gives no duplicates.
- **Semantic tokens (`textDocument/semanticTokens/full`):** this request does not need the analysis. Thus a text with errors also has colors.

The server writes a failure in a request to the connection console. Then it continues.

### Diagnostics

The source of each diagnostic is `le`.

- An error of the document has the severity Error. Its range is the text of the line without the indentation.
- A hidden misspelling has the severity Warning. Its range is the sentence. The message is `this sentence matches the built-in "* is *"; did you mean "<template>"?`.
- The server does not show an error of an included file or of a sibling, with one exception. If the error stops the analysis of the document, the server shows it on line 1 with the file name.

The server clears the diagnostics when the document closes.

### When the server analyzes

The server analyzes an open document 200 ms after the last change, with `analyzeInFolder`. If a request arrives before that time, the server analyzes the current text at once. The text of an open document comes from the editor. The text of other files comes from the disk.

If the analysis is not complete, definition and references use the last complete analysis of the document. `mapOffset` maps the offsets. The server leaves out a result in a changed part.

A change can also affect other open documents. This occurs when an open document changes, or when the client sends `workspace/didChangeWatchedFiles`. Then the server analyzes again each open document that agrees with one of these conditions:

- It read the changed file, or tried to read it.
- It is in the same folder as the changed file.

The server registers the watcher `**/*.{le,pl}` when the client supports dynamic registration. If a file is not open, the server sees its change on the disk only after one of these events:

- The client sends `workspace/didChangeWatchedFiles`.
- The document changes again.

### Files that belong together

- The document and the files that it includes.
- The siblings, on the disk or open in the editor. The server does not use subfolders.
- For references, also the other `.le` files in the folder of the template, and all open documents.

## Highlighting

`src/highlight` runs the grammar of tree-sitter-le (`grammar/le.wasm`) with its highlight query (`grammar/highlights.scm`). `dist/server.cjs` contains the grammar and the query.

Each role of the query gives one semantic token type (`src/highlight/roles.ts`). The name of the type is "le" and the role with a capital. For example, the capture `variable` gives the type `leVariable`. A longer capture name uses its first part: `variable.ordinal` gives `leVariable`, and `punctuation.bracket` gives `lePunctuation`.

If two patterns capture the same node, the later pattern wins. An inner node wins from an outer node.

The protocol uses the index of a token type in this order: `leVariable`, `leShort`, `leRelation`, `leValue`, `leNumber`, `leStructure`, `leNegation`, `leFunction`, `lePunctuation`, `leComment`.

The colors are in `palettes.json` of tree-sitter-le. Its development document describes the format.

## Files for the plugins

`pnpm build` writes these files to `dist/`. The sync scripts of vscode-le and zed-le (`scripts/sync.mjs`) read them.

| File | Content |
|------|---------|
| `server.cjs` | The language server: one executable file that starts with `#!/usr/bin/env node` |
| `third-party-notices.txt` | The licenses of the packages in `server.cjs` |
| `le.wasm` | The grammar of tree-sitter-le, for the tree-sitter functions of Zed |
| `source.json` | `{"rev": "<commit of tree-sitter-le>"}` |
| `colors.json` | The color of each token type, for the active palette and `common` |

`colors.json` is an array in the order of the token types. An entry has the keys `type`, `description`, `color`, `italic`, `bold` and `background`. The build leaves out a key without a value. `bold` is true when `font_weight` is 600 or more. `background` is the `background_color` of the palette. The descriptions are those of `semanticTokenTypes` in VS Code.

```json
{ "type": "leShort", "description": "Logical English: The short name of a variable", "color": "#8ab4f8", "bold": true }
```

Do not edit the files in `server/grammar/`. `pnpm sync-grammar` at the repository root writes them from `../tree-sitter-le`.

## Change the highlighting

1. In `../tree-sitter-le`, edit `queries/highlights.scm` or `palettes.json`.
2. Commit the change in `tree-sitter-le`. `server/grammar/source.json` must give the true commit, thus the scripts refuse a checkout with uncommitted changes.
3. At the root of `le-editor`, run `pnpm update-plugins`. To use a palette that is not the active one, run `pnpm update-plugins <palette>`.
4. Reload the VS Code window and Zed.
5. Examine `git diff` and commit the changes. The script does not commit.

`pnpm update-plugins [palette]` does these steps:

1. It runs `pnpm sync-grammar [palette]`. This command writes the files in `server/grammar/` from the commit of `tree-sitter-le`. It builds `le.wasm` with `tree-sitter build --wasm` from a copy of the commit. The palette argument changes `active` in the copy only.
2. It builds `server/`.
3. It runs `node scripts/sync.mjs` in `vscode/` and in `zed/`.
4. It runs `pnpm install-extension` in `vscode/`. Thus the extension contains `server/dist/server.cjs` of this checkout.
5. It prints the changed files, the commit of `tree-sitter-le` and the palette.

`tree-sitter-le` must be next to the main checkout of `le-editor`. This is also true when the script runs in a git worktree. These environment variables change the defaults:

| Variable | Meaning |
|----------|---------|
| `LE_SIBLINGS` | Another folder that contains `tree-sitter-le` |
| `TREE_SITTER_LE` | Another checkout of `tree-sitter-le` (only for `sync-grammar`) |
| `TREE_SITTER` | The tree-sitter CLI |

Without `TREE_SITTER`, the script uses `tree-sitter` on `PATH`. If that is missing, it uses `~/.local/share/nvim/mason/packages/tree-sitter-cli/tree-sitter-linux-x64`.

## The patch of eyemind

eyemind does not give the matched templates or their positions, and it stops at the first error. `patches/eyemind@1.0.1.patch` adds these functions. `pnpm install` applies the patch (`patchedDependencies` in `pnpm-workspace.yaml`). The patch makes these changes:

- It gives each token its `start` and `end` offset.
- It gives each error its `reason`, `line` and `file`.
- It adds `options.observe` to `compileLe`, with the functions `templates(list)`, `sentence({kind, trace, tokens, file})` and `error(error)`.

An error in a sentence goes to `observe.error`, and the compilation continues. Each function call gives a trace entry, also a call that occurs again in the same sentence.

eyemind 1.0.1 has a known defect that the patch does not correct. It occurs when one rule has two calls of a function with a bracketed last argument. An example is "the double of (2 + 1)" and "the double of (3 + 1)". The two calls get the same key, and eyemind uses the value of the first call for the second.

To change the patch for a new version of eyemind:

1. Set the exact new version in `package.json`.
2. Remove the old entry from `patchedDependencies` in `pnpm-workspace.yaml`.
3. Run `pnpm install`.
4. Run `pnpm patch eyemind@<new version>`. pnpm gives a folder.
5. In that folder, apply the old patch: `patch -p1 < <repository>/patches/eyemind@1.0.1.patch`.
6. Correct the parts that fail.
7. Run `pnpm patch-commit <folder>`. pnpm writes the new patch file and adds it to `patchedDependencies`.
8. Remove the old patch file.
9. Run `pnpm verify`.
10. Run the cases of le-conformance with the patched eyemind. The patch must not change the result of a compilation.
