import { useRef, useState } from "react";
import { blocks } from "../data/blocks.js";
import CodeWindow from "../components/CodeWindow.jsx";
import { goBrowse } from "../lib/route.js";
import { useRaf, useReveal } from "../lib/dom.js";
import { enterProgress } from "../lib/scroll.js";
import "./Featured.css";

const PICKS = ["password-hashing", "csrf-protection", "token-bucket"];
const DEPTH = [70, 20, -50];

function Slot({ id, index, pp }) {
  const ref = useReveal(0.12);
  const block = blocks.find((b) => b.id === id);
  return (
    <div className={"slot slot-" + index} style={{ "--par": DEPTH[index] + "px" }}>
      <div ref={ref} className="slot-in reveal" style={{ "--d": index * 0.14 + "s" }}>
        <CodeWindow block={block} max={index === 1 ? 14 : 12} className="in-view" />
      </div>
    </div>
  );
}

export default function Featured() {
  const section = useRef(null);
  const grid = useRef(null);
  const [q, setQ] = useState("");
  const head = useReveal();

  useRaf(() => {
    const p = enterProgress(section.current);
    if (grid.current) grid.current.style.setProperty("--pp", p.toFixed(4));
  });

  return (
    <section className="featured" id="featured" ref={section}>
      <div className="featured-inner">
        <header className="featured-head reveal" ref={head}>
          <div>
            <p className="eyebrow">( 01 ) Find</p>
            <h2>
              Find it.
              <br />
              <i>Take it with you.</i>
            </h2>
          </div>
          <p className="featured-lede">
            Every block is one small, focused piece of code: source, tests and
            notes. Copy it, or download the file. Here are three.
          </p>
        </header>

        <div className="fgrid" ref={grid}>
          {PICKS.map((id, i) => (
            <Slot key={id} id={id} index={i} />
          ))}
        </div>

        <div className="browse-bar mac">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              goBrowse(q.trim());
            }}
          >
            <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.5 13.5 4 4" strokeLinecap="round" />
            </svg>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={"Search all " + blocks.length + " blocks"}
              aria-label="Search blocks"
            />
            <button className="btn btn-ink" type="submit">
              Browse all blocks <span aria-hidden="true">↗</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
