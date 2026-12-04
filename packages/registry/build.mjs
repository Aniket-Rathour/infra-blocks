#!/usr/bin/env node
// Builds the registry every tool reads, from the website's catalogue.
//
//   node packages/registry/build.mjs                    # from apps/web/src/data/blocks.js (the seed)
//   node packages/registry/build.mjs --from catalog.json # from an admin "Export JSON" / "Publish registry" file
//
// Writes packages/registry/registry.json + blocks/<id>.json and mirrors them to
// apps/web/public/registry/ so the site serves the same files.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildRegistry } from "./lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const args = process.argv.slice(2);
const from = args.includes("--from") ? args[args.indexOf("--from") + 1] : null;

let catalog;
if (from) catalog = JSON.parse(await readFile(resolve(from), "utf8"));
else catalog = (await import(pathToFileURL(join(root, "apps/web/src/data/blocks.js")).href)).SEED;
if (!Array.isArray(catalog)) catalog = catalog.blocks || catalog.catalog;

const pkg = JSON.parse(await readFile(join(here, "package.json"), "utf8"));
const { index, blocks, warnings } = buildRegistry(catalog, { version: pkg.version });

for (const out of [here, join(root, "apps/web/public/registry")]) {
  await rm(join(out, "blocks"), { recursive: true, force: true });
  await mkdir(join(out, "blocks"), { recursive: true });
  await writeFile(join(out, "registry.json"), JSON.stringify(index, null, 2) + "\n");
  for (const b of blocks) await writeFile(join(out, "blocks", b.id + ".json"), JSON.stringify(b, null, 2) + "\n");
}
warnings.forEach((w) => console.warn("warn:", w));
console.log("registry: " + index.blocks.length + " blocks, " + index.blocks.reduce((n, b) => n + b.languages.length, 0) + " language versions" + (from ? " (from " + from + ")" : ""));
