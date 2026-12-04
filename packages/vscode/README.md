# infra-blocks for VS Code & Antigravity

Browse production-ready code blocks and add them to your project in one click. Works in **VS Code**, **Google Antigravity**, **Cursor** and **Windsurf** (VS Code Marketplace or Open VSX).

## What it does

- **Library panel** in the activity bar. Search, filter by category, open a block, pick a language, flip its options or start from a preset, and watch the code change before you add it.
- **One click: Add to project.** The block lands as real files you own, in `src/blocks/<id>/` (or `blocks/`, or `internal/blocks/` for Go). A barrel is kept up to date, so your code is just:

  ```ts
  import { retry, csrf } from "./blocks";
  ```

- **In this project** tree. Shows what is installed, what you edited, and what has a newer version. Open, update or remove a block inline.
- **Update alerts.** A status bar count, plus a nudge when a block you use gets a new version. Your edits are never overwritten: the new code arrives as `<file>.incoming`, with a diff view.
- **Block doctor.** Scores the project out of 100 and puts findings in the Problems panel: missing files, missing packages such as `express`, stale barrels, outdated blocks.
- **Insert import.** Writes the right import line at the top of the file you are in.

The same engine powers the `infra-blocks` CLI, so the editor and the terminal always agree. Both read `blocks.lock.json`.

## Settings

| Setting | Default | |
| --- | --- | --- |
| `infraBlocks.registry` | public registry | URL or path to a `registry.json` (private registries work) |
| `infraBlocks.directory` | per language | Where blocks are written |
| `infraBlocks.language` | detected | Force TypeScript, Go or Python |
| `infraBlocks.includeTests` | `true` | Write each block's tests too |
| `infraBlocks.checkForUpdates` | `true` | Update nudges |

## Build

```bash
npm run package        # vendors @infra-blocks/core, builds infra-blocks-vscode-x.y.z.vsix
npm run publish:ovsx   # Open VSX, for Antigravity / Cursor / Windsurf
npm test               # runs the extension against a mocked vscode API
```

To try it in Antigravity or VS Code, open the Extensions view, then **… → Install from VSIX**.
