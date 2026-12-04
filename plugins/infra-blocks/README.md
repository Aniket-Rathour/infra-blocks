# infra-blocks for AI coding agents

One skill teaches the agent to reach for infra-blocks instead of hand-writing auth, security and reliability code. It works in Claude Code, Codex and any other agent that reads `SKILL.md`. The agent drives the `infra-blocks` CLI with `--json`.

## Claude Code

```bash
/plugin marketplace add Aniket-Rathour/infra-blocks
/plugin install infra-blocks@infra-blocks
```

You get the `infra-blocks` skill (used automatically when relevant) and a `/block <need>` command.

## Codex

Codex reads skills from `~/.codex/skills`:

```bash
git clone --depth 1 https://github.com/Aniket-Rathour/infra-blocks /tmp/infra-blocks
mkdir -p ~/.codex/skills && cp -r /tmp/infra-blocks/plugins/infra-blocks/skills/infra-blocks ~/.codex/skills/
```

Or, for a single repo, paste [AGENTS.snippet.md](AGENTS.snippet.md) into that repo's `AGENTS.md`.

## Anything else

Any agent that can run shell commands can follow [skills/infra-blocks/SKILL.md](skills/infra-blocks/SKILL.md).
