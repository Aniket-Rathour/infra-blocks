# @infra-blocks/registry

The source of truth for the library.

- `blocks/` holds the code for each block, one folder per block.
- `registry.json` indexes every block: its name, files, dependencies, and the other blocks it requires.

The website, CLI, MCP server, and editor extension all read `registry.json`, so adding a block here makes it available everywhere.

Status: no blocks yet.
