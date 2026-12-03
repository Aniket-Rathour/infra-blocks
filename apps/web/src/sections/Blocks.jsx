import { useEffect, useRef, useState } from "react";
import { blocks, categories } from "../data/blocks.js";
import { copyText, downloadText, useFlash, useRaf, useReveal } from "../lib/dom.js";
import { enterProgress } from "../lib/scroll.js";
import "./Mid.css";

function CopyBtn({ text }) {
  const [label, flash] = useFlash("Copy", "Copied");
  return (
    <button
      className="pill pill-ink"
      onClick={async () => {
        if (await copyText(text)) flash();
      }}
    >
      {label}
    </button>
  );
}

function DownloadBtn({ name, text }) {
  const [label, flash] = useFlash("Download", "Saved");
  return (
    <button
      className="pill pill-glass"
      onClick={() => {
        downloadText(name, text);
        flash();
      }}
    >
      {label}
    </button>
  );
}

function Card({ block, index }) {
  const ref = useReveal(0.1);
  return (
    <article ref={ref} className="reveal bcard glass" style={{ "--d": index * 0.07 + "s" }}>
      <div className="bcard-top mono">
        <span>{String(index + 1).padStart(2, "0")}</span>
        <span className="tagpill">{block.category}</span>
      </div>
      <h3>{block.title}</h3>
      <p className="muted">{block.note}</p>
      <pre className="bcode mono" tabIndex={0}>
        <code>{block.code}</code>
      </pre>
      <div className="bcard-foot">
        <span className="mono lang">
          {block.language} · {block.filename}
        </span>
        <span className="acts">
          <CopyBtn text={block.code} />
          <DownloadBtn name={block.filename} text={block.code} />
        </span>
      </div>
    </article>
  );
}

export default function Blocks() {
  const section = useRef(null);
  const ghost = useRef(null);
  const headRef = useReveal();
  const finderRef = useReveal();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");

  useRaf(() => {
    const p = enterProgress(section.current);
    if (ghost.current) ghost.current.style.transform = "translate3d(" + ((0.5 - p) * 18).toFixed(2) + "vw,0,0)";
  });

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document.getElementById("block-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const q = query.trim().toLowerCase();
  const list = blocks.filter((b) => {
    const hay = (b.title + " " + b.note + " " + b.category + " " + b.language).toLowerCase();
    return (!q || hay.includes(q)) && (category === "All" || b.category === category);
  });

  return (
    <section className="blocks" id="blocks" ref={section}>
      <div className="blocks-bg" aria-hidden="true">
        <div className="blob blob-a" />
        <div className="blob blob-b" />
        <div className="blob blob-c" />
        <span className="ghost-word" ref={ghost}>
          Blocks
        </span>
      </div>

      <div className="blocks-inner">
        <header className="blocks-head">
          <div className="reveal" ref={headRef}>
            <p className="eyebrow">( 02 ) Find</p>
            <h2>
              Find it.<br />
              <i>Take it with you.</i>
            </h2>
          </div>

          <div className="finder glass reveal" ref={finderRef} style={{ "--d": ".12s" }}>
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 4 4" strokeLinecap="round" />
            </svg>
            <input
              id="block-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search blocks: password, retry, csrf…"
              aria-label="Search blocks"
            />
            <kbd className="mono">⌘K</kbd>
          </div>
        </header>

        <div className="chips" role="group" aria-label="Categories">
          {categories.map((c) => (
            <button
              key={c}
              className={"chip glass" + (category === c ? " on" : "")}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
          <span className="count mono">{String(list.length).padStart(2, "0")} results</span>
        </div>

        {list.length ? (
          <div className="bgrid">
            {list.map((b, i) => (
              <Card key={b.id} block={b} index={i} />
            ))}
          </div>
        ) : (
          <p className="empty mono">Nothing matches that yet.</p>
        )}
      </div>
    </section>
  );
}
