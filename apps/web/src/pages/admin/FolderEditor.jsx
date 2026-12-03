import { useMemo, useRef, useState } from "react";
import CodeEditor from "../../components/CodeEditor.jsx";
import { toast } from "../../components/Toast.jsx";
import { baseName, cleanPath, styleOf } from "../../lib/files.js";

// The folder side of a block: a file list, an editor, and a drop zone for
// whole folders. Everything stays in the draft until you save.

const SKIP = /(^|\/)(node_modules|\.git|\.next|dist|build|target|__pycache__|\.venv|\.DS_Store)(\/|$)/;
const BIN = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|tar|woff2?|ttf|otf|mp[34]|mov|wasm|exe|dll|so|dylib|class|jar|lock|sum)$/i;
const MAX_FILES = 60;
const MAX_BYTES = 200 * 1024;

const sorted = (files) => [...files].sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path));

// drop → every file under it, via the (webkit) entry API
async function walk(entry, base, out) {
  if (entry.isFile) {
    const file = await new Promise((ok, no) => entry.file(ok, no));
    out.push({ path: base + entry.name, file });
  } else if (entry.isDirectory) {
    const reader = entry.createReader();
    let batch;
    do {
      batch = await new Promise((ok, no) => reader.readEntries(ok, no));
      for (const e of batch) await walk(e, base + entry.name + "/", out);
    } while (batch.length);
  }
}

async function collect(items) {
  const out = [];
  for (const it of items) {
    const e = it.webkitGetAsEntry && it.webkitGetAsEntry();
    if (e) await walk(e, "", out);
  }
  return out;
}

// read, filter and tidy. Returns {files, skipped}
async function prepare(raw, taken) {
  let list = raw.map((r) => ({ path: cleanPath(r.path), file: r.file })).filter((r) => r.path);
  // one wrapping folder (the one you dropped) is noise
  const roots = new Set(list.map((r) => r.path.split("/")[0]));
  if (roots.size === 1 && list.every((r) => r.path.includes("/"))) list = list.map((r) => ({ ...r, path: r.path.split("/").slice(1).join("/") }));

  let skipped = 0;
  const files = [];
  for (const r of list) {
    if (SKIP.test(r.path) || BIN.test(r.path) || r.file.size > MAX_BYTES || files.length >= MAX_FILES || taken.has(r.path)) {
      skipped++;
      continue;
    }
    const text = await r.file.text();
    if (text.includes("\u0000")) {
      skipped++;
      continue;
    }
    taken.add(r.path);
    files.push({ path: r.path, code: text });
  }
  return { files: sorted(files), skipped };
}

export default function FolderEditor({ files, main, tab, onChange }) {
  const [sel, setSel] = useState(files[0] ? files[0].path : "");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const cur = files.find((f) => f.path === sel) || files[0];
  const used = useMemo(() => new Set([main, ...files.map((f) => f.path)]), [files, main]);

  const bring = async (raw) => {
    if (!raw.length) return;
    setBusy(true);
    try {
      const { files: add, skipped } = await prepare(raw, new Set(used));
      if (!add.length) toast("Nothing to add", { sub: "Everything was skipped (binaries, big files or duplicates).", icon: "!" });
      else {
        onChange(sorted([...files, ...add]));
        setSel(add[0].path);
        toast(add.length + " file" + (add.length === 1 ? "" : "s") + " added", { sub: skipped ? skipped + " skipped: binaries, big files, node_modules." : "Tidy the names if you like.", icon: "✓" });
      }
    } finally {
      setBusy(false);
    }
  };

  const drop = async (e) => {
    e.preventDefault();
    setOver(false);
    const items = [...(e.dataTransfer.items || [])];
    const raw = items.length && items[0].webkitGetAsEntry ? await collect(items) : [...e.dataTransfer.files].map((f) => ({ path: f.name, file: f }));
    bring(raw);
  };

  const pick = (e) => {
    const raw = [...e.target.files].map((f) => ({ path: f.webkitRelativePath || f.name, file: f }));
    e.target.value = "";
    bring(raw);
  };

  const add = () => {
    let n = 1;
    while (used.has("new-file" + (n > 1 ? n : "") + ".txt")) n++;
    const path = "new-file" + (n > 1 ? n : "") + ".txt";
    onChange(sorted([...files, { path, code: "" }]));
    setSel(path);
  };

  const rename = (value) => {
    const path = cleanPath(value);
    onChange(files.map((f) => (f.path === cur.path ? { ...f, path: path || f.path } : f)));
    if (path) setSel(path);
  };

  const remove = () => {
    if (cur.code.trim() && !window.confirm("Delete " + cur.path + "?")) return;
    const rest = files.filter((f) => f.path !== cur.path);
    onChange(rest);
    setSel(rest[0] ? rest[0].path : "");
  };

  const dup = cur && files.filter((f) => f.path === cur.path).length > 1 || (cur && cur.path === main);

  return (
    <div className={"fe-wrap" + (over ? " over" : "")} onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(false)} onDrop={drop}>
      <aside className="fe-list" aria-label="Files in this folder">
        <div className="fe-head">
          <b className="mono">{files.length + 1} files</b>
          <span>
            <button className="btn btn-line" onClick={add}>+ File</button>
            <button className="btn btn-line" onClick={() => input.current.click()}>↥ Folder</button>
          </span>
          <input ref={input} type="file" hidden multiple webkitdirectory="" directory="" onChange={pick} />
        </div>
        <div className="fe-row main" title="The main file. Options change this one.">
          <i style={{ "--c": styleOf(main).color }}>{styleOf(main).label}</i>
          <span>{main}</span>
          <em className="mono">main</em>
        </div>
        {files.map((f) => (
          <button key={f.path} className={"fe-row" + (cur && f.path === cur.path ? " on" : "") + (!f.code.trim() ? " empty" : "")} onClick={() => setSel(f.path)}>
            <i style={{ "--c": styleOf(f.path).color }}>{styleOf(f.path).label}</i>
            <span>{f.path}</span>
          </button>
        ))}
        {!files.length && <p className="fe-none">No extra files yet. This block is a single file.</p>}
      </aside>

      <div className="fe-edit">
        {cur ? (
          <>
            <div className="fe-path">
              <label className="field">
                <span>Path</span>
                <input value={cur.path} onChange={(e) => rename(e.target.value)} spellCheck="false" aria-label="File path" />
              </label>
              <button className="btn btn-line" onClick={remove}>Delete</button>
            </div>
            {dup && <p className="fe-warn">This path clashes with another file. Pick a different one.</p>}
            <CodeEditor key={cur.path.length + baseName(cur.path)} value={cur.code} onChange={(t) => onChange(files.map((f) => (f.path === cur.path ? { ...f, code: t } : f)))} tab={tab} rows={18} label={"Contents of " + cur.path} placeholder="Empty file" />
          </>
        ) : (
          <div className="fe-drop">
            <h3>Drop a folder here</h3>
            <p>Or hit “↥ Folder”. Binaries, node_modules and anything over 200 KB are skipped. Up to {MAX_FILES} files.</p>
          </div>
        )}
      </div>
      {over && <div className="fe-over">Drop it. We will sort it out.</div>}
      {busy && <div className="fe-over">Reading files…</div>}
    </div>
  );
}
