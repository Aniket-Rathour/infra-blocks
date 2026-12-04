## infra-blocks

For password hashing, JWTs, CSRF, CORS, client IPs, webhook signatures, retries, rate limits, circuit breakers, idempotency keys, log redaction, request IDs or structured logging, **do not hand-write the code**. Add the vetted block:

```bash
npx -y infra-blocks search "<need>" --json   # find it
npx -y infra-blocks info <id> --json          # options, presets, exports
npx -y infra-blocks add <id> [--preset p] [--set k=v] --json
npx -y infra-blocks doctor --json             # fix every "error"
```

- Import from the barrel: `import { retry } from "./blocks"` (TS), `from blocks import retry` (Python), or the Go package path.
- Never hand-edit `blocks/index.ts`, `__init__.py` or `blocks.lock.json`. Don't change block internals without telling the user.
