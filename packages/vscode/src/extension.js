// infra-blocks for VS Code, Antigravity, Cursor and Windsurf.
// One engine (@infra-blocks/core) does the work; this file is the editor glue:
// a Library webview to browse and add, a tree of what the project has, commands,
// update alerts and doctor diagnostics.
const vscode = require("vscode");
const path = require("path");
const { pathToFileURL } = require("url");
const fs = require("fs");

let core; // ESM, loaded once
async function loadCore() {
  if (core) return core;
  const vendored = path.join(__dirname, "../core/index.js");
  const mono = path.join(__dirname, "../../core/src/index.js");
  core = await import(pathToFileURL(fs.existsSync(vendored) ? vendored : mono).href);
  return core;
}

// ---- filesystem over workspace.fs: works for local, remote and virtual folders ----
const dec = new TextDecoder();
const enc = new TextEncoder();
const uriOf = (p) => (typeof p === "string" ? vscode.Uri.file(p) : p);
const wsFs = {
  async exists(p) {
    try {
      await vscode.workspace.fs.stat(uriOf(p));
      return true;
    } catch {
      return false;
    }
  },
  read: async (p) => dec.decode(await vscode.workspace.fs.readFile(uriOf(p))),
  async write(p, text) {
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.dirname(p)));
    await vscode.workspace.fs.writeFile(uriOf(p), enc.encode(text));
  },
  remove: (p) => vscode.workspace.fs.delete(uriOf(p), { useTrash: true }).then(undefined, () => {}),
  async removeDir(p) {
    const walk = async (d) => {
      let items;
      try {
        items = await vscode.workspace.fs.readDirectory(uriOf(d));
      } catch {
        return;
      }
      for (const [name, type] of items) if (type === vscode.FileType.Directory) await walk(path.join(d, name));
      if (!(await vscode.workspace.fs.readDirectory(uriOf(d))).length) await vscode.workspace.fs.delete(uriOf(d));
    };
    await walk(p);
  },
};

// ---- state ----
const cfg = () => vscode.workspace.getConfiguration("infraBlocks");
let registry = null;
let registrySource = "";
const out = vscode.window.createOutputChannel("infra-blocks");

function root() {
  const ed = vscode.window.activeTextEditor;
  const f = ed && vscode.workspace.getWorkspaceFolder(ed.document.uri);
  const folder = f || (vscode.workspace.workspaceFolders || [])[0];
  return folder ? folder.uri.fsPath : null;
}

async function getRegistry(force) {
  const c = await loadCore();
  const r = root();
  let src = cfg().get("registry") || "";
  if (!src && r) {
    try {
      src = JSON.parse(await wsFs.read(path.join(r, "infra-blocks.json"))).registry || "";
    } catch {
      /* no project config */
    }
  }
  src = src || c.DEFAULT_REGISTRY;
  if (registry && registrySource === src && !force) return registry;
  const local = !/^https?:/i.test(src) && r ? path.resolve(r, src) : src;
  registry = await c.openRegistry(local, { read: (p) => fs.promises.readFile(p, "utf8") });
  registrySource = src;
  return registry;
}

async function workspace() {
  const r = root();
  if (!r) throw new Error("Open a folder first: blocks are added to a project.");
  const c = await loadCore();
  const o = {};
  if (cfg().get("directory")) o.dir = cfg().get("directory");
  if (cfg().get("language")) o.language = cfg().get("language");
  return c.openWorkspace(wsFs, r, o);
}

// ---- actions shared by the webview, tree and commands ----
async function addBlock(id, opts = {}) {
  const c = await loadCore();
  const [reg, ws] = await Promise.all([getRegistry(), workspace()]);
  const rep = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Adding " + id + "…" }, () =>
    c.add(ws, reg, [id], { lang: opts.lang, values: opts.values, preset: opts.preset, force: opts.force, tests: cfg().get("includeTests") }),
  );
  rep.problems.forEach((p) => out.appendLine("! " + p));
  if (rep.skipped.length && !rep.added.length) {
    const s = rep.skipped[0];
    const pick = await vscode.window.showWarningMessage(id + ": " + s.reason, "Replace it", "Open it");
    if (pick === "Replace it") return addBlock(id, { ...opts, force: true });
    if (pick === "Open it") return openBlock(id);
    return null;
  }
  const a = rep.added.find((x) => x.id === id) || rep.added[0];
  const more = rep.added.length > 1 ? " (+" + (rep.added.length - 1) + " it needs)" : "";
  refreshAll();
  const pick = await vscode.window.showInformationMessage("Added " + id + more + ". " + a.importLine, "Copy import", "Open file", "Insert import");
  if (pick === "Copy import") vscode.env.clipboard.writeText(a.importLine);
  if (pick === "Open file") openBlock(id);
  if (pick === "Insert import") insertImport(id);
  return a;
}

