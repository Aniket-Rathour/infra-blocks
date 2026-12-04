# infra-blocks

A website for browsing, searching, and copying production-ready code blocks. Find a block, copy it or download it, drop it into your project, and ship it.

Each block is a small, self-contained piece of code that solves one real problem well: the kind of code you end up writing again and again, done properly once, with its edge cases handled and its behavior documented.

## How it works

Every tool reads the same registry and shares one install engine, so the website, the terminal, your editor and your AI agent always agree.

```bash
npx infra-blocks add retry-backoff --preset production
```

```ts
import { retry } from "./src/blocks";   // that's it: the block is now your code
```

| Surface | What you get |
| --- | --- |
| **Website** (`apps/web`) | Browse, search, flip options, and watch the code change. Copy it or download it. |
| **CLI** (`packages/cli`) | `search`, `info`, `add`, `remove`, `update`, `status`, `doctor`. `--json` everywhere. |
| **VS Code / Antigravity** (`packages/vscode`) | A Library panel, one-click add, update nudges, and the doctor in the Problems panel. |
| **Claude Code / Codex** (`plugins/infra-blocks`) | A skill and `/block` command so agents add vetted blocks instead of hand-writing them. |
| **MCP server** (`packages/mcp`) | `search_blocks`, `preview_block`, `add_blocks` and more, for any MCP agent. |
| **Workshop** (`/admin`) | Staff-only: build blocks, review submissions, manage the team, mail users. |

A block lands as plain files in `blocks/<id>/`. A generated barrel (`blocks/index.ts` or `__init__.py`) lets you call it like a package. A `blocks.lock.json` remembers versions and option picks. Your edits are never overwritten: updates arrive as `<file>.incoming`.

## Goals

- **Production-ready by default.** Blocks handle errors, validation, and edge cases instead of showing only the happy path.
- **Small and copy-friendly.** Each block has minimal dependencies and no hidden framework lock-in, so you can take what you need and leave the rest.
- **Easy to understand.** Every block explains what it does, when to use it, and what trade-offs it makes.
- **Tested.** Blocks ship with tests that show how they behave and protect them from regressions.

## What is a block?

A block is a unit of code with:

- **Source**: the implementation, in a single focused module where possible.
- **Description**: what problem it solves and when to reach for it.
- **Usage**: a short example of how to use it.
- **Notes**: assumptions, limits, and trade-offs.
- **Tests**: verification of its behavior.

## Repository layout

```
infra-blocks/
├── apps/
│   ├── web/                # the website + the /admin workshop (frontend only for now)
│   └── api/                # backend, later
├── packages/
│   ├── registry/           # registry.json + blocks/<id>.json, built from the catalogue
│   ├── core/               # the install engine: plan, write, lock, barrel, doctor
│   ├── cli/                # npx infra-blocks
│   ├── mcp/                # MCP server for AI agents
│   ├── vscode/             # VS Code / Antigravity / Cursor extension
│   └── schema/             # manifest format
├── plugins/infra-blocks/   # Claude Code plugin + Codex skill
└── .claude-plugin/         # marketplace: /plugin marketplace add Aniket-Rathour/infra-blocks
```

Useful scripts: `npm run registry` rebuilds the registry from the catalogue, and `npm test` runs the engine, CLI, MCP and extension tests.

## Contributing

Contributions are welcome once the initial structure is in place. A good block is focused, documented, tested, and free of unnecessary dependencies. Open an issue to propose a block before writing a large one.

## Status

Early. The website, workshop, CLI, editor extension, MCP server and agent skill all work, against 13 blocks in 3 languages. The backend comes next: accounts, mail delivery and server-side permissions currently live in the browser.

## License

[MIT](LICENSE) © 2026 Aniket Rathour. Every block is MIT too: copy it, change it, ship it.
