import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { makeHandler } from "../src/server.js";

const REG = join(dirname(fileURLToPath(import.meta.url)), "../../registry/registry.json");

test("initialize, list, search, add, status", async () => {
  const d = await mkdtemp(join(tmpdir(), "ibmcp-"));
  await writeFile(join(d, "go.mod"), "module example.com/svc\n");
  const h = makeHandler({ cwd: d, registry: REG });
  const init = await h({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  assert.equal(init.result.serverInfo.name, "infra-blocks");
  const list = await h({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.equal(list.result.tools.length, 5);
  const s = await h({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "search_blocks", arguments: { query: "rate limit" } } });
  assert.equal(JSON.parse(s.result.content[0].text)[0].id, "token-bucket");
  const a = await h({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "add_blocks", arguments: { ids: ["token-bucket"] } } });
  assert.equal(a.result.structuredContent.added[0].lang, "Go");
  const st = await h({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "project_blocks", arguments: {} } });
  assert.equal(st.result.structuredContent.blocks[0].id, "token-bucket");
  const bad = await h({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "preview_block", arguments: { id: "nope" } } });
  assert.equal(bad.result.isError, true);
  assert.equal(await h({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
});
