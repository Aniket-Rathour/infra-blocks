import { barrelFor, emptyLock, hash, LOCK, lockEntry, planBlock } from "./plan.js";
import { detectProject, join, readConfig } from "./project.js";

// The things you do to a project: add, remove, update, status.
// Works against any fs that implements:
//   exists(p) read(p) write(p, text) remove(p) [removeDir(p)]   (all async)
// so the CLI, the VS Code extension and tests share one engine.

export async function openWorkspace(fs, root = ".", overrides = {}) {
  const config = { ...(await readConfig(fs, root)), ...overrides };
  const project = await detectProject(fs, root, config);
  const dir = config.dir || project.dir;
  const lockPath = join(root, dir, LOCK);
  let lock;
  try {
    lock = JSON.parse(await fs.read(lockPath));
  } catch {
    lock = emptyLock(config.registry);
  }
  return { fs, root, config, project, dir, lockPath, lock };
}

const semverGt = (a, b) => {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
};

// which installed files the user has changed since infra-blocks wrote them
export async function changedFiles(ws, id) {
  const e = ws.lock.blocks[id];
  if (!e) return [];
  const out = [];
  for (const [rel, h] of Object.entries(e.files)) {
    const p = join(ws.root, ws.dir, rel);
    if (!(await ws.fs.exists(p))) out.push({ path: rel, state: "missing" });
    else if (hash(await ws.fs.read(p)) !== h) out.push({ path: rel, state: "modified" });
  }
  return out;
}

async function saveLockAndBarrels(ws) {
  const entries = Object.entries(ws.lock.blocks).map(([id, e]) => ({ id, ...e }));
  const langs = [...new Set(entries.map((e) => e.lang))];
  const written = [];
  for (const lang of langs) {
    const b = barrelFor(lang, entries);
    if (b) {
      await ws.fs.write(join(ws.root, ws.dir, b.path), b.content);
      written.push(join(ws.dir, b.path));
    }
  }
  // nothing left: tidy the barrels away too
  if (!entries.length) for (const f of ["index.ts", "index.js", "__init__.py", "README.md"]) if (await ws.fs.exists(join(ws.root, ws.dir, f))) await ws.fs.remove(join(ws.root, ws.dir, f));
  await ws.fs.write(ws.lockPath, JSON.stringify(ws.lock, null, 2) + "\n");
  return written;
}

/**
 * add(ws, registry, ["retry-backoff", "csrf-protection"], { lang, preset, values, force, dryRun, tests })
 * -> { added: [...], skipped: [...], problems: [...], barrels: [...] }
 * `values` may be keyed by block id ({ "retry-backoff": { jitter: "on" } }) or flat for a single block.
 */
export async function add(ws, registry, ids, opts = {}) {
  const report = { added: [], skipped: [], problems: [], barrels: [], stacks: [] };
  // "stack:auth-starter" expands to its blocks, each with the stack's preset for it
  const stackPresets = {};
  const expanded = [];
  for (const id of [].concat(ids)) {
    if (!String(id).startsWith("stack:")) {
      expanded.push(id);
      continue;
    }
    const st = registry.stack && registry.stack(id);
    if (!st) throw new Error('No stack called "' + id.slice(6) + '". Stacks: ' + ((registry.stacks && registry.stacks().map((s) => s.id).join(", ")) || "none") + ".");
    report.stacks.push(st.id);
    st.blocks.forEach((b) => {
      expanded.push(b);
      if (st.presets && st.presets[b]) stackPresets[b] = st.presets[b];
    });
  }
  const want = [...new Set(expanded)];
  // blocks can need other blocks; pull them in first
  const queue = [];
  const seen = new Set();
  const visit = async (id, why) => {
    if (seen.has(id)) return;
    seen.add(id);
    const block = await registry.get(id);
    for (const dep of block.requires || []) await visit(dep, id);
    queue.push({ block, why });
  };
  for (const id of want) await visit(id, null);

  for (const { block, why } of queue) {
    const id = block.id;
    const already = ws.lock.blocks[id];
    if (already && !opts.force && !want.includes(id)) continue; // a dependency we already have
    if (already && !opts.force) {
      report.skipped.push({ id, reason: "already installed (" + already.version + "). Use update, or --force to reinstall." });
      continue;
    }
    const vals = opts.values ? (opts.values[id] && typeof opts.values[id] === "object" ? opts.values[id] : want.length === 1 && !why ? opts.values : {}) : {};
    let plan;
    try {
      plan = planBlock(block, {
        lang: opts.lang || (already && already.lang),
        fallbackLang: ws.project.lang,
        preset: want.length === 1 && !why && opts.preset ? opts.preset : stackPresets[id],
        values: vals,
        dir: ws.dir,
        goModule: ws.project.goModule,
        tests: opts.tests,
      });
    } catch (x) {
      report.problems.push(x.message);
      continue;
    }
    if (plan.lang !== ws.project.lang && ws.project.languages.length && !opts.lang)
      report.problems.push(id + " has no " + ws.project.lang + " version; installed the " + plan.lang + " one.");
    report.problems.push(...plan.problems);

    // never clobber files the user wrote or edited
    if (!opts.force) {
      const mine = already ? await changedFiles(ws, id) : [];
      const clash = [];
      for (const f of plan.files) {
        const tracked = already && already.files[f.path.slice(ws.dir.length + 1)];
        if (!tracked && (await ws.fs.exists(join(ws.root, f.path)))) clash.push(f.path);
      }
      if (clash.length || mine.some((m) => m.state === "modified")) {
        report.skipped.push({ id, reason: "would overwrite " + (clash[0] || mine[0].path) + (clash.length > 1 ? " and " + (clash.length - 1) + " more" : "") + ". Use --force." });
        continue;
      }
    }
    if (!opts.dryRun) {
      for (const f of plan.files) await ws.fs.write(join(ws.root, f.path), f.content);
      ws.lock.blocks[id] = lockEntry(plan, ws.dir);
      if (why) ws.lock.blocks[id].requiredBy = why;
    }
    report.added.push({ id, version: plan.version, lang: plan.lang, files: plan.files.map((f) => f.path), exports: plan.exports, importLine: plan.importLine, values: plan.values, requiredBy: why || undefined });
  }
  if (!opts.dryRun && report.added.length) report.barrels = await saveLockAndBarrels(ws);
  return report;
}

