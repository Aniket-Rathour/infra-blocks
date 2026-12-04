// resolve "./retry" to "./retry.ts" the way bundlers do
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export async function resolve(spec, ctx, next) {
  if ((spec.startsWith("./") || spec.startsWith("../")) && !/\.\w+$/.test(spec) && ctx.parentURL) {
    for (const ext of [".ts", "/index.ts", ".js"]) {
      const url = new URL(spec + ext, ctx.parentURL);
      if (existsSync(fileURLToPath(url))) return next(url.href, ctx);
    }
  }
  return next(spec, ctx);
}
