import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, main } from "../src/cli.js";

process.env.INFRA_BLOCKS_REGISTRY = join(dirname(fileURLToPath(import.meta.url)), "../../registry/registry.json");

test("flags", () => {
  const { args, flags } = parse(["add", "retry-backoff", "--set", "jitter=on", "--set=log=on", "-f", "--lang", "go", "--dry-run"]);
  assert.deepEqual(args, ["add", "retry-backoff"]);
  assert.deepEqual(flags.set, ["jitter=on", "log=on"]);
  assert.equal(flags.force, true);
  assert.equal(flags.lang, "go");
  assert.equal(flags["dry-run"], true);
});

test("add, then json status, end to end", async () => {
  const d = await mkdtemp(join(tmpdir(), "ibcli-"));
  await writeFile(join(d, "pyproject.toml"), "");
  const log = console.log;
  let printed = "";
  console.log = (s) => (printed += s + "\n");
  try {
    assert.equal(await main(["add", "retry-backoff", "--preset", "production", "--cwd", d]), 0);
    printed = "";
    await main(["status", "--json", "--cwd", d]);
  } finally {
    console.log = log;
  }
  const st = JSON.parse(printed);
  assert.equal(st.language, "Python");
  assert.equal(st.blocks[0].values.jitter, "on");
  const code = await readFile(join(d, "blocks/retry_backoff/retry.py"), "utf8");
  assert.match(code, /^import (random|time)/m);
});
