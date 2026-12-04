import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CodeLines, langOf } from "../lib/highlight.jsx";
import { copyText, downloadBlob, downloadText, useFlash } from "../lib/dom.js";
import { track } from "../lib/analytics.js";
import { baseName, countFiles, flatFiles, linesOf, styleOf, treeOf } from "../lib/files.js";
import { zipFiles } from "../lib/zip.js";
import { actions } from "../lib/store.js";
import CodeEditor from "./CodeEditor.jsx";
import MorphCode from "./MorphCode.jsx";
import { toast } from "./Toast.jsx";
import "./FileExplorer.css";

const Chevron = ({ open }) => (
  <svg className={"fx-chev" + (open ? " open" : "")} viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
    <path d="M4 2.5 8 6 4 9.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const FolderIcon = ({ open }) => (
  <svg className="fx-folder" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
    <path d={open ? "M2 6.5A1.5 1.5 0 0 1 3.5 5h4l1.6 1.8h7.4A1.5 1.5 0 0 1 18 8.3V14a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 14z" : "M2 5.5A1.5 1.5 0 0 1 3.5 4h4l1.6 1.8h7.4A1.5 1.5 0 0 1 18 7.3V14a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 2 14z"} />
  </svg>
);

function Kids({ open, children }) {
  return (
    <div className="fx-kids" data-open={open}>
      <ul role="group">{children}</ul>
    </div>
  );
}

// A folder shown the way an editor shows it: a tree on the left, tabs and the
// code on the right. Used for any block that ships more than one file.
const tabOf = (p) => (/\.go$/.test(p) ? "\t" : /\.(py|rs|kt|java|swift|cs)$/.test(p) ? "    " : "  ");

