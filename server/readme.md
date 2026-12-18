# le-language-server

Language server for Logical English (`.le`), part of [le-editor](../readme.md). Provides diagnostics, spelling warnings, go-to-definition, find-references and semantic highlighting.

## Build & Run

From the root of `le-editor`:

```sh
pnpm install
pnpm --filter le-language-server build
node server/dist/server.cjs --stdio
```

`server/dist/server.cjs` is self-contained and runs without `node_modules`.

## Limits

- The server does not run programs (use [eyemind](https://github.com/eyereasoner/eyemind)).
- The server uses files of other folders only through an include.
- A wrong sentence can match a template of another file in the folder. Then the server shows no error.
- If one sentence needs the templates of two other files in the folder, the server does not find them.
- A quantity model (`model NAME`) gets errors and highlighting, but no navigation.

## Develop

See [docs/server.md](../docs/server.md).

## License

[MIT](LICENSE). `dist/third-party-notices.txt` has the licenses of the packages in `dist/server.cjs`.
