import { getStacks } from "./content.js";

// "stop bots hammering my login, in go" -> token-bucket + password-hashing, --lang go.
// No model and no network: a phrasebook of what people say when they need each block.
// Each phrase is a regex; each hit adds its weight to the block's score.

export const INTENTS = {
  "password-hashing": [[/pass(word|wd)s?|bcrypt|argon|scrypt|hash(ing)? (a )?pass|store (user )?credentials|sign ?up|register users?/, 5], [/log ?in|auth(entication)?|users? accounts?/, 2], [/leak|in (the )?logs?|redact|mask/, -5]],
  "jwt-signing": [[/jwt|json web token|bearer token|access token|session token|stateless (auth|session)/, 5], [/tokens?|sessions?|log ?in|auth(entication)?|keep (users? )?(logged|signed) in/, 2]],
  "csrf-protection": [[/csrf|xsrf|cross.?site (request|form)|forged (form|request)/, 6], [/forms?|cookies?|post requests?/, 2]],
  "webhook-signatures": [[/webhooks?|stripe|github events?|slack events?|verify (the )?(signature|payload)|hmac/, 5], [/callbacks?|events? from/, 2]],
  "cors-allowlist": [[/cors|cross.?origin|preflight|access-control|allow(ed)? origins?/, 6], [/frontend (can'?t|cannot) (call|reach)|browser blocks?/, 4]],
  "client-ip": [[/client ip|real ip|x-forwarded-for|behind (a )?(proxy|load balancer|cloudflare|nginx)|visitor'?s? ip|ip address/, 6]],
  "retry-backoff": [[/retr(y|ies)|backoff|try again|transient|flaky|timeouts?/, 5], [/unreliable|fails? sometimes|third.?party api|external (api|service)/, 3]],
  "token-bucket": [[/rate.?limit|throttl|too many requests|429|brute.?force|hammer|spam|abuse|ddos|bots?/, 6], [/per (user|ip|second|minute)|quota/, 3]],
  "circuit-breaker": [[/circuit.?breaker|cascad(e|ing)|fail fast|stop calling|downstream (is )?down|outage/, 6], [/unreliable|dependency (is )?(down|slow)|third.?party api/, 2]],
  "idempotency-key": [[/idempoten|double.?(charg|submit|click|pay)|charged twice|duplicate (requests?|orders?|payments?)|exactly once/, 6], [/payments?|checkout|orders?|webhooks?/, 2]],
  "log-redaction": [[/redact|mask|scrub|pii|gdpr|secrets? in (the )?logs?|leak(ing)? (passwords?|tokens?|emails?)|sensitive/, 6], [/privacy|compliance/, 3]],
  "request-id": [[/request.?ids?|correlation.?ids?|trace (a )?request|tracing|x-request-id|follow a request/, 6], [/debug(ging)? (in )?prod|which request/, 3]],
  "structured-logger": [[/structured log|json logs?|logger|logging|log lines?|searchable logs?/, 5], [/observability|3 ?am|grep (the )?logs?/, 3]],
};

const LANGS = [
  ["Go", /\b(go|golang)\b/],
  ["Python", /\b(python|py|django|flask|fastapi)\b/],
  ["TypeScript", /\b(typescript|ts|node|nodejs|deno|bun|express|next(\.?js)?|javascript|js|hono)\b/],
];

const ASKS = /^(i |we |how|need|want|make|stop|add|protect|secure|keep|handle|my |our |help|let|prevent|avoid|show|give|set ?up)|\?$|\s(for|so|that|from|without)\s/;

/**
 * understand(q, blocks) -> null | { ids, lang, stack, command, reasons, confidence }
 * Returns null for queries that look like plain keyword search.
 */
export function understand(q, blocks) {
  const text = " " + String(q).toLowerCase().replace(/[’']/g, "'") + " ";
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;
  const live = new Set(blocks.map((b) => b.id));

  const scored = [];
  for (const [id, rules] of Object.entries(INTENTS)) {
    if (!live.has(id)) continue;
    let s = 0;
    const hits = [];
    for (const [re, w] of rules) {
      const m = text.match(re);
      if (m) {
        s += w;
        hits.push(m[0].trim());
      }
    }
    if (s > 0) scored.push({ id, s, hits });
  }
  if (!scored.length) return null;
  scored.sort((a, b) => b.s - a.s);
  const top = scored[0].s;
  // keep strong matches; weak ones only ride along with a strong one
  let picks = scored.filter((x) => x.s >= 5 || (x.s >= 3 && x.s >= top * 0.6)).slice(0, 4);
  // vague asks ("auth for my app") still get the best guesses
  if (!picks.length && top >= 2) picks = scored.filter((x) => x.s === top).slice(0, 3);
  if (!picks.length) return null;

  const lang = (LANGS.find(([, re]) => re.test(text)) || [])[0] || null;
  const ids = picks.map((p) => p.id);
  // if a stack covers what you asked for and you asked for most of it, offer it
  const stack = getStacks().find((s) => ids.length >= 2 && ids.every((id) => s.blocks.includes(id)) && s.blocks.length - ids.length <= 1 && s.blocks.every((b) => live.has(b)));
  const presets = ids.map((id) => blocks.find((b) => b.id === id)).filter((b) => /prod|hardened|production|secure|safe/.test(text) && (b.presets || []).length).map((b) => b.presets[0].id);
  const target = stack ? "stack:" + stack.id : ids.join(" ");
  const command = "npx infra-blocks add " + target + (lang ? " --lang " + lang.toLowerCase() : "") + (presets.length && ids.length === 1 && !stack ? " --preset " + presets[0] : "");
  return {
    ids,
    lang,
    stack: stack || null,
    command,
    reasons: Object.fromEntries(picks.map((p) => [p.id, p.hits])),
    confidence: Math.min(1, top / 8),
    looksLikeQuestion: ASKS.test(text.trim()) || words.length >= 4,
  };
}
