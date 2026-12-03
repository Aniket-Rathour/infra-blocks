import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validateRegistry } from "@infra-blocks/schema";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const registry = JSON.parse(readFileSync(join(root, "registry.json"), "utf8"));

const errors = validateRegistry(registry, {
  fileExists: (p) => existsSync(join(root, p)),
});

if (errors.length) {
  console.error("registry.json has " + errors.length + " problem(s):");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log("registry.json is valid: " + registry.items.length + " blocks");
