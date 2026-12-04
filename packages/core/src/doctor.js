import { barrelFor } from "./plan.js";
import { join } from "./project.js";
import { changedFiles } from "./workspace.js";

// Block doctor: looks over the installed blocks and says what is off, in plain words,
// with the command that fixes it. Every finding: { level: "error"|"warn"|"info", id, msg, fix }

// packages a block's code needs that the project may not have, read from its deps line
const NEEDS = [
  { re: /\bexpress\b/i, lang: "TypeScript", pkg: "express", file: "package.json" },
  { re: /\bpino\b/i, lang: "TypeScript", pkg: "pino", file: "package.json" },
  { re: /\bflask\b/i, lang: "Python", pkg: "flask", file: ["requirements.txt", "pyproject.toml"] },
  { re: /golang\.org\/x\/crypto/i, lang: "Go", pkg: "golang.org/x/crypto", file: "go.mod" },
];

const semverGt = (a, b) => {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
};

export async function doctor(ws, registry) {
  const out = [];
  const ids = Object.keys(ws.lock.blocks);
  if (!ids.length) {
    out.push({ level: "info", id: "", msg: "No blocks installed yet.", fix: "infra-blocks add <id>" });
    return { findings: out, score: 100 };
  }
  const read = async (p) => ((await ws.fs.exists(join(ws.root, p))) ? ws.fs.read(join(ws.root, p)) : "");
  const manifests = {};
  for (const f of ["package.json", "requirements.txt", "pyproject.toml", "go.mod"]) manifests[f] = await read(f);

  for (const id of ids) {
    const e = ws.lock.blocks[id];
    for (const c of await changedFiles(ws, id)) {
      if (c.state === "missing") out.push({ level: "error", id, msg: c.path + " is missing.", fix: "infra-blocks add " + id + " --force" });
      else out.push({ level: "info", id, msg: "You edited " + c.path + ". Updates will be written next to it as .incoming.", fix: "" });
    }
    if (await ws.fs.exists(join(ws.root, ws.dir, e.folder))) {
      for (const rel of Object.keys(e.files))
        if (await ws.fs.exists(join(ws.root, ws.dir, rel) + ".incoming"))
          out.push({ level: "warn", id, msg: "An update is waiting to be merged into " + rel + ".", fix: "merge " + rel + ".incoming by hand, then delete it" });
    }
    const meta = registry && registry.find(id);
    if (registry && !meta) out.push({ level: "warn", id, msg: "No longer in the registry. It keeps working, but will not get fixes.", fix: "" });
    if (meta && semverGt(meta.version, e.version)) out.push({ level: "warn", id, msg: "v" + meta.version + " is out (you have v" + e.version + ").", fix: "infra-blocks update " + id });
    if (meta && ws.project.lang !== e.lang && meta.languages.includes(ws.project.lang))
      out.push({ level: "info", id, msg: "Installed in " + e.lang + " but this project looks like " + ws.project.lang + ".", fix: "infra-blocks add " + id + " --lang " + ws.project.lang + " --force" });
    if (meta && meta.deps)
      for (const n of NEEDS) {
        if (n.lang !== e.lang || !n.re.test(meta.deps)) continue;
        const files = [].concat(n.file);
        const have = files.some((f) => manifests[f] && manifests[f].toLowerCase().includes(n.pkg.toLowerCase()));
        if (!have && files.some((f) => manifests[f] !== ""))
          out.push({ level: "error", id, msg: id + " needs " + n.pkg + ", which is not in " + files.filter((f) => manifests[f]).join(" / ") + ".", fix: n.lang === "Go" ? "go get " + n.pkg : n.lang === "Python" ? "pip install " + n.pkg : "npm i " + n.pkg });
      }
    for (const r of (meta && meta.requires) || []) if (!ws.lock.blocks[r]) out.push({ level: "error", id, msg: "Needs " + r + ", which is not installed.", fix: "infra-blocks add " + r });
  }

  // the barrel should match the lock exactly
  const entries = ids.map((id) => ({ id, ...ws.lock.blocks[id] }));
  for (const lang of [...new Set(entries.map((e) => e.lang))]) {
    const b = barrelFor(lang, entries);
    if (!b) continue;
    const have = await read(join(ws.dir, b.path));
    if (have !== b.content) out.push({ level: "warn", id: "", msg: join(ws.dir, b.path) + " is out of date or was edited.", fix: "infra-blocks doctor --fix" });
  }

  const weight = { error: 20, warn: 7, info: 0 };
  const score = Math.max(0, 100 - out.reduce((s, f) => s + weight[f.level], 0));
  return { findings: out, score };
}

// rewrite barrels from the lock (the only thing --fix touches)
export async function fixBarrels(ws) {
  const entries = Object.entries(ws.lock.blocks).map(([id, e]) => ({ id, ...e }));
  const done = [];
  for (const lang of [...new Set(entries.map((e) => e.lang))]) {
    const b = barrelFor(lang, entries);
    if (b) {
      await ws.fs.write(join(ws.root, ws.dir, b.path), b.content);
      done.push(join(ws.dir, b.path));
    }
  }
  return done;
}
