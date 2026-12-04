#!/usr/bin/env node
// Proves every block compiles and passes its own tests, in every language,
// with every option combination a visitor can pick. Installs blocks exactly the
// way the CLI does (planBlock), then runs the real toolchains:
//   Go: go vet + go test     Python: pytest     TypeScript: tsc --noEmit + node --test
// Toolchains that are missing are skipped (and reported), so this also runs on CI images
// that only have some of them. Usage: node scripts/check-blocks.mjs [block-id ...] [--keep]
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { planBlock } from "../packages/core/src/plan.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REG = join(ROOT, "packages/registry/blocks");
const args = process.argv.slice(2);
const keep = args.includes("--keep");
const only = args.filter((a) => !a.startsWith("--"));
const has = (bin, a = ["--version"]) => spawnSync(bin, a, { stdio: "ignore" }).status === 0;
const tools = { go: has("go", ["version"]), py: has("python3", ["-m", "pytest", "--version"]), ts: has("tsc", ["-v"]) };

// every option set worth checking: defaults, each choice alone, everything non-default together, each preset
function combos(block) {
  const opts = block.options || [];
  const out = [{}];
  for (const o of opts) for (const c of o.choices) if (c.id !== o.default) out.push({ [o.id]: c.id });
  const all = {};
  for (const o of opts) {
    const c = o.choices.find((x) => x.id !== o.default);
    if (c) all[o.id] = c.id;
  }
  if (Object.keys(all).length > 1) out.push(all);
  for (const p of block.presets || []) out.push({ ...p.values });
  const seen = new Set();
  return out.filter((v) => {
    const k = JSON.stringify(Object.entries(v).sort());
    return seen.has(k) ? false : seen.add(k);
  });
}
const label = (v) => Object.entries(v).map(([k, x]) => k + "=" + x).join(",") || "defaults";

const blocks = readdirSync(REG)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(join(REG, f), "utf8")))
  .filter((b) => !only.length || only.includes(b.id));

const work = mkdtempSync(join(tmpdir(), "ib-check-"));
const failures = [];
const runs = { Go: [], Python: [], TypeScript: [] };

for (const b of blocks)
  for (const lang of b.languages) {
    if (!runs[lang]) continue;
    combos(b).forEach((values, n) => {
      let plan;
      try {
        plan = planBlock(b, { lang, values, dir: "c" + n, goModule: "example.com/check" });
      } catch (x) {
        failures.push({ id: b.id, lang, combo: label(values), out: "plan failed: " + x.message });
        return;
      }
      if (plan.problems.length) failures.push({ id: b.id, lang, combo: label(values), out: "option patch problems: " + plan.problems.join("; ") });
      const base = join(work, lang, b.id);
      for (const f of plan.files) {
        mkdirSync(dirname(join(base, f.path)), { recursive: true });
        writeFileSync(join(base, f.path), f.content);
      }
      runs[lang].push({ id: b.id, combo: label(values), dir: join(base, "c" + n, plan.folder || ""), src: plan.files.map((f) => f.content).join("\n") });
    });
  }

const sh = (cmd, a, cwd) => {
  const r = spawnSync(cmd, a, { cwd, encoding: "utf8", timeout: 240000 });
  return { ok: r.status === 0, out: (r.stdout || "") + (r.stderr || "") };
};

// Go: one module, every combo its own package
if (tools.go && runs.Go.length) {
  const dir = join(work, "Go");
  writeFileSync(join(dir, "go.mod"), "module example.com/check\n\ngo 1.22\n");
  const deps = new Set(blocks.flatMap((b) => (b.deps?.Go || b.goDeps || [])).filter(Boolean));
  const src = runs.Go.map((r) => r.src).join("\n");
  if (src.includes("golang.org/x/crypto")) deps.add("golang.org/x/crypto");
  if (src.includes("github.com/google/uuid")) deps.add("github.com/google/uuid");
  for (const d of deps) sh("go", ["get", d], dir);
  sh("go", ["mod", "tidy"], dir);
  for (const r of runs.Go) {
    const rel = "./" + r.dir.slice(dir.length + 1) + "/...";
    const v = sh("go", ["vet", rel], dir);
    const t = v.ok ? sh("go", ["test", "-count=1", "-timeout=60s", rel], dir) : v;
    if (!t.ok) failures.push({ id: r.id, lang: "Go", combo: r.combo, out: t.out });
  }
}

// Python: pytest each combo folder (tests import the module next to them)
if (tools.py)
  for (const r of runs.Python) {
    const t = sh("python3", ["-m", "pytest", "-q", "-p", "no:cacheprovider", "--rootdir", r.dir, r.dir], r.dir);
    if (!t.ok && !/no tests ran/.test(t.out)) failures.push({ id: r.id, lang: "Python", combo: r.combo, out: t.out.split("\n").slice(-25).join("\n") });
  }

function listTests(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...listTests(p));
    else if (/\.test\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}
const TYPE_ROOTS = [join(ROOT, "node_modules/@types"), "/opt/node-tools/node_modules/@types", join(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), "@types")].filter((d) => existsSync(join(d, "node")));
// TypeScript: type-check sources (tests get the node:test globals)
if (tools.ts)
  for (const r of runs.TypeScript) {
    writeFileSync(
      join(r.dir, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { target: "es2022", lib: ["es2022", "dom"], module: "esnext", moduleResolution: "bundler", strict: true, noEmit: true, skipLibCheck: true, types: ["node"], typeRoots: TYPE_ROOTS }, include: ["**/*.ts"], exclude: ["**/*.test.ts", "**/example.ts"] }),
    );
    const t = sh("tsc", ["-p", r.dir], r.dir);
    if (!t.ok) {
      failures.push({ id: r.id, lang: "TypeScript", combo: r.combo, out: t.out.split("\n").slice(0, 25).join("\n") });
      continue;
    }
    // then run the tests on plain node, with a jest-style expect()
    const tests = listTests(r.dir);
    if (!tests.length) continue;
    const run = sh(process.execPath, ["--experimental-transform-types", "--no-warnings", "--import", join(ROOT, "scripts/ts-test/shim.mjs"), "--test", "--test-reporter=dot", ...tests], r.dir);
    if (!run.ok) failures.push({ id: r.id, lang: "TypeScript", combo: r.combo, out: run.out.split("\n").slice(0, 30).join("\n") });
  }

const total = runs.Go.length + runs.Python.length + runs.TypeScript.length;
console.log("checked " + total + " installs (" + blocks.length + " blocks) · go " + (tools.go ? "on" : "SKIPPED") + " · python " + (tools.py ? "on" : "SKIPPED") + " · ts " + (tools.ts ? "on" : "SKIPPED"));
for (const f of failures) console.log("\n✗ " + f.id + " [" + f.lang + "] " + f.combo + "\n" + f.out.trim().split("\n").map((l) => "    " + l).join("\n"));
if (!failures.length) console.log("✓ every block compiles and passes its tests");
if (!keep) rmSync(work, { recursive: true, force: true });
else console.log("kept " + work);
process.exit(failures.length ? 1 : 0);
