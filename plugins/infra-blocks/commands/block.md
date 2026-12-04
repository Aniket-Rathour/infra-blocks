---
description: Find and add an infra-block to this project (e.g. /block rate limit, /block retry-backoff --preset production)
argument-hint: <what you need or a block id> [options]
---

Use the infra-blocks skill to add a block for: $ARGUMENTS

If that names a block id, add it directly with any options given.

Otherwise:
1. Search for the need.
2. Pick the best match.
3. Choose sensible options for this project.
4. Add the block.
5. Wire it in where it is clearly needed. If it isn't obvious where, show the import line instead.
6. Run `infra-blocks doctor`.

End with:
- the files added,
- the options chosen,
- one line showing how to call it.
