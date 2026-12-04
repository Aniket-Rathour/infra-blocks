// What a file gives the rest of a project: the names a barrel re-exports, so
// the user writes `import { retry, csrf } from "./blocks"` and nothing else.
// Regexes, not parsers: blocks are small, flat and written to be read.

const TS =
  /^export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|abstract\s+class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm;
const TS_LIST = /^export\s*\{([^}]+)\}\s*;?\s*$/gm;
const GO_FUNC = /^func\s+([A-Z]\w*)\s*[[(]/gm;
const GO_TYPE = /^type\s+([A-Z]\w*)\s/gm;
const GO_VAR = /^(?:var|const)\s+([A-Z]\w*)\s/gm;
const PY = /^(?:async\s+)?(?:def|class)\s+([A-Za-z]\w*)/gm;
const PY_ALL = /^__all__\s*=\s*\[([^\]]*)\]/m;

const all = (re, s) => [...String(s).matchAll(re)].map((m) => m[1]);
const uniq = (a) => [...new Set(a)];

// type-only names matter for the barrel: `export type { X }` in isolatedModules
export function tsExports(code) {
  const out = [];
  const types = new Set();
  for (const m of String(code).matchAll(TS)) {
    out.push(m[1]);
    if (/^export\s+(?:declare\s+)?(?:interface|type)\s/.test(m[0])) types.add(m[1]);
  }
  for (const m of String(code).matchAll(TS_LIST))
    m[1]
      .split(",")
      .map((x) => x.trim().split(/\s+as\s+/).pop().trim())
      .filter((x) => /^[A-Za-z_$][\w$]*$/.test(x))
      .forEach((x) => out.push(x));
  return { names: uniq(out).filter((n) => n !== "default"), types };
}

export function goExports(code) {
  return { names: uniq([...all(GO_FUNC, code), ...all(GO_TYPE, code), ...all(GO_VAR, code)]), types: new Set(all(GO_TYPE, code)) };
}

export function pyExports(code) {
  const declared = String(code).match(PY_ALL);
  if (declared)
    return {
      names: declared[1]
        .split(",")
        .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
        .filter(Boolean),
      types: new Set(),
    };
  // public top-level names only; tests are not part of the API
  return { names: uniq(all(PY, code)).filter((n) => !n.startsWith("_") && !n.startsWith("test_") && !n.startsWith("Test")), types: new Set() };
}

export function exportsOf(lang, code) {
  if (lang === "TypeScript" || lang === "JavaScript") return tsExports(code);
  if (lang === "Go") return goExports(code);
  if (lang === "Python") return pyExports(code);
  return { names: [], types: new Set() };
}

export const goPackageOf = (code) => (String(code).match(/^package\s+(\w+)/m) || [])[1] || "";
