// What is being built, what is next and what is only an idea. `progress` is how much is done (0 to 100).
export const SEED_ROADMAP = [
  {
    id: "now",
    title: "Now",
    note: "Being built",
    items: [
      { id: "cli", progress: 65, t: "Command line", d: "infra add, search and list, with tests written alongside.", tag: "Tools", base: 128, link: "/tools/cli" },
      { id: "registry", progress: 55, t: "Public registry", d: "Blocks served from packages/registry as the single source of truth.", tag: "Platform", base: 96 },
      { id: "session-cookies", progress: 40, t: "Session cookies", d: "Signed, rotating session cookies with sane defaults.", tag: "Auth block", base: 84 },
    ],
  },
  {
    id: "next",
    title: "Next",
    note: "Designed, not started",
    items: [
      { id: "claude", progress: 45, t: "Claude plugin", d: "search_blocks, get_block and add_block as plugin tools.", tag: "Tools", base: 212, link: "/tools/claude" },
      { id: "vscode", progress: 30, t: "VS Code extension", d: "Add a block from the command palette.", tag: "Tools", base: 143, link: "/tools/vscode" },
      { id: "webhooks", progress: 20, t: "Webhook signatures", d: "Verify and sign webhooks with replay protection.", tag: "Security block", base: 77 },
      { id: "python", progress: 15, t: "Python blocks", d: "The first ten blocks, ported with pytest suites.", tag: "Language", base: 164 },
    ],
  },
  {
    id: "later",
    title: "Later",
    note: "Ideas we like",
    items: [
      { id: "rust", progress: 0, t: "Rust blocks", d: "Starting with rate limiting and retries.", tag: "Language", base: 91 },
      { id: "updates", progress: 0, t: "Block update diffs", d: "See what changed upstream since you copied a block.", tag: "Platform", base: 58 },
      { id: "otel", progress: 0, t: "OpenTelemetry setup", d: "Tracing that works in one file, exporters included.", tag: "Observability block", base: 66 },
    ],
  },
];