// Every file is editable. Edits live in the page that owns this explorer
// (onEdit / onReset), so copy and download there hand over the edited files.
export default function FileExplorer({ id, entries, main, added, customized, onEdit, onReset }) {
  const [editing, setEditing] = useState(false);
  const [tried, setTried] = useState(() => localStorage.getItem("ib:edit-tried") === "1");
  const dirty = entries.filter((e) => e.edited);
  const first = main || entries[0]?.path;
  const [active, setActive] = useState(first);
  const [tabs, setTabs] = useState([first]);
  const [shut, setShut] = useState(() => new Set());
  const [q, setQ] = useState("");
  const [copyLabel, flashCopy] = useFlash("Copy file", "Copied ✓");
  const [allLabel, flashAll] = useFlash("Copy all", "Copied ✓");
  const tree = useRef(null);
  const ind = useRef(null);

  const paths = entries.map((e) => e.path).join("\n");
  const byPath = useMemo(() => Object.fromEntries(entries.map((e) => [e.path, e])), [entries]);

  // another language (or a changed file list): start again at the main file
  useEffect(() => {
    setActive(first);
    setTabs([first]);
    setShut(new Set());
    setQ("");
  }, [paths]); // eslint-disable-line react-hooks/exhaustive-deps

  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => (needle ? entries.filter((e) => e.path.toLowerCase().includes(needle)) : entries), [entries, needle]);
  const root = useMemo(() => treeOf(shown), [shown]);
  const collapsed = needle ? new Set() : shut;
  const order = useMemo(() => flatFiles(root, collapsed), [root, shut, needle]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = byPath[active] || entries[0];
  const total = entries.reduce((n, e) => n + linesOf(e.code), 0);

  const open = (p) => {
    setActive(p);
    setTabs((t) => (t.includes(p) ? t : [...t, p]));
  };
  const close = (p) => {
    setTabs((t) => {
      const next = t.filter((x) => x !== p);
      if (!next.length) return [first];
      if (active === p) setActive(next[Math.min(t.indexOf(p), next.length - 1)]);
      return next;
    });
  };
  const toggle = (p) =>
    setShut((s) => {
      const n = new Set(s);
      n.has(p) ? n.delete(p) : n.add(p);
      return n;
    });

  // the highlight slides to the active row
  useLayoutEffect(() => {
    const t = tree.current;
    const el = ind.current;
    if (!t || !el) return;
    const place = () => {
      const row = t.querySelector('[data-path="' + CSS.escape(active) + '"]');
      if (!row) return void (el.style.opacity = 0);
      const a = t.getBoundingClientRect();
      const b = row.getBoundingClientRect();
      el.style.opacity = 1;
      el.style.transform = "translateY(" + (b.top - a.top + t.scrollTop) + "px)";
      el.style.height = b.height + "px";
    };
    place();
    const timer = setTimeout(place, 340); // after a folder finishes opening
    return () => clearTimeout(timer);
  }, [active, shut, needle, paths]);

  const onKeyDown = (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const i = order.indexOf(active);
    const next = order[Math.max(0, Math.min(order.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
    if (next) open(next);
  };

  const copyAll = async () => {
    const text = entries.map((e) => "// ===== " + e.path + " =====\n" + e.code).join("\n\n");
    if (await copyText(text)) {
      flashAll();
      actions.countCopy();
      toast("Copied " + entries.length + " files", { sub: id + (dirty.length ? " · with your edits" : "") });
    }
  };
  const zip = () => {
    track("download");
    downloadBlob(id + ".zip", zipFiles(entries.map((e) => ({ path: id + "/" + e.path, text: e.code.endsWith("\n") ? e.code : e.code + "\n" }))));
    toast("Downloaded " + id + ".zip", { sub: entries.length + " files" + (dirty.length ? " · with your edits" : ""), icon: "↓" });
  };

  let row = 0;
  const render = (n, depth) =>
    n.children.map((c) => {
      if (c.type === "dir") {
        const isOpen = !collapsed.has(c.path);
        return (
          <li key={c.path} role="treeitem" aria-expanded={isOpen}>
            <button className="fx-row fx-dir" style={{ "--d": depth, "--i": row++ }} onClick={() => toggle(c.path)}>
              <Chevron open={isOpen} />
              <FolderIcon open={isOpen} />
              <span className="fx-name">{c.name}</span>
              <small className="mono">{countFiles(c)}</small>
            </button>
            <Kids open={isOpen}>{render(c, depth + 1)}</Kids>
          </li>
        );
      }
      const st = styleOf(c.path);
      const e = c.entry;
      return (
        <li key={c.path} role="treeitem" aria-selected={c.path === active}>
          <button
            className={"fx-row fx-file" + (c.path === active ? " on" : "")}
            data-path={c.path}
            style={{ "--d": depth, "--i": row++, "--c": st.color }}
            onClick={() => open(c.path)}
          >
            <span className="fx-ext mono">{st.label}</span>
            <span className="fx-name">{c.name}</span>
            {(e.kind === "main" || e.edited) && <em className={"fx-main mono" + (e.edited ? " you" : "")}>{e.edited ? "yours" : customized ? "edited" : "main"}</em>}
            <small className="mono">{linesOf(e.code)}</small>
          </button>
        </li>
      );
    });

  const crumbs = cur.path.split("/");

  return (
    <div className="fx mac win">
      <div className="win-bar">
        <span className="lights" aria-hidden="true">
          <i /> <i /> <i />
        </span>
        <span className="fx-title mono">
          {id}/ <b>{entries.length} files</b>
          {dirty.length > 0 && <b className="fx-pill">{dirty.length} edited</b>}
        </span>
        <span className="fx-bar-acts">
          {dirty.length > 0 && (
            <button
              className="fx-btn"
              onClick={() => {
                onReset(null);
                toast("Back to the original", { sub: dirty.length + " file" + (dirty.length === 1 ? "" : "s") + " reset", icon: "↺" });
              }}
            >
              Reset all
            </button>
          )}
          <button className="fx-btn" onClick={copyAll}>
            {allLabel}
          </button>
          <button className="fx-btn fx-btn-ink" onClick={zip}>
            Download .zip <span aria-hidden="true">↓</span>
          </button>
        </span>
      </div>

      <div className="fx-body">
        <aside className="fx-side" aria-label="Files">
          <label className="fx-find">
            <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 4 4" strokeLinecap="round" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a file" aria-label="Find a file" spellCheck={false} />
            {q && (
              <button onClick={() => setQ("")} aria-label="Clear">
                ×
              </button>
            )}
          </label>
          <div className="fx-tree" ref={tree} role="tree" tabIndex={0} onKeyDown={onKeyDown}>
            <i className="fx-ind" ref={ind} aria-hidden="true" />
            {shown.length ? <ul>{render(root, 0)}</ul> : <p className="fx-none">No file matches “{q}”.</p>}
          </div>
          <p className="fx-foot mono">
            {entries.length} files · {total} lines
          </p>
        </aside>

        <section className="fx-view">
          <div className="fx-tabs" role="tablist">
            {tabs
              .filter((p) => byPath[p])
              .map((p) => {
                const st = styleOf(p);
                return (
                  <span key={p} className={"fx-tab" + (p === active ? " on" : "")} style={{ "--c": st.color }}>
                    <button role="tab" aria-selected={p === active} onClick={() => setActive(p)}>
                      <i aria-hidden="true" />
                      {baseName(p)}
                      {byPath[p].edited && <b className="fx-dirty" title="You edited this" />}
                    </button>
                    {tabs.length > 1 && (
                      <button className="fx-x" onClick={() => close(p)} aria-label={"Close " + baseName(p)}>
                        ×
                      </button>
                    )}
                  </span>
                );
              })}
          </div>

          <div className="fx-path mono">
            <span className="fx-crumbs">
              {crumbs.map((c, i) => (
                <span key={i}>
                  {i > 0 && <i aria-hidden="true">/</i>}
                  <b className={i === crumbs.length - 1 ? "last" : ""}>{c}</b>
                </span>
              ))}
            </span>
            <span className="fx-path-acts">
              <button
                className={"fx-edit" + (editing ? " on" : "") + (!editing && !tried ? " nudge" : "")}
                aria-pressed={editing}
                onClick={() => {
                  setEditing((x) => !x);
                  if (!tried) {
                    setTried(true);
                    localStorage.setItem("ib:edit-tried", "1");
                  }
                }}
              >
                <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {editing ? <path d="m4.5 10.5 3.5 3.5 7.5-8" /> : <path d="M3.5 16.5 4 12.8 13.2 3.6a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L7.2 16 3.5 16.5Z" />}
                </svg>
                {editing ? "Done editing" : "Edit file"}
              </button>
              {cur.edited && (
                <button
                  onClick={() => {
                    onReset(cur.path);
                    toast("Reset " + baseName(cur.path), { icon: "↺" });
                  }}
                >
                  Reset
                </button>
              )}
              <button
                onClick={async () => {
                  if (await copyText(cur.code)) {
                    flashCopy();
                    actions.countCopy();
                    toast("Copied " + baseName(cur.path), { sub: cur.path + (cur.edited ? " · your version" : "") });
                  }
                }}
              >
                {copyLabel}
              </button>
              <button
                onClick={() => {
                  downloadText(baseName(cur.path), cur.code + "\n");
                  track("download");
                  toast("Downloaded", { sub: baseName(cur.path) + (cur.edited ? " · your version" : ""), icon: "↓" });
                }}
              >
                ↓
              </button>
            </span>
          </div>

          {editing ? (
            <div className="fx-editor" key={cur.path} data-lenis-prevent>
              <CodeEditor value={cur.code} onChange={(t) => onEdit(cur.path, t)} tab={tabOf(cur.path)} rows={20} label="Type away. Copy and download hand over your version." />
            </div>
          ) : (
            <div className="code-view anim fx-code mono" key={cur.path} tabIndex={0} data-lenis-prevent>
              {cur.kind === "main" && !cur.edited ? <MorphCode code={cur.code} added={added} /> : <CodeLines code={cur.code} animate lang={langOf(cur.path)} />}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
