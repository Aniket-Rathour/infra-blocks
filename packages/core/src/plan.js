import { resolveCode } from "./patch.js";
import { exportsOf, goPackageOf } from "./exports.js";
import { join } from "./project.js";
import { withImports } from "./imports.js";

// Turning one block + one language + some option picks into files on disk.
// Pure: no fs, no network. Node, VS Code and the browser all call this.
//
// Layout (TypeScript, the same idea everywhere):
//   blocks/
//     index.ts              <- barrel: export { retry } from "./retry-backoff"
//     blocks.lock.json      <- what is installed, from where, and file hashes
//     retry-backoff/
//       index.ts            <- export * from "./retry"
//       retry.ts            <- the code, with the options you picked baked in
//       retry.test.ts
//       README.md           <- what it is, how to call it, which options

export const EXT = { Go: "go", TypeScript: "ts", JavaScript: "js", Python: "py", Rust: "rs", Java: "java", Ruby: "rb", PHP: "php", "C#": "cs", Kotlin: "kt", Swift: "swift" };
const COMMENT = { Python: "#", Ruby: "#" };

// quick, stable content hash (cyrb53): change detection, not security
export function hash(str) {
  let h1 = 0xdeadbeef,
    h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

// "retry-backoff" -> folder name per language
export function folderName(lang, id) {
  if (lang === "Python") return id.replace(/[^a-z0-9]+/gi, "_").replace(/^(\d)/, "_$1");
  if (lang === "Go") return id.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return id;
}

const testName = (file) => {
  const m = String(file).match(/^(.*)\.(\w+)$/);
  if (!m) return file + ".test";
  const [, name, ext] = m;
  if (ext === "go") return name + "_test.go";
  if (ext === "py") return "test_" + name + ".py";
  if (ext === "rb") return name + "_spec.rb";
  return name + ".test." + ext;
};
const baseName = (p) => String(p).split("/").pop();
const dirOf = (p) => (String(p).includes("/") ? String(p).replace(/\/[^/]*$/, "") : "");
const stripExt = (p) => String(p).replace(/\.[^./]+$/, "");

// option picks: preset first, then explicit values; unknown ids are refused loudly
export function resolveValues(block, { preset, values = {} } = {}) {
  const out = {};
  const problems = [];
  if (preset) {
    const p = (block.presets || []).find((x) => x.id === preset);
    if (!p) problems.push(`No preset "${preset}" on ${block.id}. Try: ${(block.presets || []).map((x) => x.id).join(", ") || "none"}.`);
    else Object.assign(out, p.values);
  }
  for (const [k, v] of Object.entries(values)) {
    const o = (block.options || []).find((x) => x.id === k);
    if (!o) {
      problems.push(`${block.id} has no option "${k}". Options: ${(block.options || []).map((x) => x.id).join(", ") || "none"}.`);
      continue;
    }
    const val = v === true ? "on" : v === false ? "off" : String(v);
    if (!o.choices.some((c) => c.id === val)) {
      problems.push(`"${k}" on ${block.id} can be ${o.choices.map((c) => c.id).join(" | ")}, not "${val}".`);
      continue;
    }
    out[k] = val;
  }
  // fill defaults so the lockfile records the full picture
  (block.options || []).forEach((o) => {
    if (!(o.id in out)) out[o.id] = o.default;
  });
  return { values: out, problems };
}

export function pickLanguage(block, wanted = [], fallback) {
  for (const l of [].concat(wanted)) if (block.languages.includes(l)) return l;
  if (fallback && block.languages.includes(fallback)) return fallback;
  return block.languages[0];
}

function header(lang, block, values) {
  const c = COMMENT[lang] || "//";
  const changed = (block.options || []).filter((o) => values[o.id] !== o.default).map((o) => o.id + "=" + values[o.id]);
  return (
    c + " infra-blocks: " + block.id + "@" + (block.version || "1.0.0") + (changed.length ? " (" + changed.join(", ") + ")" : "") + "\n" +
    c + " Managed by infra-blocks. Edit freely; `infra-blocks update` keeps your edits and shows a diff.\n"
  );
}

// Go files need a package clause; blocks are written without one when they are single files
function goize(code, pkg) {
  return goPackageOf(code) ? code : "package " + pkg + "\n\n" + code;
}

function readme(block, lang, values, main, exp, importLine) {
  const picked = (block.options || [])
    .map((o) => {
      const ch = o.choices.find((c) => c.id === values[o.id]);
      return "- **" + o.label + "**: " + (ch ? ch.label : values[o.id]) + (values[o.id] === o.default ? " (default)" : "");
    })
    .join("\n");
  const fence = { TypeScript: "ts", Go: "go", Python: "python" }[lang] || "";
  const v = block.variants[lang];
  return [
    "# " + block.title,
    "",
    block.about || block.note || "",
    "",
    "```" + fence,
    importLine,
    "```",
    "",
    exp.length ? "Exports: " + exp.map((n) => "`" + n + "`").join(", ") : "",
    "",
    v.usage ? "## Usage\n\n```" + fence + "\n" + v.usage + "\n```\n" : "",
    picked ? "## Options\n\n" + picked + "\n" : "",
    (block.notes || []).length ? "## Notes\n\n" + block.notes.map((n) => "- " + n).join("\n") + "\n" : "",
    block.deps && block.deps !== "none" ? "Needs: " + block.deps + "\n" : "",
    "---",
    "",
    "`" + block.id + "@" + (block.version || "1.0.0") + "` · " + lang + " · " + (block.license || "MIT") + " · main file `" + main + "`",
    "",
  ]
    .filter((l) => l !== null)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

// The import line a user writes, relative to the project root.
export function importLineFor(lang, entry, ctx = {}) {
  const names = (entry.exports || []).slice(0, 4).join(", ");
  if (lang === "Go") return 'import "' + (ctx.goModule ? ctx.goModule + "/" : "./") + join(ctx.dir || "internal/blocks", entry.folder) + '"';
  if (lang === "Python") return "from " + (ctx.dir || "blocks").replace(/^src\//, "").replace(/\//g, ".") + " import " + (names || entry.folder);
  if (lang === "TypeScript" || lang === "JavaScript") return "import { " + (names || "/* … */") + ' } from "./' + (ctx.dir || "blocks") + '";';
  return "// " + join(ctx.dir || "blocks", entry.folder);
}

/**
 * planBlock(block, { lang, preset, values, dir, goModule, tests })
 * -> { id, version, lang, folder, values, exports, types, files: [{ path, content, kind }], problems }
 * Paths are relative to the project root.
 */
export function planBlock(block, opts = {}) {
  const lang = pickLanguage(block, opts.lang ? [opts.lang] : [], opts.fallbackLang);
  const v = block.variants && block.variants[lang];
  if (!v) throw new Error(block.id + " has no " + lang + " version.");
  const { values, problems } = resolveValues(block, opts);
  const dir = opts.dir || "blocks";
  const folder = folderName(lang, block.id);
  const root = join(dir, folder);
  const { code, conflicts } = resolveCode(v.code, block.options || [], lang, values);
  if (conflicts && conflicts.length) problems.push(conflicts.length + " option edit(s) on " + block.id + " overlap; the later one won. Check the code.");

  const goPkg = lang === "Go" ? goPackageOf(code) || goPackageOf((v.files || [])[0]?.code || "") || folder : "";
  // a file as it must look on disk: package clause (Go) and the imports it uses
  const shape = (c, path = "") => (/\.(go|py|ts|tsx|mts|js)$/.test(path) || !path ? withImports(lang, lang === "Go" ? goize(c, goPkg) : c) : c);

  const files = [];
  const main = v.filename;
  files.push({ path: join(root, main), content: header(lang, block, values) + shape(code, main) + "\n", kind: "main" });
  (v.files || []).forEach((f) => files.push({ path: join(root, f.path), content: shape(f.code, f.path) + "\n", kind: "file" }));
  if (opts.tests !== false && v.tests && v.tests.trim()) {
    const t = join(dirOf(main), testName(baseName(main)));
    files.push({ path: join(root, t), content: shape(v.tests, t) + "\n", kind: "test" });
  }

  // what this block gives the project
  const sources = files.filter((f) => f.kind !== "test");
  const ex = sources.map((f) => exportsOf(lang, f.kind === "main" ? code : f.content));
  // a folder block's entry file decides what is public
  const entry = (v.files || []).length ? [ex[0]] : ex;
  const names = [...new Set(entry.flatMap((e) => e.names))];
  const types = [...new Set(entry.flatMap((e) => [...e.types]))];

  // per-block index (TS / Python) so the folder itself is importable
  if (lang === "TypeScript" || lang === "JavaScript") {
    const spec = "./" + stripExt(main);
    files.push({
      path: join(root, "index." + EXT[lang]),
      content: (names.length ? 'export * from "' + spec + '";\n' : "// " + block.id + " has no named exports; import " + spec + " directly.\n"),
      kind: "index",
    });
  }
  if (lang === "Python") {
    const mod = "." + stripExt(main).replace(/\//g, ".");
    files.push({
      path: join(root, "__init__.py"),
      content: (names.length ? "from " + mod + " import " + names.join(", ") + "\n\n__all__ = [" + names.map((n) => '"' + n + '"').join(", ") + "]\n" : "from " + mod + " import *  # noqa: F401,F403\n"),
      kind: "index",
    });
  }

  // tests are written as if the block were in scope; on disk they import it
  const test = files.find((f) => f.kind === "test");
  if (test && names.length) {
    // the test sits next to the main file, so it imports it by its own name
    const spec = "./" + baseName(stripExt(main));
    // Python tests may also reach for module-level names (MASK, request_id) that aren't in __all__
    const extra = lang === "Python" ? [...code.matchAll(/^([A-Za-z]\w*)\s*(?::[^=\n]+)?=(?!=)/gm)].map((m) => m[1]).filter((n) => !names.includes(n)) : [];
    const uses = [...names, ...new Set(extra)].filter((n) => new RegExp("\\b" + n + "\\b").test(test.content));
    if (uses.length && lang === "Python" && !/^from \.\S* import/m.test(test.content))
      test.content = "from ." + baseName(stripExt(main)) + " import " + uses.join(", ") + "\n\n" + test.content;
    if (uses.length && (lang === "TypeScript" || lang === "JavaScript") && !new RegExp("from [\"']" + spec.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[\"']").test(test.content))
      test.content = "import { " + uses.join(", ") + ' } from "' + spec + '";\n' + test.content;
  }

  const entryOut = { id: block.id, version: block.version || "1.0.0", lang, folder, values, exports: names, types };
  const importLine = importLineFor(lang, entryOut, { dir, goModule: opts.goModule });
  // a folder block may bring its own README; ours only fills the gap
  if (!files.some((f) => f.path === join(root, "README.md")))
    files.push({ path: join(root, "README.md"), content: readme(block, lang, values, main, names, importLine), kind: "readme" });

  return { ...entryOut, files, problems, importLine };
}

// camelCase prefix for a name that two blocks both export: jwt-signing + sign -> jwtSigningSign
const camel = (s) => s.replace(/[-_]+(\w)/g, (_, c) => c.toUpperCase());
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/**
 * The one file a user imports from. Clashing names get the block id in front,
 * and the barrel says so in a comment, so nothing silently disappears.
 */
export function barrelFor(lang, entries) {
  const list = entries.filter((e) => e.lang === lang).sort((a, b) => a.id.localeCompare(b.id));
  const count = {};
  list.forEach((e) => e.exports.forEach((n) => (count[n] = (count[n] || 0) + 1)));
  const alias = (e, n) => (count[n] > 1 ? camel(e.id) + cap(n) : n);
  const banner = (c) => c + " Generated by infra-blocks. Rebuilt on every add/remove; do not edit.\n";

  if (lang === "TypeScript" || lang === "JavaScript") {
    let out = banner("//");
    const clashes = Object.keys(count).filter((n) => count[n] > 1);
    if (clashes.length) out += "// Renamed because two blocks export them: " + clashes.join(", ") + "\n";
    out += "\n";
    list.forEach((e) => {
      const values = e.exports.filter((n) => !(e.types || []).includes(n));
      const types = e.exports.filter((n) => (e.types || []).includes(n));
      const fmt = (ns) => ns.map((n) => (alias(e, n) === n ? n : n + " as " + alias(e, n))).join(", ");
      if (values.length) out += "export { " + fmt(values) + ' } from "./' + e.folder + '";\n';
      if (types.length) out += "export type { " + fmt(types) + ' } from "./' + e.folder + '";\n';
      if (!e.exports.length) out += 'export * as ' + camel(e.id) + ' from "./' + e.folder + '";\n';
    });
    return { path: "index." + EXT[lang], content: out };
  }
  if (lang === "Python") {
    let out = banner("#") + "\n";
    const all = [];
    list.forEach((e) => {
      const parts = e.exports.map((n) => (alias(e, n) === n ? n : n + " as " + alias(e, n)));
      if (parts.length) out += "from ." + e.folder + " import " + parts.join(", ") + "\n";
      e.exports.forEach((n) => all.push(alias(e, n)));
    });
    out += "\n__all__ = [" + all.map((n) => '"' + n + '"').join(", ") + "]\n";
    return { path: "__init__.py", content: out };
  }
  if (lang === "Go") {
    // Go has no barrels: one package per block. Leave a map instead.
    let out = "# Blocks in this folder\n\nGenerated by infra-blocks. Each folder is its own Go package.\n\n| Block | Import | Exports |\n| --- | --- | --- |\n";
    list.forEach((e) => (out += "| " + e.id + " | `" + e.folder + "` | " + e.exports.map((n) => "`" + e.folder + "." + n + "`").join(", ") + " |\n"));
    return { path: "README.md", content: out };
  }
  return null;
}

export const LOCK = "blocks.lock.json";

export function emptyLock(registry) {
  return { $schema: "https://infra-blocks.dev/schema/lock.json", lockfileVersion: 1, registry: registry || "", blocks: {} };
}

// lock entry for a planned block
export function lockEntry(plan, root = "") {
  const files = {};
  plan.files.forEach((f) => (files[root ? f.path.slice(root.length).replace(/^\//, "") : f.path] = hash(f.content)));
  return {
    version: plan.version,
    lang: plan.lang,
    folder: plan.folder,
    values: plan.values,
    exports: plan.exports,
    types: plan.types,
    installedAt: new Date().toISOString(),
    files,
  };
}
