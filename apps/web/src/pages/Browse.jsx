import { useEffect, useMemo, useRef, useState } from "react";
import { track } from "../lib/analytics.js";
import { createPortal } from "react-dom";
import { categoriesOf, categoryNotes, lineCount, languagesOf, tagsOf, variantOf } from "../data/blocks.js";
import { fileCountOf, isFolder } from "../lib/files.js";
import BlockCard from "../components/BlockCard.jsx";
import Page, { Empty, PageHead, SaveButton } from "../components/Page.jsx";
import { useBlocks, useStore } from "../lib/store.js";
import { lockScroll } from "../lib/scroll.js";
import { goBlock, Link } from "../lib/route.jsx";
import "./Browse.css";

const SORTS = {
  featured: { label: "Featured", fn: () => 0 },
  new: { label: "Recently updated", fn: (a, b) => b.updated.localeCompare(a.updated) },
  az: { label: "A to Z", fn: (a, b) => a.title.localeCompare(b.title) },
  short: { label: "Shortest first", fn: (a, b) => lineCount(a) - lineCount(b) },
  files: { label: "Most files", fn: (a, b) => maxFiles(b) - maxFiles(a) },
  opts: { label: "Most customizable", fn: (a, b) => b.options.length - a.options.length },
  langs: { label: "Most languages", fn: (a, b) => b.languages.length - a.languages.length },
};

const maxFiles = (b) => Math.max(...b.languages.map((l) => fileCountOf(variantOf(b, l))));
const hasFolder = (b) => b.languages.some((l) => isFolder(variantOf(b, l)));

const parseLangs = (s) => (s ? s.split(",").filter(Boolean) : []);

// Keep the address bar in step without adding a history entry per keystroke.
function syncUrl(f) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.cat !== "All") p.set("cat", f.cat);
  if (f.langs.length) p.set("lang", f.langs.join(","));
  if (f.tags.length) p.set("tags", f.tags.join(","));
  if (f.sort !== "featured") p.set("sort", f.sort);
  if (f.custom) p.set("custom", "1");
  if (f.folders) p.set("folders", "1");
  if (f.saved) p.set("saved", "1");
  const s = p.toString();
  history.replaceState(null, "", "#/browse" + (s ? "?" + s : ""));
}

const Check = ({ on, children, count, onClick }) => (
  <button className={"bz-check" + (on ? " on" : "")} role="checkbox" aria-checked={on} onClick={onClick}>
    <i aria-hidden="true">{on ? "✓" : ""}</i>
    <span>{children}</span>
    {count != null && <small className="mono">{count}</small>}
  </button>
);

// A big search box. The placeholder types out real block names, so people
// see what is in here before they type anything.
function BigSearch({ value, onChange, words, hints, onHint }) {
  const [ph, setPh] = useState("");
  const input = useRef(null);
  const key = words.join("|");

  useEffect(() => {
    if (!words.length) return;
    let w = 0;
    let c = 0;
    let dir = 1;
    let t;
    const tick = () => {
      const word = words[w % words.length].toLowerCase();
      c += dir;
      setPh(word.slice(0, c));
      let wait = dir > 0 ? 70 : 32;
      if (dir > 0 && c >= word.length) (dir = -1), (wait = 1400);
      else if (dir < 0 && c <= 0) (dir = 1), w++, (wait = 350);
      t = setTimeout(tick, wait);
    };
    t = setTimeout(tick, 600);
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="bs">
      <label className={"bs-box" + (value ? " has" : "")}>
        <svg viewBox="0 0 20 20" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="9" cy="9" r="5.5" />
          <path d="m13.5 13.5 4 4" strokeLinecap="round" />
        </svg>
        <span className="bs-field">
          <input
            ref={input}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onChange("")}
            aria-label="Search blocks"
            autoComplete="off"
            spellCheck={false}
          />
          {!value && (
            <span className="bs-ph" aria-hidden="true">
              Search <b>{ph}</b>
              <i />
            </span>
          )}
        </span>
        {value ? (
          <button type="button" className="bs-x mono" onClick={() => (onChange(""), input.current?.focus())}>
            Clear
          </button>
        ) : (
          <kbd className="mono">esc</kbd>
        )}
      </label>
      {hints.length > 0 && !value && (
        <p className="bs-hints">
          <span className="mono">Try</span>
          {hints.map((h) => (
            <button key={h} onClick={() => onHint(h)}>
              #{h}
            </button>
          ))}
        </p>
      )}
    </div>
  );
}

