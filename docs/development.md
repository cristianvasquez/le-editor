# Development of le-editor

This repository contains the language server and the editor extensions in one workspace:

- `server/` (`le-language-server`) — see [server/docs/development.md](../server/docs/development.md)
- `vscode/` (`vscode-le`) — see [vscode/docs/development.md](../vscode/docs/development.md)
- `zed/` (`zed-le`) — see [zed/docs/development.md](../zed/docs/development.md)

You need Node.js 22 or later and pnpm (and Rust with `wasm32-wasip2` for Zed).

```sh
pnpm install
pnpm verify
```

## Common commands

Run these from the root of the repository:

| Command | Action |
|---------|--------|
| `pnpm build` | Build `server/` and `vscode/` |
| `pnpm verify` | Typecheck, build and test `server/` and `vscode/` |
| `pnpm smoke:vscode` | Run the headless VS Code smoke test |
| `pnpm install:vscode` | Package and install the VS Code extension |
| `pnpm sync:zed` | Sync colors/grammar from `server/dist/` and build `zed/extension.wasm` |
| `pnpm update-plugins [palette]` | Sync grammar from `../tree-sitter-le`, rebuild server, sync `vscode/` and `zed/`, and install VS Code extension |

## Change the highlighting

1. In `../tree-sitter-le`, edit `queries/highlights.scm` or `palettes.json`.
2. Commit the change in `tree-sitter-le`.
3. In this repository, run `pnpm update-plugins` (or `pnpm update-plugins <palette>`).
4. Reload VS Code and Zed.
5. Check `git diff` and commit the changes in this repository.

`scripts/sync-grammar.mjs` reads `../tree-sitter-le` next to the main checkout (also from a git worktree). Override with `TREE_SITTER_LE`, `LE_SIBLINGS` or `TREE_SITTER`.
