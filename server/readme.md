# le-language-server

This package is the language server for Logical English (`.le` files), part of [le-editor](../readme.md). It gives an editor error messages, spelling warnings, navigation, and highlighting.

## Build and run

Run these commands from the root of `le-editor`:

1. Install the dependencies:

   ```sh
   pnpm install
   ```

2. Build the server:

   ```sh
   pnpm --filter le-language-server build
   ```

3. Start the server:

   ```sh
   node server/dist/server.cjs --stdio
   ```

`server/dist/server.cjs` runs without `node_modules`.

## Limits

- The server does not run LE programs. Use [eyemind](https://github.com/eyereasoner/eyemind).
- The server reads files from other folders only through an include.
- A wrong sentence can match a template in another file in the same folder. Then the server shows no error.
- If one sentence needs templates from two other files in the folder, the server does not find them.
- A quantity model (`model NAME`) gets errors and highlighting, but no navigation.

## Develop

See [docs/server.md](../docs/server.md).

## License

[MIT](LICENSE). The file `dist/third-party-notices.txt` lists the licenses of the packages in `dist/server.cjs`.
