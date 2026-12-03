import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { categoriesOf, categoryNotes, lineCount, languagesOf } from "../data/blocks.js";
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
  opts: { label: "Most customizable", fn: (a, b) => b.options.length - a.options.length },
  langs: { label: "Most languages", fn: (a, b) => b.languages.length - a.languages.length },
};

const parseLangs = (s) => (s ? s.split(",").filter(Boolean) : []);

// Keep the address bar in step without adding a history entry per keystroke.
function syncUrl(f) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.cat !== "All") p.set("cat", f.cat);
  if (f.langs.length) p.set("lang", f.langs.join(","));
  if (f.sort !== "featured") p.set("sort", f.sort);
  if (f.custom) p.set("custom", "1");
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

// The library: a filter sidebar on the left, the blocks on the right.
export default function Browse({ query }) {
  const blocks = useBlocks();
  const saved = useStore((s) => s.saved);
  const categories = useMemo(() => categoriesOf(blocks), [blocks]);
  const languages = useMemo(() => languagesOf(blocks), [blocks]);

  const [f, setF] = useState(() => ({
    q: query.q || "",
    cat: query.cat || "All",
    langs: parseLangs(query.lang),
    sort: SORTS[query.sort] ? query.sort : "featured",
    custom: query.custom === "1",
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
      sort: SORTS[query.sort] ? query.sort : "featured",
      custom: query.custom === "1",
      saved: query.saved === "1",
    });
  }, [query.q, query.cat, query.lang, query.sort, query.custom, query.saved]);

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
    (!needle || (b.title + " " + b.id + " " + b.note + " " + b.category + " " + b.languages.join(" ")).toLowerCase().includes(needle)) &&
    (skip === "cat" || f.cat === "All" || b.category === f.cat) &&
    (skip === "lang" || !f.langs.length || f.langs.some((l) => b.languages.includes(l))) &&
    (!f.custom || b.options.length > 0) &&
    (!f.saved || saved.includes(b.id));

  const list = useMemo(() => blocks.filter((b) => matches(b)).sort(SORTS[f.sort].fn), [blocks, f, saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const catCount = (c) => blocks.filter((b) => matches(b, "cat") && (c === "All" || b.category === c)).length;
  const langCount = (l) => blocks.filter((b) => matches(b, "lang") && b.languages.includes(l)).length;

  const active = (f.cat !== "All" ? 1 : 0) + f.langs.length + (f.custom ? 1 : 0) + (f.saved ? 1 : 0) + (needle ? 1 : 0);
  const clear = () => set({ q: "", cat: "All", langs: [], custom: false, saved: false });
  const toggleLang = (l) => set({ langs: f.langs.includes(l) ? f.langs.filter((x) => x !== l) : [...f.langs, l] });
  const previewLang = f.langs[0];

  const Sidebar = (
    <>
      <div className="bz-block">
        <label className="bz-search">
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13.5 13.5 4 4" strokeLinecap="round" />
          </svg>
          <input value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Search blocks…" aria-label="Search blocks" />
          {f.q && (
            <button onClick={() => set({ q: "" })} aria-label="Clear search">
              ×
            </button>
          )}
        </label>
      </div>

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

      <div className="bz-block">
        <p className="bz-h mono">Show</p>
        <div className="bz-checks">
          <Check on={f.custom} onClick={() => set({ custom: !f.custom })}>
            Customizable only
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
            <div className="bz-grid" key={f.cat + f.langs.join() + f.sort + f.custom + f.saved + needle}>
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
