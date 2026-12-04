# infra-blocks (CLI)

Production-ready code blocks, dropped into your project as real files you own.

```bash
npx infra-blocks add retry-backoff --preset production
```

```ts
import { retry } from "./src/blocks";
await retry(() => fetch(url));
```

## Commands

| Command | What it does |
| --- | --- |
| `search [words]` | Find blocks. `--category Auth --lang go --tag http` |
| `list` | Every block |
| `info <id>` | Languages, exports, options, presets |
| `add <id...>` | Add blocks. `--preset`, `--set option=value`, `--lang`, `--dry-run`, `--force`, `--no-tests` |
| `remove <id...>` | Take blocks out (refuses if you edited them, unless `--force`) |
| `update [id...]` | Newer versions. Files you edited stay; the new code lands in `<file>.incoming` |
| `status` | What is installed, edited, out of date |
| `doctor` | Health check with a score and the command that fixes each problem. `--fix` rebuilds the barrel |
| `init` | Write `infra-blocks.json` (language, folder, registry) |

Every command takes `--json` for scripts and AI agents, and `--registry <url|path>` (or `INFRA_BLOCKS_REGISTRY`) for a private registry.

What lands where is described in [`@infra-blocks/core`](../core/README.md).
