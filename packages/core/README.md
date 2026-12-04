# @infra-blocks/core

The install engine shared by the CLI, the VS Code / Antigravity extension and the AI skills.

```js
import { openWorkspace, add } from "@infra-blocks/core";
import { nodeFs, openNodeRegistry } from "@infra-blocks/core/node";

const registry = await openNodeRegistry();             // GitHub by default, or a URL / local path
const ws = await openWorkspace(nodeFs, process.cwd());  // detects TypeScript / Go / Python, picks the folder
await add(ws, registry, ["retry-backoff"], { preset: "production" });
```

After that, the user's code just calls the function:

```ts
import { retry, csrf } from "./blocks";
```

## What lands in a project

```
blocks/                  (src/blocks with a src/ folder, internal/blocks for Go)
  index.ts               barrel: every installed block's exports, clashes renamed
  blocks.lock.json       what is installed, its version, option picks, file hashes
  retry-backoff/
    index.ts             export * from "./retry"
    retry.ts             the code with your options baked in
    retry.test.ts
    README.md
```

- **Python** gets `__init__.py` files instead of `index.ts`: `from blocks import retry`.
- **Go** gets one package per block, imported by module path, e.g. `retrybackoff.Retry(...)`.
- **Edits are safe.** A file you changed is never overwritten. `update` writes the new version next to it as `<file>.incoming`; `remove` refuses unless forced.
- **Config** (optional `infra-blocks.json` at the root): `{ "language": "Go", "dir": "pkg/blocks", "registry": "https://..." }`.

Run the tests with `npm test`.