async function openBlock(id) {
  const ws = await workspace();
  const e = ws.lock.blocks[id];
  if (!e) return;
  const main = Object.keys(e.files).find((f) => !/README\.md$|index\.(ts|js)$|__init__\.py$|test|_test\./.test(f)) || Object.keys(e.files)[0];
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(path.join(ws.root, ws.dir, main)));
  vscode.window.showTextDocument(doc, { preview: false });
}

async function removeBlock(id) {
  const c = await loadCore();
  const ws = await workspace();
  const sure = await vscode.window.showWarningMessage("Remove " + id + " from this project?", { modal: true, detail: "Its files go to the trash. Code that imports it will need changing." }, "Remove");
  if (sure !== "Remove") return;
  let rep = await c.remove(ws, [id]);
  if (rep.skipped.length) {
    const force = await vscode.window.showWarningMessage(id + ": " + rep.skipped[0].reason, { modal: true }, "Remove anyway");
    if (force) rep = await c.remove(await workspace(), [id], { force: true });
  }
  if (rep.removed.length) vscode.window.showInformationMessage("Removed " + id + ".");
  refreshAll();
}

async function updateBlocks(ids) {
  const c = await loadCore();
  const [reg, ws] = await Promise.all([getRegistry(true), workspace()]);
  const rep = await c.update(ws, reg, ids);
  const msg = rep.updated.length ? "Updated " + rep.updated.map((u) => u.id + " → " + u.to).join(", ") + "." : "Everything is up to date.";
  if (rep.incoming.length) {
    const pick = await vscode.window.showWarningMessage(msg + " You edited " + rep.incoming.length + " file(s); the new code is next to them as .incoming.", "Compare");
    if (pick === "Compare") {
      const f = path.join(ws.root, rep.incoming[0]);
      vscode.commands.executeCommand("vscode.diff", vscode.Uri.file(f), vscode.Uri.file(f + ".incoming"), path.basename(f) + ": yours ↔ new");
    }
  } else vscode.window.showInformationMessage(msg);
  refreshAll();
}

// put `import { retry } from "./blocks"` at the top of the file you are in
async function insertImport(id) {
  const c = await loadCore();
  const ed = vscode.window.activeTextEditor;
  const ws = await workspace();
  if (!id) {
    const pick = await vscode.window.showQuickPick(
      Object.entries(ws.lock.blocks).map(([k, e]) => ({ label: k, description: e.exports.join(", ") })),
      { placeHolder: "Import which block?" },
    );
    if (!pick) return;
    id = pick.label;
  }
  const e = ws.lock.blocks[id];
  if (!ed || !e) return;
  const file = ed.document.uri.fsPath;
  let line;
  if (e.lang === "TypeScript") {
    let rel = path.relative(path.dirname(file), path.join(ws.root, ws.dir)).split(path.sep).join("/");
    if (!rel.startsWith(".")) rel = "./" + rel;
    line = "import { " + e.exports.join(", ") + ' } from "' + rel + '";';
  } else line = c.importLineFor(e.lang, { ...e, id }, { dir: ws.dir, goModule: ws.project.goModule });
  const text = ed.document.getText();
  if (text.includes(line)) return vscode.window.setStatusBarMessage("Already imported", 2000);
  // after the last import line, or at the top
  const lines = text.split("\n");
  let at = 0;
  lines.forEach((l, i) => /^(import|from)\s/.test(l) && (at = i + 1));
  await ed.edit((b) => b.insert(new vscode.Position(at, 0), line + "\n"));
}

// ---- doctor: output + problems panel ----
const diags = vscode.languages.createDiagnosticCollection("infra-blocks");
async function runDoctor(quiet) {
  const c = await loadCore();
  const ws = await workspace();
  const reg = await getRegistry().catch(() => null);
  const rep = await c.doctor(ws, reg);
  diags.clear();
  const lockUri = vscode.Uri.file(ws.lockPath);
  const sev = { error: vscode.DiagnosticSeverity.Error, warn: vscode.DiagnosticSeverity.Warning, info: vscode.DiagnosticSeverity.Information };
  diags.set(
    lockUri,
    rep.findings.filter((f) => f.level !== "info").map((f) => {
      const d = new vscode.Diagnostic(new vscode.Range(0, 0, 0, 1), (f.id ? f.id + ": " : "") + f.msg + (f.fix ? "  →  " + f.fix : ""), sev[f.level]);
      d.source = "block doctor";
      return d;
    }),
  );
  out.appendLine("Block doctor: " + rep.score + "/100");
  rep.findings.forEach((f) => out.appendLine("  [" + f.level + "] " + (f.id ? f.id + " " : "") + f.msg + (f.fix ? "  → " + f.fix : "")));
  if (!quiet) {
    const bad = rep.findings.filter((f) => f.level !== "info").length;
    const pick = await vscode.window.showInformationMessage("Block doctor: " + rep.score + "/100" + (bad ? " · " + bad + " to look at" : " · all healthy"), ...(bad ? ["Show", "Fix barrel"] : []));
    if (pick === "Show") out.show();
    if (pick === "Fix barrel") {
      await c.fixBarrels(ws);
      runDoctor(true);
    }
  }
  return rep;
}

