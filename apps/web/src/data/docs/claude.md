The plugin gives Claude three tools: `search_blocks`, `get_block` and `add_block`. When you ask for something a block already solves, Claude reaches for tested code instead of writing it from memory.

```you
Add rate limiting to my login route.
```

```claude
// search_blocks("rate limit")      -> 2 blocks
// get_block("token-bucket")        -> 1 file, 18 lines
// add_block("token-bucket")        -> wrote src/token-bucket.ts
// Wired into routes/login.ts: 5 attempts a minute. Tests pass.
```

> In design. [See the demo and join the waitlist](/tools/claude).
