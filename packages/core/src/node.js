import { mkdir, readFile, readdir, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { openRegistry } from "./registry.js";

// The Node side: a real filesystem for openWorkspace() and a reader for local registries.

export const nodeFs = {
  exists: (p) =>
    stat(p).then(
      () => true,
      () => false,
    ),
  read: (p) => readFile(p, "utf8"),
  async write(p, text) {
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, text);
  },
  remove: (p) => rm(p, { force: true }),
  // remove a folder only when it is empty, walking up through emptied parents
  async removeDir(p) {
    const walk = async (d) => {
      let items;
      try {
        items = await readdir(d);
      } catch {
        return;
      }
      for (const i of items) {
        const full = d + "/" + i;
        if ((await stat(full)).isDirectory()) await walk(full);
      }
      if (!(await readdir(d)).length) await rmdir(d);
    };
    await walk(p);
  },
};

// registry from a URL or a local path; INFRA_BLOCKS_REGISTRY overrides the default
export function openNodeRegistry(source) {
  const src = source || process.env.INFRA_BLOCKS_REGISTRY || undefined;
  const local = src && !/^https?:/i.test(src) ? resolve(src) : src;
  return openRegistry(local, { read: (p) => readFile(p, "utf8") });
}