// ---- tree: blocks in this project ----
class InstalledTree {
  constructor() {
    this._ev = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._ev.event;
    this.items = [];
  }
  refresh() {
    this._ev.fire();
  }
  async getChildren(el) {
    if (el) return [];
    try {
      const c = await loadCore();
      const ws = await workspace();
      const reg = await getRegistry().catch(() => null);
      this.items = await c.status(ws, reg);
      updateStatusBar(this.items);
      return this.items;
    } catch {
      updateStatusBar([]);
      return [];
    }
  }
  getTreeItem(s) {
    const t = new vscode.TreeItem(s.id, vscode.TreeItemCollapsibleState.None);
    t.description = "v" + s.version + (s.outdated ? " → v" + s.latest : "") + (s.changed.length ? " · edited" : "") + " · " + s.exports.join(", ");
    t.tooltip = new vscode.MarkdownString("**" + s.id + "** v" + s.version + " (" + s.lang + ")\n\nExports: `" + s.exports.join("`, `") + "`" + (s.requiredBy ? "\n\nAdded because " + s.requiredBy + " needs it." : ""));
    t.iconPath = new vscode.ThemeIcon(s.outdated ? "arrow-circle-up" : s.changed.length ? "edit" : "package", s.outdated ? new vscode.ThemeColor("charts.yellow") : undefined);
    t.contextValue = s.outdated ? "block-outdated" : "block";
    t.command = { command: "infraBlocks.open", title: "Open", arguments: [s] };
    return t;
  }
}
const tree = new InstalledTree();

// ---- status bar + update alerts ----
const bar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 20);
let alerted = new Set();
function updateStatusBar(items) {
  if (!items.length) return bar.hide();
  const up = items.filter((s) => s.outdated);
  bar.text = "$(package) " + items.length + (up.length ? " · $(arrow-circle-up) " + up.length : "");
  bar.tooltip = items.length + " infra-blocks in this project" + (up.length ? "; " + up.length + " can be updated" : "");
  bar.command = up.length ? "infraBlocks.updateAll" : "infraBlocks.doctor";
  bar.show();
  if (up.length && cfg().get("checkForUpdates")) {
    const fresh = up.filter((s) => !alerted.has(s.id + s.latest));
    if (fresh.length) {
      fresh.forEach((s) => alerted.add(s.id + s.latest));
      vscode.window
        .showInformationMessage(
          fresh.length === 1 ? fresh[0].id + " v" + fresh[0].latest + " is out (you have v" + fresh[0].version + ")." : fresh.length + " blocks have newer versions.",
          "Update",
          "Later",
        )
        .then((p) => p === "Update" && updateBlocks(fresh.map((s) => s.id)));
    }
  }
}

