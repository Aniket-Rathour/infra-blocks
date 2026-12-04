import { add, doctor, openWorkspace, planBlock, remove, status, update } from "@infra-blocks/core";
import { nodeFs, openNodeRegistry } from "@infra-blocks/core/node";

// A Model Context Protocol server over stdio (newline-delimited JSON-RPC 2.0).
// No SDK, no dependencies beyond the engine: five tools an agent needs.

const PROTOCOL = "2025-06-18";
const proj = { type: "string", description: "Absolute path of the project root. Defaults to the server's working directory." };
const ids = { type: "array", items: { type: "string" }, description: "Block ids, e.g. [\"retry-backoff\"]" };

export const TOOLS = [
  {
    name: "search_blocks",
    description: "Find infra-blocks (vetted auth/security/reliability/observability code) by need or keyword. Returns ids, languages, exported function names, options and presets. Call before writing password hashing, JWT, CSRF, CORS, client IP, webhook verification, retry, rate limiting, circuit breaker, idempotency, log redaction, request ID or logger code by hand.",
    inputSchema: { type: "object", properties: { query: { type: "string" }, category: { type: "string" }, language: { type: "string", enum: ["TypeScript", "Go", "Python"] } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: "preview_block",
    description: "Show the exact main file a block would install with the given options, plus every file path and the import line. Writes nothing.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: { id: { type: "string" }, language: { type: "string" }, preset: { type: "string" }, options: { type: "object", additionalProperties: { type: "string" }, description: "option id -> choice id" }, project: proj },
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "add_blocks",
    description: "Install blocks into the project as plain files under blocks/ (src/blocks, internal/blocks for Go) and refresh the barrel so code can `import { retry } from './blocks'`. Never overwrites edited files unless force is true.",
    inputSchema: {
      type: "object",
      required: ["ids"],
      properties: {
        ids,
        language: { type: "string" },
        preset: { type: "string", description: "Only when adding a single block" },
        options: { type: "object", description: "Single block: {option: choice}. Several: {blockId: {option: choice}}" },
        force: { type: "boolean" },
        project: proj,
      },
    },
    annotations: { destructiveHint: false },
  },
  {
    name: "project_blocks",
    description: "What infra-blocks this project has: versions, option picks, exports, files the user edited, newer versions available, and a doctor health report with fixes.",
    inputSchema: { type: "object", properties: { project: proj } },
    annotations: { readOnlyHint: true },
  },
  {
    name: "change_blocks",
    description: "Update or remove installed blocks. Update keeps user edits and writes new code to <file>.incoming. Remove refuses edited files unless force.",
    inputSchema: { type: "object", required: ["action", "ids"], properties: { action: { type: "string", enum: ["update", "remove"] }, ids, force: { type: "boolean" }, project: proj } },
    annotations: { destructiveHint: true },
  },
];

export function makeHandler({ cwd, registry: regSource } = {}) {
  let reg;
  const registry = async () => (reg ||= await openNodeRegistry(regSource));
  const ws = (p) => openWorkspace(nodeFs, p || cwd);

  const call = {
    async search_blocks({ query = "", category, language }) {
      const r = await registry();
      return r.search(query, { category, language }).map((b) => ({ id: b.id, title: b.title, category: b.category, note: b.note, languages: b.languages, exports: b.exports, options: b.options.map((o) => ({ id: o.id, choices: o.choices.map((c) => c.id), default: o.default, help: o.help })), presets: b.presets.map((p) => p.id) }));
    },
    async preview_block({ id, language, preset, options, project }) {
      const r = await registry();
      const w = await ws(project).catch(() => null);
      const p = planBlock(await r.get(id), { lang: language, fallbackLang: w && w.project.lang, preset, values: options, dir: w ? w.dir : "blocks", goModule: w && w.project.goModule });
      return { id, language: p.lang, values: p.values, exports: p.exports, importLine: p.importLine, files: p.files.map((f) => f.path), mainFile: p.files.find((f) => f.kind === "main").content, problems: p.problems };
    },
    async add_blocks({ ids, language, preset, options, force, project }) {
      return add(await ws(project), await registry(), ids, { lang: language, preset, values: options, force });
    },
    async project_blocks({ project }) {
      const w = await ws(project);
      const r = await registry().catch(() => null);
      return { dir: w.dir, language: w.project.lang, blocks: await status(w, r), doctor: await doctor(w, r) };
    },
    async change_blocks({ action, ids, force, project }) {
      const w = await ws(project);
      return action === "remove" ? remove(w, ids, { force }) : update(w, await registry(), ids, { force });
    },
  };

  return async function handle(msg) {
    const { id, method, params } = msg;
    const ok = (result) => ({ jsonrpc: "2.0", id, result });
    if (method === "initialize")
      return ok({
        protocolVersion: params?.protocolVersion || PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "infra-blocks", version: "0.1.0" },
        instructions: "Use search_blocks before hand-writing auth, security or reliability code; add_blocks installs vetted code the user owns.",
      });
    if (method === "ping") return ok({});
    if (method === "tools/list") return ok({ tools: TOOLS });
    if (method === "tools/call") {
      const fn = call[params?.name];
      if (!fn) return { jsonrpc: "2.0", id, error: { code: -32602, message: "Unknown tool " + params?.name } };
      try {
        const data = await fn(params.arguments || {});
        return ok({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: Array.isArray(data) ? { items: data } : data });
      } catch (e) {
        return ok({ content: [{ type: "text", text: e.message }], isError: true });
      }
    }
    if (id === undefined) return null; // a notification
    return { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found: " + method } };
  };
}

export function serve(input, output, opts) {
  const handle = makeHandler(opts);
  let buf = "";
  input.setEncoding("utf8");
  input.on("data", async (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        output.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }) + "\n");
        continue;
      }
      const res = await handle(msg);
      if (res) output.write(JSON.stringify(res) + "\n");
    }
  });
}
