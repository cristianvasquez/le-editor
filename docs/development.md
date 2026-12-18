# Development of le-editor

This repository contains the language server and editor extensions in one workspace:

- `server/` (`le-language-server`) — see [docs/server.md](server.md)
- `vscode/` (`vscode-le`) — see [docs/vscode.md](vscode.md)
- `zed/` (`zed-le`) — see [docs/zed.md](zed.md)

You need Node.js 22 or later and pnpm (and Rust with `wasm32-wasip2` for Zed).

```sh
pnpm install
pnpm verify
```

## Common commands

Run these from the root of the repository:

| Command | Action |
|---------|--------|
| `pnpm check` | Run Biome lint and format checks |
| `pnpm format` | Format and auto-fix with Biome |
| `pnpm build` | Build `server/` and `vscode/` |
| `pnpm verify` | Run Biome check, typecheck, build and test for `server/` and `vscode/` |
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

`scripts/sync-grammar.js` reads `../tree-sitter-le` next to the main checkout (also from a git worktree). Override with `TREE_SITTER_LE`, `LE_SIBLINGS` or `TREE_SITTER`.
