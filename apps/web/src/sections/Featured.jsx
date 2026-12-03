import { useRef, useState } from "react";
import { useBlocks } from "../lib/store.js";
import CodeWindow from "../components/CodeWindow.jsx";
import { WindowTray } from "../components/MacWindow.jsx";
import { useWindows } from "../lib/windows.js";
import { goBrowse } from "../lib/route.jsx";
import { useRaf, useReveal } from "../lib/dom.js";
import { enterProgress } from "../lib/scroll.js";
import "./Featured.css";

const PICKS = ["password-hashing", "csrf-protection", "token-bucket"];
const DEPTH = [70, 20, -50];
// each window arrives from a different side
const FROM = [
  { fx: "-90px", fy: "40px", fr: "-16deg" },
  { fx: "0px", fy: "110px", fr: "0deg" },
  { fx: "90px", fy: "40px", fr: "16deg" },
];

function Slot({ id, index, wm }) {
  const ref = useReveal(0.12);
  const block = useBlocks().find((b) => b.id === id);
  const float = useRef(null);

  // the window leans toward the pointer
  const onMove = (e) => {
    const el = float.current;
    if (!el || e.pointerType === "touch") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--ry", ((x - 0.5) * 7).toFixed(2) + "deg");
    el.style.setProperty("--rx", ((0.5 - y) * 6).toFixed(2) + "deg");
    el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
    el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
  };
  const onLeave = () => {
    const el = float.current;
    if (!el) return;
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--rx", "0deg");
  };

  const f = FROM[index];
  if (!block) return null;
  return (
    <div className={"slot slot-" + index} style={{ "--par": DEPTH[index] + "px" }}>
      <div
        ref={ref}
        className="slot-in reveal"
        style={{ "--d": index * 0.16 + "s", "--fx": f.fx, "--fy": f.fy, "--fr": f.fr }}
      >
        <div
          ref={float}
          className="float"
          style={{ "--fd": -index * 2.4 + "s" }}
          onPointerMove={onMove}
          onPointerLeave={onLeave}
        >
          <CodeWindow block={block} max={index === 1 ? 14 : 12} wm={wm} />
        </div>
      </div>
    </div>
  );
}

export default function Featured() {
  const section = useRef(null);
  const grid = useRef(null);
  const [q, setQ] = useState("");
  const head = useReveal();
  const wm = useWindows();
  const blocks = useBlocks();
  const labels = Object.fromEntries(blocks.map((b) => [b.id, b.filename]));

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

        <WindowTray wm={wm} labels={labels} />

        <div className="fgrid" ref={grid}>
          {PICKS.map((id, i) => (
            <Slot key={id} id={id} index={i} wm={wm} />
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
