import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { add, openWorkspace, remove, status, update, planBlock, barrelFor } from "../src/index.js";
import { nodeFs, openNodeRegistry } from "../src/node.js";

const REG = join(dirname(fileURLToPath(import.meta.url)), "../../registry/registry.json");
const proj = async (files) => {
  const d = await mkdtemp(join(tmpdir(), "ib-"));
  for (const [p, c] of Object.entries(files)) {
    await mkdir(dirname(join(d, p)), { recursive: true });
    await writeFile(join(d, p), c);
  }
  return d;
};

test("TypeScript: add makes a folder, an index and a barrel", async () => {
  const d = await proj({ "package.json": "{}", "src/app.ts": "" });
  const reg = await openNodeRegistry(REG);
  const ws = await openWorkspace(nodeFs, d);
  assert.equal(ws.dir, "src/blocks");
  const r = await add(ws, reg, ["retry-backoff", "csrf-protection"], {});
  assert.equal(r.added.length, 2);
  const barrel = await readFile(join(d, "src/blocks/index.ts"), "utf8");
  assert.match(barrel, /export \{ isTransient, retry \} from "\.\/retry-backoff";/);
  assert.match(barrel, /export \{ csrfToken, csrf \} from "\.\/csrf-protection";/);
  assert.match(await readFile(join(d, "src/blocks/retry-backoff/index.ts"), "utf8"), /export \* from "\.\/retry";/);
  const lock = JSON.parse(await readFile(join(d, "src/blocks/blocks.lock.json"), "utf8"));
  assert.deepEqual(Object.keys(lock.blocks).sort(), ["csrf-protection", "retry-backoff"]);
});

test("options and presets are baked into the code", async () => {
  const reg = await openNodeRegistry(REG);
  const b = await reg.get("retry-backoff");
  const plain = planBlock(b, { lang: "TypeScript" });
  const prod = planBlock(b, { lang: "TypeScript", preset: "production" });
  assert.notEqual(plain.files[0].content, prod.files[0].content);
  assert.equal(prod.values.jitter, "on");
  assert.match(prod.files[0].content, /retry-backoff@1\.0\.0 \(/);
  const bad = planBlock(b, { lang: "TypeScript", values: { nope: "x" } });
  assert.ok(bad.problems.some((p) => p.includes("no option")));
});

test("clashing names get prefixed instead of vanishing", () => {
  const b = barrelFor("TypeScript", [
    { id: "jwt-signing", lang: "TypeScript", folder: "jwt-signing", exports: ["sign"], types: [] },
    { id: "webhook-signatures", lang: "TypeScript", folder: "webhook-signatures", exports: ["sign", "webhooks"], types: [] },
  ]);
  assert.match(b.content, /sign as jwtSigningSign/);
  assert.match(b.content, /sign as webhookSignaturesSign, webhooks/);
});

test("Go gets a package per block and the module path", async () => {
  const d = await proj({ "go.mod": "module github.com/acme/api\n\ngo 1.22\n" });
  const reg = await openNodeRegistry(REG);
  const ws = await openWorkspace(nodeFs, d);
  const r = await add(ws, reg, ["retry-backoff"], {});
  assert.equal(r.added[0].lang, "Go");
  assert.equal(r.added[0].importLine, 'import "github.com/acme/api/internal/blocks/retrybackoff"');
  const src = await readFile(join(d, "internal/blocks/retrybackoff/retry.go"), "utf8");
  assert.match(src, /^\/\/ infra-blocks[^\n]*\n[^\n]*\npackage retrybackoff/);
});

test("Python: package with __init__ re-exports", async () => {
  const d = await proj({ "pyproject.toml": "" });
  const reg = await openNodeRegistry(REG);
  const ws = await openWorkspace(nodeFs, d);
  await add(ws, reg, ["retry-backoff", "log-redaction"], {});
  const init = await readFile(join(d, "blocks/__init__.py"), "utf8");
  assert.match(init, /from \.retry_backoff import Permanent, retry/);
  assert.match(init, /from \.log_redaction import redact/);
});

test("edits are protected: no clobber, update writes .incoming, remove refuses", async () => {
  const d = await proj({ "package.json": "{}" });
  const reg = await openNodeRegistry(REG);
  let ws = await openWorkspace(nodeFs, d);
  await add(ws, reg, ["retry-backoff"], {});
  const f = join(d, "blocks/retry-backoff/retry.ts");
  await writeFile(f, (await readFile(f, "utf8")) + "\n// mine\n");
  ws = await openWorkspace(nodeFs, d);
  const st = await status(ws, reg);
  assert.equal(st[0].changed[0].state, "modified");
  const again = await add(ws, reg, ["retry-backoff"], {});
  assert.equal(again.skipped.length, 1);
  const up = await update(ws, reg, ["retry-backoff"], { force: true, values: { jitter: "on" } });
  assert.equal(up.incoming.length, 1);
  assert.match(await readFile(f, "utf8"), /\/\/ mine/);
  const rm = await remove(ws, ["retry-backoff"]);
  assert.equal(rm.skipped.length, 1);
  const rm2 = await remove(ws, ["retry-backoff"], { force: true });
  assert.deepEqual(rm2.removed, ["retry-backoff"]);
  const left = await readdir(join(d, "blocks"));
  assert.deepEqual(left, ["blocks.lock.json"]);
});

test("folder blocks keep their tree and export from the entry file", async () => {
  const d = await proj({ "package.json": "{}" });
  const reg = await openNodeRegistry(REG);
  const ws = await openWorkspace(nodeFs, d);
  const r = await add(ws, reg, ["webhook-signatures"], {});
  assert.ok(r.added[0].files.some((p) => p.endsWith("webhook-signatures/src/verify.ts")));
  assert.deepEqual(r.added[0].exports, ["WebhookError", "Verifier", "webhooks", "sign", "verify"]);
  assert.match(await readFile(join(d, "blocks/webhook-signatures/index.ts"), "utf8"), /"\.\/src\/index"/);
});

test("unknown ids suggest the right one", async () => {
  const reg = await openNodeRegistry(REG);
  await assert.rejects(reg.get("retry"), /Did you mean "retry-backoff"/);
  await assert.rejects(reg.get("circut-breaker"), /circuit-breaker/);
  assert.equal(reg.search("retry")[0].id, "retry-backoff");
});

test("stacks expand to their blocks with presets", async () => {
  const d = await proj({ "package.json": "{}" });
  const reg = await openNodeRegistry(REG);
  const ws = await openWorkspace(nodeFs, d);
  const r = await add(ws, reg, ["stack:resilient-calls"], {});
  assert.deepEqual(r.stacks, ["resilient-calls"]);
  assert.deepEqual(r.added.map((a) => a.id).sort(), ["circuit-breaker", "idempotency-key", "retry-backoff"]);
  assert.equal(r.added.find((a) => a.id === "retry-backoff").values.jitter, "on");
  await assert.rejects(add(ws, reg, ["stack:nope"], {}), /No stack called "nope"/);
});