export async function remove(ws, ids, { force } = {}) {
  const report = { removed: [], skipped: [], barrels: [] };
  for (const id of [].concat(ids)) {
    const e = ws.lock.blocks[id];
    if (!e) {
      report.skipped.push({ id, reason: "not installed" });
      continue;
    }
    const needed = Object.entries(ws.lock.blocks).filter(([k, x]) => k !== id && x.requiredBy === id && !ids.includes(k));
    if (needed.length && !force) {
      report.skipped.push({ id, reason: "needed by " + needed.map(([k]) => k).join(", ") });
      continue;
    }
    const mine = (await changedFiles(ws, id)).filter((m) => m.state === "modified");
    if (mine.length && !force) {
      report.skipped.push({ id, reason: "you changed " + mine.map((m) => m.path).join(", ") + ". Use --force to delete anyway." });
      continue;
    }
    for (const rel of Object.keys(e.files)) {
      const p = join(ws.root, ws.dir, rel);
      if (await ws.fs.exists(p)) await ws.fs.remove(p);
      if (await ws.fs.exists(p + ".incoming")) await ws.fs.remove(p + ".incoming");
    }
    if (ws.fs.removeDir) await ws.fs.removeDir(join(ws.root, ws.dir, e.folder));
    delete ws.lock.blocks[id];
    report.removed.push(id);
  }
  if (report.removed.length) report.barrels = await saveLockAndBarrels(ws);
  return report;
}

// installed blocks, whether you changed them, and whether the registry has newer
export async function status(ws, registry) {
  const out = [];
  for (const [id, e] of Object.entries(ws.lock.blocks)) {
    const latest = registry ? registry.find(id)?.version : null;
    out.push({
      id,
      version: e.version,
      latest,
      outdated: !!latest && semverGt(latest, e.version),
      lang: e.lang,
      exports: e.exports,
      values: e.values,
      changed: await changedFiles(ws, id),
      requiredBy: e.requiredBy,
    });
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * update: re-plan with the same language and picks. Untouched files are replaced;
 * files you edited are left alone and the new version is written next to them as
 * <file>.incoming so you can merge by hand.
 */
export async function update(ws, registry, ids, opts = {}) {
  const report = { updated: [], current: [], incoming: [], problems: [] };
  const targets = ids && ids.length ? ids : Object.keys(ws.lock.blocks);
  for (const id of targets) {
    const e = ws.lock.blocks[id];
    if (!e) {
      report.problems.push(id + " is not installed.");
      continue;
    }
    const block = await registry.get(id);
    if (!opts.force && !semverGt(block.version || "1.0.0", e.version) && !opts.values) {
      report.current.push(id);
      continue;
    }
    const plan = planBlock(block, { lang: e.lang, values: { ...e.values, ...(opts.values || {}) }, dir: ws.dir, goModule: ws.project.goModule, tests: opts.tests });
    const edited = new Set((await changedFiles(ws, id)).filter((m) => m.state === "modified").map((m) => m.path));
    const files = {};
    for (const f of plan.files) {
      const rel = f.path.slice(ws.dir.length + 1);
      if (edited.has(rel)) {
        if (!opts.dryRun) await ws.fs.write(join(ws.root, f.path) + ".incoming", f.content);
        report.incoming.push(f.path);
        files[rel] = e.files[rel];
      } else {
        if (!opts.dryRun) await ws.fs.write(join(ws.root, f.path), f.content);
        files[rel] = hash(f.content);
      }
    }
    if (!opts.dryRun) ws.lock.blocks[id] = { ...lockEntry(plan, ws.dir), files, requiredBy: e.requiredBy };
    report.updated.push({ id, from: e.version, to: plan.version });
  }
  if (!opts.dryRun && report.updated.length) await saveLockAndBarrels(ws);
  return report;
}