// ---- the Library webview ----
class LibraryView {
  constructor(ctx) {
    this.ctx = ctx;
  }
  resolveWebviewView(view) {
    this.view = view;
    const media = vscode.Uri.joinPath(this.ctx.extensionUri, "media");
    view.webview.options = { enableScripts: true, localResourceRoots: [media] };
    const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const css = view.webview.asWebviewUri(vscode.Uri.joinPath(media, "library.css"));
    const js = view.webview.asWebviewUri(vscode.Uri.joinPath(media, "library.js"));
    view.webview.html = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${view.webview.cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="${css}"></head>
<body><div id="app"><p class="muted pad">Loading the library…</p></div><script nonce="${nonce}" src="${js}"></script></body></html>`;
    view.webview.onDidReceiveMessage((m) => this.on(m).catch((e) => this.post({ type: "error", message: e.message })));
  }
  post(m) {
    if (this.view) this.view.webview.postMessage(m);
  }
  async sendIndex(force) {
    const reg = await getRegistry(force);
    let installed = {};
    let project = null;
    try {
      const ws = await workspace();
      installed = Object.fromEntries(Object.entries(ws.lock.blocks).map(([k, e]) => [k, { version: e.version, lang: e.lang }]));
      project = { lang: ws.project.lang, dir: ws.dir };
    } catch {
      /* no folder open: browsing still works */
    }
    this.post({ type: "index", blocks: reg.list(), installed, project, source: registrySource });
  }
  async on(m) {
    const c = await loadCore();
    if (m.type === "ready" || m.type === "refresh") return this.sendIndex(m.type === "refresh");
    if (m.type === "preview") {
      const reg = await getRegistry();
      const b = await reg.get(m.id);
      const ws = await workspace().catch(() => null);
      const plan = c.planBlock(b, { lang: m.lang, values: m.values, preset: m.preset, dir: ws ? ws.dir : "blocks", goModule: ws && ws.project.goModule });
      const mainFile = plan.files.find((f) => f.kind === "main");
      return this.post({
        type: "preview",
        id: m.id,
        lang: plan.lang,
        about: b.about || b.note,
        notes: b.notes || [],
        usage: (b.variants[plan.lang] || {}).usage || "",
        code: mainFile.content,
        file: mainFile.path,
        files: plan.files.map((f) => f.path),
        importLine: plan.importLine,
        values: plan.values,
        problems: plan.problems,
      });
    }
    if (m.type === "add") {
      const a = await addBlock(m.id, { lang: m.lang, values: m.values });
      if (a) this.post({ type: "added", id: m.id });
      return this.sendIndex();
    }
    if (m.type === "open") return openBlock(m.id);
    if (m.type === "copy") {
      await vscode.env.clipboard.writeText(m.text);
      return vscode.window.setStatusBarMessage("$(check) Copied", 1800);
    }
    if (m.type === "website") return vscode.env.openExternal(vscode.Uri.parse(cfg().get("website") + "/#/blocks/" + m.id));
  }
}

let library;
function refreshAll() {
  tree.refresh();
  if (library) library.sendIndex().catch(() => {});
}

function activate(ctx) {
  library = new LibraryView(ctx);
  ctx.subscriptions.push(
    out,
    diags,
    bar,
    vscode.window.registerWebviewViewProvider("infraBlocks.library", library, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.window.registerTreeDataProvider("infraBlocks.installed", tree),
    vscode.commands.registerCommand("infraBlocks.add", async () => {
      const reg = await getRegistry();
      const pick = await vscode.window.showQuickPick(
        reg.list().map((b) => ({ label: b.id, description: b.category + " · " + b.languages.join(", "), detail: b.note })),
        { placeHolder: "Add which block?", matchOnDescription: true, matchOnDetail: true },
      );
      if (!pick) return;
      const meta = reg.find(pick.label);
      let preset;
      if (meta.presets.length) {
        const p = await vscode.window.showQuickPick([{ label: "Defaults", id: "" }, ...meta.presets.map((x) => ({ label: x.label, id: x.id, description: Object.entries(x.values).map(([k, v]) => k + "=" + v).join(" ") }))], {
          placeHolder: "Start from a preset?",
        });
        if (!p) return;
        preset = p.id || undefined;
      }
      addBlock(pick.label, { preset });
    }),
    vscode.commands.registerCommand("infraBlocks.remove", (s) => (s && s.id ? removeBlock(s.id) : pickInstalled("Remove which block?").then((id) => id && removeBlock(id)))),
    vscode.commands.registerCommand("infraBlocks.update", (s) => (s && s.id ? updateBlocks([s.id]) : pickInstalled("Update which block?").then((id) => id && updateBlocks([id])))),
    vscode.commands.registerCommand("infraBlocks.updateAll", () => updateBlocks([])),
    vscode.commands.registerCommand("infraBlocks.doctor", () => runDoctor(false)),
    vscode.commands.registerCommand("infraBlocks.insertImport", (id) => insertImport(typeof id === "string" ? id : undefined)),
    vscode.commands.registerCommand("infraBlocks.open", (s) => openBlock(s && s.id ? s.id : s)),
    vscode.commands.registerCommand("infraBlocks.refresh", () => {
      registry = null;
      refreshAll();
    }),
    vscode.commands.registerCommand("infraBlocks.website", (s) => vscode.env.openExternal(vscode.Uri.parse(cfg().get("website") + "/#/blocks/" + (s && s.id ? s.id : "")))),
    vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration("infraBlocks") && ((registry = null), refreshAll())),
  );
  // the lockfile is the truth: CLI changes show up here too
  const watcher = vscode.workspace.createFileSystemWatcher("**/blocks.lock.json");
  watcher.onDidChange(refreshAll);
  watcher.onDidCreate(refreshAll);
  watcher.onDidDelete(refreshAll);
  ctx.subscriptions.push(watcher);
  // a quiet health check once things settle
  setTimeout(() => workspace().then((ws) => Object.keys(ws.lock.blocks).length && runDoctor(true)).catch(() => {}), 4000);
}

async function pickInstalled(placeHolder) {
  const ws = await workspace();
  const pick = await vscode.window.showQuickPick(Object.keys(ws.lock.blocks), { placeHolder });
  return pick;
}

function deactivate() {}

module.exports = { activate, deactivate, _test: { wsFs, insertImport } };