// The library: a filter sidebar on the left, the blocks on the right.
export default function Browse({ query }) {
  const blocks = useBlocks();
  const saved = useStore((s) => s.saved);
  const categories = useMemo(() => categoriesOf(blocks), [blocks]);
  const languages = useMemo(() => languagesOf(blocks), [blocks]);
  const tags = useMemo(() => tagsOf(blocks), [blocks]);

  const [f, setF] = useState(() => ({
    q: query.q || "",
    cat: query.cat || "All",
    langs: parseLangs(query.lang),
    tags: parseLangs(query.tags),
    sort: SORTS[query.sort] ? query.sort : "featured",
    custom: query.custom === "1",
    folders: query.folders === "1",
    saved: query.saved === "1",
  }));
  const [view, setView] = useState(() => localStorage.getItem("ib:view2") || "cards");
  const [drawer, setDrawer] = useState(false);
  const set = (patch) => setF((v) => ({ ...v, ...patch }));

  // a new link (from the footer, the palette...) resets the filters
  useEffect(() => {
    setF({
      q: query.q || "",
      cat: query.cat || "All",
      langs: parseLangs(query.lang),
    tags: parseLangs(query.tags),
      sort: SORTS[query.sort] ? query.sort : "featured",
      custom: query.custom === "1",
    folders: query.folders === "1",
      saved: query.saved === "1",
    });
  }, [query.q, query.cat, query.lang, query.tags, query.sort, query.custom, query.folders, query.saved]);

  useEffect(() => syncUrl({ ...f, q: f.q.trim() }), [f]);
  useEffect(() => localStorage.setItem("ib:view2", view), [view]);
  useEffect(() => {
    lockScroll(drawer);
    return () => lockScroll(false);
  }, [drawer]);
  useEffect(() => {
    if (!drawer) return;
    const k = (e) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [drawer]);

  const needle = f.q.trim().toLowerCase();
  const matches = (b, skip) =>
    (!needle || (b.title + " " + b.id + " " + b.note + " " + b.category + " " + b.languages.join(" ") + " " + b.tags.join(" ")).toLowerCase().includes(needle)) &&
    (skip === "cat" || f.cat === "All" || b.category === f.cat) &&
    (skip === "lang" || !f.langs.length || f.langs.some((l) => b.languages.includes(l))) &&
    (skip === "tag" || !f.tags.length || f.tags.some((t) => b.tags.includes(t))) &&
    (!f.custom || b.options.length > 0) &&
    (!f.folders || hasFolder(b)) &&
    (!f.saved || saved.includes(b.id));

  const list = useMemo(() => blocks.filter((b) => matches(b)).sort(SORTS[f.sort].fn), [blocks, f, saved]); // eslint-disable-line react-hooks/exhaustive-deps
  // what people look for, and whether they found it (zero-result searches = block ideas)
  useEffect(() => {
    if (needle.length < 2) return;
    const t = setTimeout(() => track("search", { id: null, q: needle, n: list.length }), 900);
    return () => clearTimeout(t);
  }, [needle]); // eslint-disable-line react-hooks/exhaustive-deps
  const catCount = (c) => blocks.filter((b) => matches(b, "cat") && (c === "All" || b.category === c)).length;
  const langCount = (l) => blocks.filter((b) => matches(b, "lang") && b.languages.includes(l)).length;
  const tagCount = (t) => blocks.filter((b) => matches(b, "tag") && b.tags.includes(t)).length;

  const active = (f.cat !== "All" ? 1 : 0) + f.langs.length + f.tags.length + (f.custom ? 1 : 0) + (f.folders ? 1 : 0) + (f.saved ? 1 : 0) + (needle ? 1 : 0);
  const clear = () => set({ q: "", cat: "All", langs: [], tags: [], custom: false, folders: false, saved: false });
  const toggleLang = (l) => set({ langs: f.langs.includes(l) ? f.langs.filter((x) => x !== l) : [...f.langs, l] });
  const toggleTag = (t) => set({ tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] });
  const previewLang = f.langs[0];

  const Sidebar = (
    <>
      <div className="bz-block">
        <p className="bz-h mono">Category</p>
        <ul className="bz-cats">
          {categories.map((c) => (
            <li key={c}>
              <button className={f.cat === c ? "on" : ""} aria-pressed={f.cat === c} onClick={() => set({ cat: c })}>
                <span>{c}</span>
                <small className="mono">{catCount(c)}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="bz-block">
        <p className="bz-h mono">Language</p>
        <div className="bz-checks">
          {languages.map((l) => (
            <Check key={l} on={f.langs.includes(l)} count={langCount(l)} onClick={() => toggleLang(l)}>
              {l}
            </Check>
          ))}
        </div>
      </div>

      {tags.length > 0 && (
        <div className="bz-block">
          <p className="bz-h mono">Tags</p>
          <div className="bz-tags">
            {tags.map((t) => (
              <button key={t} className={f.tags.includes(t) ? "on" : ""} aria-pressed={f.tags.includes(t)} onClick={() => toggleTag(t)}>
                {t}
                <small className="mono">{tagCount(t)}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bz-block">
        <p className="bz-h mono">Show</p>
        <div className="bz-checks">
          <Check on={f.custom} onClick={() => set({ custom: !f.custom })}>
            Customizable only
          </Check>
          <Check on={f.folders} count={blocks.filter(hasFolder).length} onClick={() => set({ folders: !f.folders })}>
            Multi-file folders
          </Check>
          <Check on={f.saved} count={saved.length} onClick={() => set({ saved: !f.saved })}>
            Saved by me
          </Check>
        </div>
      </div>

      <div className="bz-block">
        <p className="bz-h mono">Sort by</p>
        <div className="bz-sorts" role="radiogroup" aria-label="Sort blocks">
          {Object.entries(SORTS).map(([k, v]) => (
            <button key={k} role="radio" aria-checked={f.sort === k} className={f.sort === k ? "on" : ""} onClick={() => set({ sort: k })}>
              <i aria-hidden="true" />
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <button className="bz-reset mono" onClick={clear} disabled={!active}>
        Reset filters{active ? " (" + active + ")" : ""} ↺
      </button>
    </>
  );

  return (
    <Page className="browse">
      <PageHead
        plate="chart"
        eyebrow={f.cat !== "All" ? "Category · " + f.cat : "The library"}
        title={
          f.cat !== "All" ? (
            <>
              {f.cat} <i>blocks.</i>
            </>
          ) : (
            <>
              Browse <i>blocks.</i>
            </>
          )
        }
        lede={
          f.cat !== "All"
            ? categoryNotes[f.cat] || "Everything filed under " + f.cat + "."
            : blocks.length + " blocks, each in several languages. Pick one and tune it with toggles until the code is yours."
        }
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <b>Blocks</b>
        </nav>
      </PageHead>

      <div className="bz">
        <aside className="bz-side" aria-label="Filters">
          {Sidebar}
        </aside>

        <section className="bz-main">
          <BigSearch value={f.q} onChange={(q) => set({ q })} words={blocks.map((b) => b.title)} hints={tags.slice(0, 6)} onHint={(t) => set({ q: "", tags: f.tags.includes(t) ? f.tags : [...f.tags, t] })} />
          <div className="bz-bar">
            <p className="bz-count mono" aria-live="polite">
              <b>{list.length}</b> {list.length === 1 ? "block" : "blocks"}
            </p>

            <div className="bz-pills">
              {f.cat !== "All" && (
                <button onClick={() => set({ cat: "All" })}>
                  {f.cat} <i>×</i>
                </button>
              )}
              {f.langs.map((l) => (
                <button key={l} onClick={() => toggleLang(l)}>
                  {l} <i>×</i>
                </button>
              ))}
              {f.tags.map((t) => (
                <button key={t} onClick={() => toggleTag(t)}>
                  #{t} <i>×</i>
                </button>
              ))}
              {f.folders && (
                <button onClick={() => set({ folders: false })}>
                  Folders <i>×</i>
                </button>
              )}
              {f.custom && (
                <button onClick={() => set({ custom: false })}>
                  Customizable <i>×</i>
                </button>
              )}
              {f.saved && (
                <button onClick={() => set({ saved: false })}>
                  Saved <i>×</i>
                </button>
              )}
              {needle && (
                <button onClick={() => set({ q: "" })}>
                  “{f.q.trim()}” <i>×</i>
                </button>
              )}
            </div>

            <button className="bz-filter-btn mac" onClick={() => setDrawer(true)}>
              Filters{active ? <b>{active}</b> : null}
            </button>

            <div className="b-view mac" role="group" aria-label="View">
              <button className={view === "cards" ? "on" : ""} aria-pressed={view === "cards"} onClick={() => setView("cards")} aria-label="Cards">
                <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
                  <rect x="1" y="1" width="6" height="6" rx="1.5" />
                  <rect x="9" y="1" width="6" height="6" rx="1.5" />
                  <rect x="1" y="9" width="6" height="6" rx="1.5" />
                  <rect x="9" y="9" width="6" height="6" rx="1.5" />
                </svg>
              </button>
              <button className={view === "list" ? "on" : ""} aria-pressed={view === "list"} onClick={() => setView("list")} aria-label="List">
                <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
                  <rect x="1" y="2" width="14" height="2.4" rx="1.2" />
                  <rect x="1" y="6.8" width="14" height="2.4" rx="1.2" />
                  <rect x="1" y="11.6" width="14" height="2.4" rx="1.2" />
                </svg>
              </button>
            </div>
          </div>

          {!list.length ? (
            <Empty
              title="Nothing matches that yet."
              action={
                <div className="empty-acts">
                  <button className="btn btn-ink" onClick={clear}>
                    Reset filters
                  </button>
                  <Link className="btn btn-line" to="/submit">
                    Propose this block ↗
                  </Link>
                </div>
              }
            >
              Try a broader word, or tell us which block you were hoping to find.
            </Empty>
          ) : view === "cards" ? (
            <div className="bz-grid" key={f.cat + f.langs.join() + f.sort + f.custom + f.folders + f.saved + needle}>
              {list.map((b, i) => (
                <BlockCard key={b.id} block={b} lang={previewLang} index={i} />
              ))}
            </div>
          ) : (
            <ul className="b-list mac">
              {list.map((b) => (
                <li key={b.id}>
                  <button className="b-row" onClick={() => goBlock(b.id, previewLang && b.languages.includes(previewLang) ? previewLang : undefined)}>
                    <span className="b-file mono">{b.filename}</span>
                    <span className="b-title">
                      {b.title}
                      <small>{b.note}</small>
                    </span>
                    <span className="b-tags">
                      <span className="tag">{b.category}</span>
                      {b.languages.map((l) => (
                        <span className="tag" key={l}>
                          {l}
                        </span>
                      ))}
                      {hasFolder(b) && <span className="tag">▤ {maxFiles(b)} files</span>}
                      {b.options.length > 0 && <span className="tag">⚙ {b.options.length}</span>}
                    </span>
                    <span className="b-go" aria-hidden="true">
                      ↗
                    </span>
                  </button>
                  <SaveButton id={b.id} title={b.title} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {drawer &&
        createPortal(
        <div className="bz-drawer" role="presentation" onMouseDown={() => setDrawer(false)}>
          <div className="bz-sheet" role="dialog" aria-modal="true" aria-label="Filters" onMouseDown={(e) => e.stopPropagation()}>
            <header>
              <h2>Filters</h2>
              <button onClick={() => setDrawer(false)} aria-label="Close filters">
                ×
              </button>
            </header>
            <div className="bz-sheet-body">{Sidebar}</div>
            <button className="btn btn-ink bz-apply" onClick={() => setDrawer(false)}>
              Show {list.length} {list.length === 1 ? "block" : "blocks"}
            </button>
          </div>
        </div>,
        document.body,
      )}
    </Page>
  );
}
