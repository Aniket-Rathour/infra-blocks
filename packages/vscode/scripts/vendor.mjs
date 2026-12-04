// Copies @infra-blocks/core into the extension so the .vsix has no dependencies.
import { cp, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const to = join(here, "../core");
await rm(to, { recursive: true, force: true });
await cp(join(here, "../../core/src"), to, { recursive: true });
console.log("vendored core -> packages/vscode/core");
