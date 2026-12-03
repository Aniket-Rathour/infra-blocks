// Blocks can be a whole folder. These helpers turn a block's files into
// something a tree can show, and keep the paths tidy.

export const extOf = (p) => ((String(p).match(/\.([A-Za-z0-9]+)$/) || [])[1] || "").toLowerCase();
export const baseName = (p) => String(p).split("/").pop();

// "./a\\b//c.ts" -> "a/b/c.ts", and nothing that climbs out of the folder
export function cleanPath(p) {
  return String(p || "")
    .replace(/\\/g, "/")
    .split("/")
    .filter((s) => s && s !== "." && s !== "..")
    .join("/");
}

const STYLE = {
  ts: ["TS", "#3178c6"],
  tsx: ["TSX", "#3178c6"],
  js: ["JS", "#c9a400"],
  mjs: ["JS", "#c9a400"],
  go: ["GO", "#1aa0c4"],
  mod: ["MOD", "#1aa0c4"],
  py: ["PY", "#3c78b4"],
  rs: ["RS", "#c4562a"],
  java: ["JV", "#c2412d"],
  rb: ["RB", "#c23a3a"],
  php: ["PHP", "#6c78b8"],
  cs: ["C#", "#6a3fb5"],
  kt: ["KT", "#8a4fd6"],
  swift: ["SW", "#e0652a"],
  json: ["{}", "#b9741b"],
  yml: ["YML", "#b9741b"],
  yaml: ["YML", "#b9741b"],
  toml: ["TOML", "#b9741b"],
  md: ["MD", "#6b6e73"],
  sh: ["SH", "#2f9e5e"],
  sql: ["SQL", "#8a4fd6"],
  txt: ["TXT", "#8b8b86"],
  env: ["ENV", "#8b8b86"],
};

export const styleOf = (p) => {
  const [label, color] = STYLE[extOf(p)] || [(extOf(p) || "·").slice(0, 3).toUpperCase(), "#8b8b86"];
  return { label, color };
};

const testName = (file) => {
  const m = String(file).match(/^(.*)\.(\w+)$/);
  if (!m) return file + ".test";
  const [, name, ext] = m;
  if (ext === "go") return name + "_test.go";
  if (ext === "py") return "test_" + name + ".py";
  if (ext === "rb") return name + "_spec.rb";
  return name + ".test." + ext;
};
export { testName };

// All the files of one language of a block, in the order they are shown.
// `code` is the main file as the visitor has customized it.
export function entriesOf(variant, code) {
  const out = [{ path: variant.filename, code, kind: "main" }];
  (variant.files || []).forEach((f) => out.push({ path: f.path, code: f.code, kind: "file" }));
  const ext = extOf(variant.filename) || "txt";
  // the example and the test sit next to the main file
  const dir = variant.filename.includes("/") ? variant.filename.replace(/\/[^/]*$/, "/") : "";
  if (variant.usage && variant.usage.trim()) out.push({ path: dir + "example." + ext, code: variant.usage, kind: "usage" });
  if (variant.tests && variant.tests.trim()) out.push({ path: dir + testName(baseName(variant.filename)), code: variant.tests, kind: "tests" });
  return out;
}

export const isFolder = (v) => !!(v && v.files && v.files.length);
export const fileCountOf = (v) => (v ? 1 + (v.files || []).length + (v.usage?.trim() ? 1 : 0) + (v.tests?.trim() ? 1 : 0) : 0);
export const linesOf = (code) => String(code || "").split("\n").length;

// A nested tree from flat paths: folders first, then files, each sorted.
export function treeOf(entries) {
  const root = { type: "dir", name: "", path: "", children: [] };
  entries.forEach((e) => {
    const parts = e.path.split("/");
    let node = root;
    parts.forEach((name, i) => {
      const path = parts.slice(0, i + 1).join("/");
      if (i === parts.length - 1) {
        node.children.push({ type: "file", name, path, entry: e });
      } else {
        let d = node.children.find((c) => c.type === "dir" && c.name === name);
        if (!d) {
          d = { type: "dir", name, path, children: [] };
          node.children.push(d);
        }
        node = d;
      }
    });
  });
  const sort = (n) => {
    n.children.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));
    n.children.forEach((c) => c.type === "dir" && sort(c));
    return n;
  };
  return sort(root);
}

export const countFiles = (n) => (n.type === "file" ? 1 : n.children.reduce((s, c) => s + countFiles(c), 0));

// every file path under a node, depth first, in display order
export function flatFiles(n, collapsed = new Set(), out = []) {
  n.children.forEach((c) => {
    if (c.type === "file") out.push(c.path);
    else if (!collapsed.has(c.path)) flatFiles(c, collapsed, out);
  });
  return out;
}

// an ASCII-ish listing, for the small preview on cards
export function listing(entries, max = 8) {
  const rows = [];
  const walk = (n, depth) =>
    n.children.forEach((c) => {
      if (rows.length >= max) return;
      rows.push({ depth, name: c.name, dir: c.type === "dir", path: c.path });
      if (c.type === "dir") walk(c, depth + 1);
    });
  walk(treeOf(entries), 0);
  return rows;
}
