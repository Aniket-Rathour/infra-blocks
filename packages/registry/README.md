# @infra-blocks/registry

The source of truth for the library.

- `blocks/<name>/` holds the code for one block, with its tests.
- `registry.json` indexes every block: title, category, description, files, and dependencies. The format is described in `packages/schema`.

The website, CLI, MCP server, and editor extension all read `registry.json`, so adding a block here makes it available everywhere.

## Blocks

The first blocks are taken from [auth-module](https://github.com/Aniket-Rathour/auth-module) and made standalone: each one compiles and passes its tests on its own, with no import of the rest of that module.

| Block | Category | What it gives you |
| --- | --- | --- |
| `password-hashing` | Auth | Argon2id hashing with rehash detection and a length policy |
| `signing-keys` | Auth | Ed25519 keys as PEM, with a file-permission check |
| `cors-allowlist` | Security | CORS that echoes only exact, listed origins |
| `csrf-protection` | Security | Signed, session-bound CSRF tokens plus Origin checks. You supply a `Session` function that says who is calling |
| `client-ip` | Security | Real client address behind proxies |
| `rate-limit-backoff` | Security | Failure counter with progressive backoff |
| `log-redaction` | Observability | A `slog` handler that masks secrets |

## Check the registry

```bash
npm run validate -w @infra-blocks/registry
```

This checks every entry against the schema and confirms each listed file exists.

## Adding a block

1. Create `blocks/<name>/` with the source and a test.
2. Add an entry to `registry.json`.
3. Run `npm run validate`.
