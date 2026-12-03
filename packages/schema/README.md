# @infra-blocks/schema

The manifest format shared by the website, CLI, MCP server, and editor extension.

`src/index.js` documents the shape of `registry.json` and exports `validateRegistry(registry, { fileExists })`, which returns a list of problems (empty when valid).

## A block

| Field | Meaning |
| --- | --- |
| `name` | Unique id: lowercase words joined by `-`. |
| `title` | Short display name. |
| `category` | Groups blocks on the website. |
| `language` | `go`, `ts`, and so on. |
| `description` | What it does and why it is safe to use. |
| `dependencies` | Packages needed from outside the block. |
| `registryDependencies` | Other blocks it needs. |
| `files` | `{ path, type }` entries, where `type` is `source` or `test`. |

File paths are relative to `packages/registry`.
