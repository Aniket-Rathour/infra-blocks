import { useEffect, useMemo, useRef, useState } from "react";
import { setContext, track } from "../lib/analytics.js";
import { createPortal } from "react-dom";
import { codeFor, variantOf } from "../data/blocks.js";
import Playground from "../components/Playground.jsx";
import Customizer from "../components/Customizer.jsx";
import FileExplorer from "../components/FileExplorer.jsx";
import { entriesOf, fileCountOf, isFolder, testName } from "../lib/files.js";
import Page, { CodePanel, Command, SaveButton } from "../components/Page.jsx";
import { toast } from "../components/Toast.jsx";
import { copyText, downloadBlob, downloadText, useFlash } from "../lib/dom.js";
import { zipFiles } from "../lib/zip.js";
import { choiceOf, stat, hunksFor } from "../lib/patch.js";
import { actions, useAllBlocks } from "../lib/store.js";
import { goBlock as goBlockTo, goBrowse as goBrowseTo, Link } from "../lib/route.jsx";
import NotFound from "./NotFound.jsx";
import "./pages.css";


// "jitter:on,strategy:linear" <-> { jitter: "on", strategy: "linear" }
const parseOpts = (s) =>
  Object.fromEntries(
    String(s || "")
      .split(",")
      .map((p) => p.split(":"))
      .filter((p) => p[0] && p[1]),
  );

const CLI_ID = (l) => l.toLowerCase().replace("#", "sharp");

// the install command for the exact configuration on screen
function command(b, lang, values) {
  let c = "npx infra-blocks add " + b.id;
  if (lang !== b.languages[0]) c += " --lang " + CLI_ID(lang);
  const withs = b.options
    .filter((o) => choiceOf(o, values) !== o.default)
    .map((o) => (o.type === "toggle" ? o.id : o.id + "=" + choiceOf(o, values)));
  if (withs.length) c += " --with " + withs.join(",");
  return c;
}

