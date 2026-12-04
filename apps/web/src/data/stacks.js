// Stacks: a few blocks that belong together, installed in one go.
// `npx infra-blocks add stack:auth-starter` / one click on the site and in the editor.
export const STACKS = [
  {
    id: "auth-starter",
    title: "Auth starter",
    tagline: "Log people in without a single homemade crypto line.",
    blocks: ["password-hashing", "jwt-signing", "csrf-protection"],
    presets: { "password-hashing": "hardened" },
    why: "Store passwords slowly and safely, hand out short-lived signed tokens, and stop cross-site form posts. The three things every login needs on day one.",
    tone: ["#f3d595", "#c1903f"],
  },
  {
    id: "api-hardening",
    title: "API hardening",
    tagline: "Everything that should sit in front of a public HTTP API.",
    blocks: ["cors-allowlist", "client-ip", "token-bucket", "request-id"],
    why: "Only the origins you trust, the real client IP behind your proxy, a rate limit per client, and an ID on every request so you can find it in the logs.",
    tone: ["#d6e3ec", "#6d8aa3"],
  },
  {
    id: "resilient-calls",
    title: "Resilient calls",
    tagline: "For the API you depend on but cannot trust.",
    blocks: ["retry-backoff", "circuit-breaker", "idempotency-key"],
    presets: { "retry-backoff": "production" },
    why: "Retry with jitter when a call blips, stop calling when it is down, and make sure a retried payment only charges once.",
    tone: ["#cfe3d4", "#4f8a63"],
  },
  {
    id: "webhooks-done-right",
    title: "Webhooks done right",
    tagline: "Receive Stripe, GitHub or Slack events safely.",
    blocks: ["webhook-signatures", "idempotency-key", "log-redaction"],
    why: "Check the signature and the timestamp, process each event once even when it is delivered twice, and keep secrets out of your logs.",
    tone: ["#e6d6ec", "#8a5cc2"],
  },
  {
    id: "observability-kit",
    title: "Observability kit",
    tagline: "Logs you can search at 3am.",
    blocks: ["structured-logger", "request-id", "log-redaction"],
    why: "JSON logs with levels, one ID that follows a request through every line, and tokens and passwords masked before they are written.",
    tone: ["#f0dccf", "#b5671d"],
  },
];

export const stackById = (id) => STACKS.find((s) => s.id === id);
export const stackCommand = (s) => "npx infra-blocks add stack:" + s.id;
