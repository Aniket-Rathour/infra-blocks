// Runs the extension against a fake `vscode` module and a real temp project.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("module");
const fs = require("fs");
const os = require("os");
const path = require("path");

const REG = path.join(__dirname, "../../registry/registry.json");
const proj = fs.mkdtempSync(path.join(os.tmpdir(), "ibvs-"));
fs.writeFileSync(path.join(proj, "package.json"), "{}");

const msgs = [];
const commands = {};
let provider;
const posted = [];
const Uri = {
  file: (p) => ({ fsPath: p, path: p, scheme: "file" }),
  joinPath: (u, ...p) => Uri.file(path.join(u.fsPath, ...p)),
  parse: (s) => ({ toString: () => s }),
};
class EventEmitter { constructor() { this.event = () => {}; } fire() {} }
const vscode = {
  Uri, EventEmitter,
  FileType: { File: 1, Directory: 2 },
  ProgressLocation: { Notification: 15 },
  StatusBarAlignment: { Left: 1 },
  DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2 },
  TreeItemCollapsibleState: { None: 0 },
  ThemeIcon: class {}, ThemeColor: class {}, MarkdownString: class {}, TreeItem: class { constructor(l) { this.label = l; } },
  Range: class {}, Position: class {}, Diagnostic: class { constructor(r, m) { this.message = m; } },
  workspace: {
    workspaceFolders: [{ uri: Uri.file(proj) }],
    getWorkspaceFolder: () => null,
    getConfiguration: () => ({ get: (k) => ({ registry: REG, includeTests: true, checkForUpdates: true, website: "https://x" })[k] }),
    onDidChangeConfiguration: () => ({}),
    createFileSystemWatcher: () => ({ onDidChange() {}, onDidCreate() {}, onDidDelete() {}, dispose() {} }),
    fs: {
      stat: async (u) => fs.promises.stat(u.fsPath),
      readFile: async (u) => fs.promises.readFile(u.fsPath),
      writeFile: async (u, b) => fs.promises.writeFile(u.fsPath, b),
      createDirectory: async (u) => fs.promises.mkdir(u.fsPath, { recursive: true }),
      delete: async (u) => fs.promises.rm(u.fsPath, { recursive: true, force: true }),
      readDirectory: async (u) => (await fs.promises.readdir(u.fsPath, { withFileTypes: true })).map((d) => [d.name, d.isDirectory() ? 2 : 1]),
    },
  },
  window: {
    activeTextEditor: null,
    createOutputChannel: () => ({ appendLine: (l) => msgs.push(l), show() {}, dispose() {} }),
    createStatusBarItem: () => ({ show() {}, hide() {}, dispose() {} }),
    registerWebviewViewProvider: (id, p) => ((provider = p), {}),
    registerTreeDataProvider: () => ({}),
    withProgress: (o, fn) => fn(),
    showInformationMessage: async (m) => (msgs.push(m), undefined),
    showWarningMessage: async (m) => (msgs.push(m), "Remove"),
    showQuickPick: async (items) => items[0],
    setStatusBarMessage: () => {},
  },
  languages: { createDiagnosticCollection: () => ({ clear() {}, set() {}, dispose() {} }) },
  commands: { registerCommand: (id, fn) => ((commands[id] = fn), {}), executeCommand() {} },
  env: { clipboard: { writeText: async () => {} }, openExternal() {} },
};
const load = Module._load;
Module._load = function (req, ...rest) { return req === "vscode" ? vscode : load.call(this, req, ...rest); };
const ext = require("../src/extension.js");

test("activates, renders the library and adds a block from the webview", async () => {
  ext.activate({ subscriptions: [], extensionUri: Uri.file(path.join(__dirname, "..")) });
  assert.ok(commands["infraBlocks.add"] && commands["infraBlocks.doctor"]);
  const view = { webview: { options: {}, cspSource: "x", asWebviewUri: (u) => u.fsPath, postMessage: (m) => posted.push(m), onDidReceiveMessage: (fn) => (view.on = fn) } };
  provider.resolveWebviewView(view);
  assert.match(view.webview.html, /library\.js/);
  await provider.on({ type: "ready" });
  const idx = posted.find((m) => m.type === "index");
  assert.equal(idx.blocks.length, 13);
  assert.equal(idx.project.lang, "TypeScript");
  await provider.on({ type: "preview", id: "retry-backoff", lang: "TypeScript", values: { jitter: "on" } });
  const pv = posted.find((m) => m.type === "preview");
  assert.match(pv.code, /jitter=on/);
  await provider.on({ type: "add", id: "retry-backoff", lang: "TypeScript", values: { jitter: "on" } });
  assert.ok(fs.existsSync(path.join(proj, "blocks/retry-backoff/retry.ts")));
  assert.match(fs.readFileSync(path.join(proj, "blocks/index.ts"), "utf8"), /export \{ isTransient, retry \}/);
  assert.ok(msgs.some((m) => /Added retry-backoff/.test(m)));
});

test("doctor and remove commands work", async () => {
  await commands["infraBlocks.doctor"]();
  assert.ok(msgs.some((m) => /Block doctor: \d+\/100/.test(m)));
  await commands["infraBlocks.remove"]({ id: "retry-backoff" });
  assert.ok(!fs.existsSync(path.join(proj, "blocks/retry-backoff")));
});
