import { useEffect, useMemo, useState } from "react";
import { blocks, categories, categoryNotes, languages, lineCount } from "../data/blocks.js";
import CodeWindow from "../components/CodeWindow.jsx";
import Page, { Empty, PageHead, SaveButton } from "../components/Page.jsx";
import { goBlock, Link } from "../lib/route.jsx";
import "./Browse.css";

const SORTS = {
  featured: { label: "Featured", fn: () => 0 },
  az: { label: "A to Z", fn: (a, b) => a.title.localeCompare(b.title) },
  new: { label: "Recently updated", fn: (a, b) => b.updated.localeCompare(a.updated) },
  short: { label: "Shortest first", fn: (a, b) => lineCount(a) - lineCount(b) },
};

// Keep the address bar in step without adding a history entry per keystroke.
function syncUrl(q, cat, lang) {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (cat && cat !== "All") p.set("cat", cat);
  if (lang && lang !== "All") p.set("lang", lang);
  const s = p.toString();
  history.replaceState(null, "", "#/browse" + (s ? "?" + s : ""));
}

// The full library. The landing page only shows three; this is where people
// actually look around.
export default function Browse({ query }) {
  const [q, setQ] = useState(query.q || "");
  const [cat, setCat] = useState(query.cat || "All");
  const [lang, setLang] = useState(query.lang || "All");
  const [sort, setSort] = useState("featured");
  const [view, setView] = useState(() => localStorage.getItem("ib:view") || "grid");

  // a new link (from the footer, the palette...) resets the filters
  useEffect(() => {
    setQ(query.q || "");
    setCat(query.cat || "All");
    setLang(query.lang || "All");
  }, [query.q, query.cat, query.lang]);

  useEffect(() => syncUrl(q.trim(), cat, lang), [q, cat, lang]);
  useEffect(() => localStorage.setItem("ib:view", view), [view]);

  const needle = q.trim().toLowerCase();
  const list = useMemo(
    () =>
      blocks
        .filter((b) => {
          const hay = (b.title + " " + b.id + " " + b.note + " " + b.category + " " + b.language).toLowerCase();
          return (!needle || hay.includes(needle)) && (cat === "All" || b.category === cat) && (lang === "All" || b.language === lang);
        })
        .sort(SORTS[sort].fn),
    [needle, cat, lang, sort],
  );

  const filtered = needle || cat !== "All" || lang !== "All";
  const clear = () => {
    setQ("");
    setCat("All");
    setLang("All");
  };

  return (
    <Page className="browse">
      <PageHead
        eyebrow={cat !== "All" ? "Category · " + cat : "The library"}
        title={
          cat !== "All" ? (
            <>
              {cat} <i>blocks.</i>
            </>
          ) : (
            <>
              Browse <i>blocks.</i>
            </>
          )
        }
        lede={
          cat !== "All"
            ? categoryNotes[cat]
            : blocks.length + " blocks so far, each one a single file with tests and notes. More are on the way."
        }
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <b>Blocks</b>
        </nav>
      </PageHead>

      <div className="browse-tools">
        <label className="b-search mac">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13.5 13.5 4 4" strokeLinecap="round" />
          </svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: password, csrf, retry…" aria-label="Search blocks" autoFocus />
          {q && (
            <button className="b-x" onClick={() => setQ("")} aria-label="Clear search">
              ×
            </button>
          )}
        </label>

        <div className="b-right">
          <label className="b-select mac">
            <span className="mono">Sort</span>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort blocks">
              {Object.entries(SORTS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          <div className="b-view mac" role="group" aria-label="View">
            <button className={view === "grid" ? "on" : ""} aria-pressed={view === "grid"} onClick={() => setView("grid")} aria-label="Windows">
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
      </div>

      <div className="b-filters">
        <div className="chips-row" role="group" aria-label="Categories">
          {categories.map((c) => (
            <button key={c} className={"chip mac" + (cat === c ? " on" : "")} aria-pressed={cat === c} onClick={() => setCat(c)}>
              {c}
              <small className="mono">{c === "All" ? blocks.length : blocks.filter((b) => b.category === c).length}</small>
            </button>
          ))}
        </div>
        <div className="chips-row" role="group" aria-label="Languages">
          {languages.map((l) => (
            <button key={l} className={"chip chip-line" + (lang === l ? " on" : "")} aria-pressed={lang === l} onClick={() => setLang(l)}>
              {l === "All" ? "Any language" : l}
            </button>
          ))}
        </div>
      </div>

      <p className="b-count mono" aria-live="polite">
        {list.length} {list.length === 1 ? "block" : "blocks"}
        {filtered && (
          <button onClick={clear} className="b-clear">
            Clear filters ×
          </button>
        )}
      </p>

      {!list.length ? (
        <Empty
          title="Nothing matches that yet."
          action={
            <div className="empty-acts">
              <button className="btn btn-ink" onClick={clear}>
                Clear filters
              </button>
              <Link className="btn btn-line" to="/submit">
                Propose this block ↗
              </Link>
            </div>
          }
        >
          Try a broader word, or tell us which block you were hoping to find.
        </Empty>
      ) : view === "grid" ? (
        <div className="b-grid">
          {list.map((b) => (
            <div className="b-item in" key={b.id}>
              <CodeWindow block={b} max={14} />
            </div>
          ))}
        </div>
      ) : (
        <ul className="b-list mac">
          {list.map((b) => (
            <li key={b.id}>
              <button className="b-row" onClick={() => goBlock(b.id)}>
                <span className="b-file mono">{b.filename}</span>
                <span className="b-title">
                  {b.title}
                  <small>{b.note}</small>
                </span>
                <span className="b-tags">
                  <span className="tag">{b.category}</span>
                  <span className="tag">{b.language}</span>
                  <span className="tag">{lineCount(b)} lines</span>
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
    </Page>
  );
}