// One block, in full: source, usage, tests and notes, with everything you
// need to take it.
export default function BlockPage({ id, query = {}, draft }) {
  // `draft` is a block being edited in the admin: the page renders exactly as a
  // visitor would see it, but quietly (no analytics, no address changes, no links out)
  const preview = !!draft;
  const published = useAllBlocks().filter((x) => x.published !== false);
  const blocks = draft ? (published.some((x) => x.id === draft.id) ? published.map((x) => (x.id === draft.id ? draft : x)) : [...published, draft]) : published;
  const b = draft || blocks.find((x) => x.id === id);
  const goBlock = preview ? () => {} : goBlockTo;
  const goBrowse = preview ? () => {} : goBrowseTo;
  const [copyLabel, flashCopy] = useFlash("Copy source", "Copied ✓");
  const [shareLabel, flashShare] = useFlash("Share", "Link copied");

  const first = b?.languages[0];
  const remembered = preview ? null : localStorage.getItem("ib:lang");
  const [lang, setLang] = useState(() =>
    b?.languages.includes(query.lang) ? query.lang : b?.languages.includes(remembered) ? remembered : first,
  );
  const [values, setValues] = useState(() => parseOpts(query.o));
  const [edits, setEdits] = useState({}); // "lang::path" -> {text, base}: the visitor's own changes
  const head = useRef(null);
  const [stuck, setStuck] = useState(false);
  const [dockLabel, flashDock] = useFlash("Copy", "Copied ✓");
  useEffect(() => {
    const el = head.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: "-90px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [b?.id]);
  const curLang = b?.languages.includes(lang) ? lang : first;
  // analytics: one view per block visit; copies and downloads below inherit the context
  useEffect(() => {
    if (b && !preview) track("view", { id: b.id, lang: curLang });
  }, [b?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (preview) return;
    setContext(b?.id || null, curLang);
    return () => setContext(null, null);
  }, [b?.id, curLang]);

  // keep the address bar shareable without a history entry per click
  useEffect(() => {
    if (!b || preview) return;
    const p = new URLSearchParams();
    if (curLang !== first) p.set("lang", curLang);
    const o = b.options.filter((x) => choiceOf(x, values) !== x.default).map((x) => x.id + ":" + choiceOf(x, values));
    if (o.length) p.set("o", o.join(","));
    const q = p.toString();
    history.replaceState(null, "", "/blocks/" + b.id + (q ? "?" + q : ""));
  }, [b, curLang, first, values]);

  const result = useMemo(() => (b ? codeFor(b, curLang, values) : null), [b, curLang, values]);
  if (!b) return <NotFound what="block" />;

  const v = variantOf(b, curLang);
  const folder = isFolder(v);
  const ek = (p) => curLang + "::" + p;
  const entries = entriesOf(v, result.code).map((e) => {
    const x = edits[ek(e.path)];
    return x && x.base === e.code ? { ...e, base: e.code, code: x.text, edited: true } : { ...e, base: e.code, edited: false };
  });
  // what Copy and Download hand over: the main file as the visitor left it
  const mainCode = folder ? entries.find((e) => e.kind === "main").code : result.code;
  const editEntry = (path, text) =>
    setEdits((cur) => {
      const base = entriesOf(v, result.code).find((e) => e.path === path);
      const n = { ...cur };
      if (!base || text === base.code) delete n[ek(path)];
      else n[ek(path)] = { text, base: base.code };
      return n;
    });
  const resetEdits = (path) =>
    setEdits((cur) => {
      if (!path) return {};
      const n = { ...cur };
      delete n[ek(path)];
      return n;
    });
  const changed = b.options.filter((o) => choiceOf(o, values) !== o.default).length;
  const diff = b.options.reduce(
    (t, o) => {
      const s = stat(hunksFor(o, curLang, choiceOf(o, values)));
      return { add: t.add + s.add, del: t.del + s.del };
    },
    { add: 0, del: 0 },
  );

  const onChange = (optId, choice, newLang) => {
    if (newLang) {
      setLang(newLang);
      if (!preview) localStorage.setItem("ib:lang", newLang);
    } else {
      setValues((cur) => ({ ...cur, [optId]: choice }));
      // options rebuild the main file, so an edit to it cannot ride along
      if (folder && edits[ek(v.filename)]) {
        resetEdits(v.filename);
        toast("Your edit to " + v.filename + " was reset", { sub: "Options rebuild that file. Other files keep your edits.", icon: "!" });
      }
    }
  };

  const i = blocks.indexOf(b);
  const prev = blocks[(i - 1 + blocks.length) % blocks.length];
  const next = blocks[(i + 1) % blocks.length];
  // the same combinations scripts/check-blocks.mjs compiles and tests
  const nonDefault = b.options.reduce((n, o) => n + o.choices.filter((c) => c.id !== o.default).length, 0);
  const combos = 1 + nonDefault + (b.options.length > 1 ? 1 : 0) + b.presets.length;
  const testCount = (v.tests || "").match(/^\s*(?:test\(|it\(|func Test|def test_)/gm)?.length || 0;
  const related = blocks.filter((x) => x.category === b.category && x.id !== b.id).slice(0, 3);
  const more = related.length < 3 ? blocks.filter((x) => x.category !== b.category).slice(0, 3 - related.length) : [];

  const Wrap = preview ? PreviewFrame : Page;
  return (
    <Wrap className="block-page">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link> / <Link to="/browse">Blocks</Link> /{" "}
        <Link to="/browse" query={{ cat: b.category }}>
          {b.category}
        </Link>{" "}
        / <b>{b.title}</b>
      </nav>

      <header className="bp-head" ref={head}>
        <div>
          <p className="eyebrow">
            {b.category} · {b.languages.length} languages
          </p>
          <h1>
            {b.title.split(" ").slice(0, -1).join(" ")} <i>{b.title.split(" ").slice(-1)}</i>
          </h1>
          <p className="bp-about">{b.about}</p>
        </div>
        <div className="bp-acts">
          {!folder && (
            <>
          <button
            className="btn btn-ink"
            onClick={async () => {
              if (await copyText(mainCode)) {
                flashCopy();
                if (!preview) actions.countCopy();
                toast("Source copied", { sub: v.filename + (changed ? " · customized" : "") });
              }
            }}
          >
            {copyLabel}
          </button>
          <button
            className="btn btn-line"
            onClick={() => {
              if (folder) {
                downloadBlob(b.id + ".zip", zipFiles(entries.map((e) => ({ path: b.id + "/" + e.path, text: e.code.endsWith("\n") ? e.code : e.code + "\n" }))));
                toast("Downloaded " + b.id + ".zip", { sub: entries.length + " files" + (entries.some((e) => e.edited) ? " · with your edits" : ""), icon: "↓" });
                return;
              }
              downloadText(v.filename, result.code + "\n");
              toast("Downloaded", { sub: v.filename, icon: "↓" });
            }}
          >
            {folder ? "Download .zip" : "Download"} <span aria-hidden="true">↓</span>
          </button>
            </>
          )}
          <SaveButton id={b.id} title={b.title} wide />
          <button
            className="btn-ghost"
            onClick={async () => {
              const url = window.location.href;
              if (navigator.share) {
                try {
                  await navigator.share({ title: b.title + " · infra-blocks", url });
                  return;
                } catch {
                  /* cancelled: fall back to copying */
                }
              }
              if (await copyText(url)) {
                flashShare();
                toast("Link copied", { sub: url.replace(/^https?:\/\//, "") });
              }
            }}
          >
            {shareLabel}
          </button>
        </div>
      </header>

      <div className="bp-body">
        <div className="bp-main">
          <Command text={command(b, curLang, values)} />
          {changed > 0 && (
            <p className="bp-diff mono" aria-live="polite">
              <b>+{diff.add}</b> <em>−{diff.del}</em> lines from your options
              {result.conflicts.length > 0 && <span> · {result.conflicts.length} change(s) overlapped and were skipped</span>}
            </p>
          )}
          {folder ? (
            <FileExplorer id={b.id} entries={entries} main={v.filename} added={result.added} customized={changed > 0} onEdit={editEntry} onReset={resetEdits} />
          ) : (
            <CodePanel
              title={b.title}
              tabs={[
                { label: v.filename, code: result.code, added: result.added, morph: true },
                { label: "usage", code: v.usage },
                { label: testName(v.filename), code: v.tests },
              ]}
            />
          )}
          <Playground block={b} values={values} />
          <section className="bp-notes">
            <h2>
              Notes <i>& trade-offs</i>
            </h2>
            <ul>
              {b.notes.map((n, k) => (
                <li key={k}>
                  <span className="mono">{String(k + 1).padStart(2, "0")}</span>
                  {n}
                </li>
              ))}
            </ul>
          </section>
          {b.limits.length > 0 && (
            <section className="bp-notes bp-limits">
              <h2>
                What it <i>won't do</i>
              </h2>
              <ul>
                {b.limits.map((n, k) => (
                  <li key={k}>
                    <span className="mono" aria-hidden="true">
                      —
                    </span>
                    {n}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="bp-side">
          <Customizer side
            block={b}
            lang={curLang}
            values={values}
            changed={changed}
            onChange={onChange}
            onReset={() => setValues({})}
            onPreset={(v) => setValues({ ...v })}
          />
          <div className="card mac bp-trust">
            <p className="eyebrow">
              <span className="bp-tick" aria-hidden="true">✓</span> Compiled &amp; tested
            </p>
            <p>
              Every language ({b.languages.join(", ")}) and {combos} option combination{combos === 1 ? "" : "s"} are installed, compiled and run against their tests by <code>npm run check:blocks</code>.
            </p>
            <ul className="bp-trust-row mono">
              <li>{testCount} tests</li>
              <li>{b.license}</li>
              <li>v{b.version}</li>
              <li>{/^none/i.test(b.deps) ? "0 deps" : "deps: see below"}</li>
            </ul>
          </div>
          <div className="card mac bp-glance">
            <p className="eyebrow">At a glance</p>
            <dl className="bp-dl">
              <div>
                <dt>Category</dt>
                <dd>
                  <button onClick={() => goBrowse("", b.category)}>{b.category} ↗</button>
                </dd>
              </div>
              <div>
                <dt>Languages</dt>
                <dd>{b.languages.join(", ")}</dd>
              </div>
              <div>
                <dt>{folder ? "Files" : "Size"}</dt>
                <dd>{folder ? fileCountOf(v) + " files" : result.code.split("\n").length + " lines"}</dd>
              </div>
              <div>
                <dt>Options</dt>
                <dd>{b.options.length ? b.options.length + " to customize" : "None"}</dd>
              </div>
              <div>
                <dt>Depends on</dt>
                <dd>{b.deps}</dd>
              </div>
              <div>
                <dt>Tests</dt>
                <dd>{testCount} in {curLang}</dd>
              </div>
              <div>
                <dt>License</dt>
                <dd>
                  {b.license} · v{b.version}
                </dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd>{new Date(b.updated).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</dd>
              </div>
            </dl>
          </div>
          <div className="card mac bp-help">
            <p className="eyebrow">Found a problem?</p>
            <p>Every block is reviewed in public. Suggest a fix or a better approach.</p>
            <Link className="arrow-link" to="/submit" query={{ improve: b.id }}>
              Suggest an improvement <span aria-hidden="true">→</span>
            </Link>
          </div>
        </aside>
      </div>

      <section className="page-section">
        <div className="section-head">
          <h2>
            More like <i>this.</i>
          </h2>
          <Link className="arrow-link" to="/browse" query={{ cat: b.category }}>
            All {b.category.toLowerCase()} blocks <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="grid-3">
          {[...related, ...more].map((r) => (
            <button key={r.id} className="card mac rel-card" onClick={() => goBlock(r.id, r.languages.includes(curLang) ? curLang : undefined)}>
              <span className="rel-top">
                <span className="tag">{r.category}</span>
                <span className="mono rel-file">{r.languages.join(" · ")}</span>
              </span>
              <h3>{r.title}</h3>
              <p>{r.note}</p>
              <span className="rel-go" aria-hidden="true">
                ↗
              </span>
            </button>
          ))}
        </div>
      </section>

      {!preview && createPortal(
        <div className={"bp-dock mac" + (stuck ? " on" : "")} aria-hidden={!stuck}>
          <b>{b.title}</b>
          <div className="bp-dock-langs" role="group" aria-label="Language">
            {b.languages.map((l) => (
              <button key={l} tabIndex={stuck ? 0 : -1} className={l === curLang ? "on" : ""} onClick={() => onChange(null, null, l)}>
                {l}
              </button>
            ))}
          </div>
          {changed > 0 && <span className="mono bp-dock-n">⚙ {changed}</span>}
          <button
            className="bp-dock-copy"
            tabIndex={stuck ? 0 : -1}
            onClick={async () => {
              if (await copyText(mainCode)) {
                flashDock();
                if (!preview) actions.countCopy();
                toast("Source copied", { sub: v.filename + (changed ? " · customized" : "") });
              }
            }}
          >
            {dockLabel}
          </button>
        </div>,
        document.body,
      )}

      {!preview && (
      <nav className="pager" aria-label="Other blocks">
        <button onClick={() => goBlock(prev.id)}>
          <small className="mono">← Previous</small>
          {prev.title}
        </button>
        <button onClick={() => goBlock(next.id)}>
          <small className="mono">Next →</small>
          {next.title}
        </button>
      </nav>
      )}
    </Wrap>
  );
}

// The page without the site around it, for the admin's preview. Links inside it
// do not leave the editor.
function PreviewFrame({ children, className = "" }) {
  return (
    <div
      className={"page bp-preview " + className}
      onClickCapture={(e) => {
        if (e.target.closest("a[href]")) e.preventDefault();
      }}
    >
      <div className="page-inner">{children}</div>
    </div>
  );
}
