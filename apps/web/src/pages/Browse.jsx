import { useEffect, useState } from "react";
import { blocks, categories } from "../data/blocks.js";
import CodeWindow from "../components/CodeWindow.jsx";
import { goHome } from "../lib/route.js";
import "./Browse.css";

// The full library. The landing page only shows three; this is where people
// actually look around.
export default function Browse({ q: initialQ, cat: initialCat }) {
  const [q, setQ] = useState(initialQ);
  const [cat, setCat] = useState(initialCat || "All");

  useEffect(() => {
    setQ(initialQ);
    setCat(initialCat || "All");
  }, [initialQ, initialCat]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const needle = q.trim().toLowerCase();
  const list = blocks.filter((b) => {
    const hay = (b.title + " " + b.note + " " + b.category + " " + b.language).toLowerCase();
    return (!needle || hay.includes(needle)) && (cat === "All" || b.category === cat);
  });

  return (
    <main className="browse">
      <div className="browse-inner">
        <button className="back mono" onClick={() => goHome()}>
          ← Back to home
        </button>
        <h1>
          Browse <i>blocks.</i>
        </h1>
        <p className="browse-sub">
          {blocks.length} blocks so far. More are on the way, and this page is where they will live.
        </p>

        <div className="browse-tools">
          <label className="b-search mac">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 4 4" strokeLinecap="round" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: password, csrf, retry…" aria-label="Search blocks" autoFocus />
          </label>
          <div className="b-chips" role="group" aria-label="Categories">
            {categories.map((c) => (
              <button key={c} className={"mac" + (cat === c ? " on" : "")} aria-pressed={cat === c} onClick={() => setCat(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>

        {list.length ? (
          <div className="b-grid">
            {list.map((b) => (
              <div className="b-item in" key={b.id}>
                <CodeWindow block={b} max={14} />
              </div>
            ))}
          </div>
        ) : (
          <p className="b-empty mono">Nothing matches that yet.</p>
        )}
      </div>
    </main>
  );
}
