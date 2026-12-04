---
name: infra-blocks
description: Add vetted, production-ready infrastructure code (password hashing, JWT signing, CSRF, CORS allowlists, client IP behind proxies, webhook signature checks, retries with backoff, rate limiting, circuit breakers, idempotency keys, log redaction, request IDs, structured logging) to a TypeScript, Go or Python project with the infra-blocks CLI, instead of writing it from scratch. Use whenever the user asks for one of these, or when a task needs one as a building block (e.g. "add login", "protect this webhook", "this API call is flaky", "rate limit this endpoint").
---

# infra-blocks

infra-blocks is a library of small, reviewed blocks of infrastructure code. A block is installed as **plain files the user owns** (not a package), so prefer it over hand-writing security- or reliability-sensitive code. Hand-written versions of these get the subtle parts wrong: timing-safe compares, jitter, `alg: none`, forged `X-Forwarded-For`.

Everything goes through the CLI. It needs Node 18+ and no install step:

```bash
npx -y infra-blocks <command> --json
```

Always pass `--json` and parse the result. Never scrape the coloured text.

## Workflow

1. **Find it.** Run `npx -y infra-blocks search "<words>" --json`, e.g. `search "rate limit"` or `search jwt`. The catalogue is also in [references/catalog.md](references/catalog.md); check it first, which saves a network call.
2. **Read its options.** Run `npx -y infra-blocks info <id> --json`. Each block has `options` (`--set id=choice`), `presets` (`--preset id`), `languages` and `exports` (the function names you will call).
3. **Pick options from the user's context.** Don't ask about each one. Examples:
   - A fleet of clients means `--set jitter=on`.
   - Production means `--preset production`.
   - Mention every non-default choice you made in your reply.
4. **Preview when it matters.** Run `npx -y infra-blocks add <id> --dry-run --json`. This shows the files without writing them, which is useful if the project already has a `blocks/` folder or the user is cautious.
5. **Add it.** Run `npx -y infra-blocks add <id> [--preset x] [--set k=v ...] --json`.
   - The language is detected from the project. Override it with `--lang ts|go|py`.
   - Several ids at once are fine. Per-block options use `--set <id>:<option>=<value>`.
   - Blocks that need other blocks pull them in automatically.
6. **Use it.** The JSON gives you `importLine` and `exports` for each block. Wire the block into the user's code with that import:
   - **TypeScript:** `import { retry, csrf } from "./blocks"`, with the path adjusted relative to the importing file. The barrel at `<dir>/index.ts` re-exports everything.
   - **Python:** `from blocks import retry`.
   - **Go:** import the package by module path, e.g. `retrybackoff.Retry(...)`.
7. **Check it.** Run `npx -y infra-blocks doctor --json`. Fix every `error` finding; each one comes with a `fix` command, e.g. `npm i express`. Then run the project's own build and tests.

## Rules

- **Don't edit block internals to make them fit.** Wrap them, or pick a different option. If an edit is unavoidable, tell the user. `update` keeps their edits and writes new versions to `<file>.incoming`.
- **Never delete `blocks.lock.json`, and never hand-edit `blocks/index.ts` / `__init__.py`.** They are generated. Use `infra-blocks remove <id>` and `infra-blocks doctor --fix`.
- **Missing language:** if the block has no version in the project's language, say so. Don't silently install another language unless the user agrees.
- **Unknown block id:** the CLI suggests the closest match (`Did you mean "retry-backoff"?`). Use it.
- **Nothing fits:** if no block covers the need, write the code normally. Don't force a block in.
- **Private registry:** pass `--registry <url|path>`, or set `INFRA_BLOCKS_REGISTRY`.

## Other commands

| Command | Use |
| --- | --- |
| `status --json` | What is installed, edited (`changed`), or out of date (`outdated`) |
| `update [id...] --json` | Newer versions. Report any `incoming` files to the user for merging |
| `remove <id...> --json` | Take blocks out. Refuses edited files unless `--force`; ask the user before forcing |
| `init --lang go --dir pkg/blocks` | Pin language/folder in `infra-blocks.json` |

## Example

User: "Our calls to the payments API fail randomly. Make them retry properly."

```bash
npx -y infra-blocks info retry-backoff --json
npx -y infra-blocks add retry-backoff --preset production --json
```

```ts
import { retry } from "../blocks";
const charge = await retry(() => payments.charge(order), { attempts: 5 });
```

Then tell the user what was added: the `blocks/retry-backoff/` files, exponential backoff with jitter and logging, and where it was wired in.
