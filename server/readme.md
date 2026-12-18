# le-language-server

Language server for Logical English (`.le`), part of [le-editor](../readme.md). Provides diagnostics, spelling warnings, go-to-definition, find-references, and semantic highlighting.

## Build & Run

From the root of `le-editor`:

```sh
pnpm install
pnpm --filter le-language-server build
node server/dist/server.cjs --stdio
```

`server/dist/server.cjs` is self-contained and runs without `node_modules`.

## Limitations

- Does not execute LE programs (use [eyemind](https://github.com/eyereasoner/eyemind)).
- Files in other folders are loaded only via explicit includes.
- An invalid sentence may accidentally match a template in another file in the same folder, hiding the error.
- If a single sentence requires templates from two separate sibling files at once, the server will not resolve it.
- Quantity models (`model NAME`) get diagnostics and highlighting, but not definition/reference navigation.

## Develop

See [docs/server.md](../docs/server.md).

## License

[MIT](LICENSE). `dist/third-party-notices.txt` contains the licenses of packages bundled in `dist/server.cjs`.
