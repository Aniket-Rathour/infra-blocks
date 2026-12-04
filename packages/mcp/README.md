# @infra-blocks/mcp

An MCP server that lets AI agents search, preview and add infra-blocks. It needs no SDK and speaks stdio JSON-RPC.

| Tool | Does |
| --- | --- |
| `search_blocks` | Find blocks by need; returns exports, options, presets |
| `preview_block` | The exact file a block would install with given options (writes nothing) |
| `add_blocks` | Install into the project and refresh the `blocks` barrel |
| `project_blocks` | What is installed, edited, outdated, plus a doctor report |
| `change_blocks` | Update (keeps edits; new code goes to `.incoming`) or remove |

## Connect it

**Claude Code:** add it to the project, or install the infra-blocks plugin, which includes it.

```bash
claude mcp add infra-blocks -- npx -y @infra-blocks/mcp
```

**Codex:** add this to `~/.codex/config.toml`.

```toml
[mcp_servers.infra-blocks]
command = "npx"
args = ["-y", "@infra-blocks/mcp"]
```

**Antigravity, Cursor, Windsurf, VS Code:** add this to the agent's MCP config.

```json
{ "mcpServers": { "infra-blocks": { "command": "npx", "args": ["-y", "@infra-blocks/mcp"] } } }
```

Set `INFRA_BLOCKS_REGISTRY` for a private registry. Tools take an optional `project` path; by default they use the server's working directory.
