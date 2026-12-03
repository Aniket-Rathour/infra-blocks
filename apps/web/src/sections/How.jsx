import { useEffect, useRef, useState } from "react";
import { blocks } from "../data/blocks.js";
import { CodeLines } from "../lib/highlight.jsx";
import { useInView, useReveal } from "../lib/dom.js";
import MacWindow, { WindowTray } from "../components/MacWindow.jsx";
import { useWindows } from "../lib/windows.js";
import "./How.css";

const QUERIES = ["rate limit", "csrf", "retry"];

// Types a word, holds it, deletes it, then moves to the next.
function useTyping(words, run) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!run) return;
    let w = 0;
    let c = 0;
    let phase = "type";
    let t;
    const tick = () => {
      const word = words[w];
      if (phase === "type") {
        c++;
        setText(word.slice(0, c));
        if (c >= word.length) {
          phase = "hold";
          t = setTimeout(tick, 1700);
          return;
        }
        t = setTimeout(tick, 85);
      } else if (phase === "hold") {
        phase = "erase";
        t = setTimeout(tick, 40);
      } else {
        c--;
        setText(word.slice(0, Math.max(c, 0)));
        if (c <= 0) {
          phase = "type";
          w = (w + 1) % words.length;
          t = setTimeout(tick, 250);
          return;
        }
        t = setTimeout(tick, 38);
      }
    };
    t = setTimeout(tick, 500);
    return () => clearTimeout(t);
  }, [words, run]);
  return text;
}

function SearchDemo({ run }) {
  const q = useTyping(QUERIES, run).toLowerCase();
  const rows = blocks.slice(0, 5);
  const hit = (b) => q && (b.title + " " + b.note + " " + b.category).toLowerCase().includes(q);
  return (
    <>
      <div className="demo-body">
        <div className="d-search mono">
          <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13.5 13.5 4 4" strokeLinecap="round" />
          </svg>
          <span>{q}</span>
          <i className="d-caret" />
        </div>
        <ul className="d-results">
          {rows.map((b) => (
            <li key={b.id} className={hit(b) ? "on" : q ? "off" : ""}>
              <span>{b.title}</span>
              <small className="mono">{b.category}</small>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function CopyDemo({ run }) {
  const block = blocks.find((b) => b.id === "token-bucket");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!run) return;
    const id = setInterval(() => setCopied((c) => !c), 2200);
    return () => clearInterval(id);
  }, [run]);
  return (
    <>
      <div className="demo-body demo-code mono">
        <CodeLines code={block.code} max={9} />
      </div>
      <div className="d-actions">
        <span className={"d-btn d-ink" + (copied ? " done" : "")}>{copied ? "Copied ✓" : "Copy"}</span>
        <span className="d-btn">
          <b className="d-arrow" aria-hidden="true">↓</b> {block.filename}
        </span>
      </div>
    </>
  );
}

const TEST_LINES = [
  ["$ go test ./...", "cmd"],
  ["ok   password-hashing   0.73s", "ok"],
  ["ok   cors-allowlist     0.00s", "ok"],
  ["ok   csrf-protection    0.00s", "ok"],
  ["ok   rate-limit-backoff 0.07s", "ok"],
  ["PASS  your project, one block richer", "pass"],
];

function TestDemo({ run }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    const id = setInterval(() => setN((v) => (v >= TEST_LINES.length + 3 ? 0 : v + 1)), 650);
    return () => clearInterval(id);
  }, [run]);
  return (
    <>
      <div className="demo-body d-term mono">
        {TEST_LINES.slice(0, Math.min(n, TEST_LINES.length)).map(([t, c], i) => (
          <div key={i} className={"tl2 " + c}>
            {t}
          </div>
        ))}
        <i className="d-caret light" />
      </div>
    </>
  );
}

const STEPS = [
  { n: "01", id: "search", win: "infra-blocks", cls: "demo mac win", title: "Find it", text: "Search by the problem you have, or filter by category. Every block says what it does and what it needs.", Demo: SearchDemo },
  { n: "02", id: "copy", win: "token-bucket.ts", cls: "demo mac win", title: "Take it", text: "Copy the code, or download the file. It is plain source with no install step and no lock-in.", Demo: CopyDemo },
  { n: "03", id: "ship", win: "terminal", cls: "demo mac-dark win", title: "Ship it", text: "Tests come with it and run on their own, so you know it works in your project before you rely on it.", Demo: TestDemo },
];

const SHIPS = [
  { t: "Source", d: "One focused module. Typed, commented where it matters, easy to read in one sitting.", Art: SourceArt },
  { t: "Tests", d: "Written with the code and run on their own, so a block never depends on a hidden harness.", Art: TestsArt },
  { t: "Notes", d: "When to use it, what it assumes, and the trade-offs it makes. No surprises later.", Art: NotesArt },
  { t: "No hidden deps", d: "Standard library first. Anything else is named up front, never pulled in quietly.", Art: DepsArt },
];

function SourceArt() {
  return (
    <div className="art art-source" aria-hidden="true">
      {[62, 88, 44, 74, 52].map((w, i) => (
        <i key={i} style={{ "--w": w + "%", "--i": i }} />
      ))}
      <b />
    </div>
  );
}

function TestsArt() {
  return (
    <div className="art art-tests mono" aria-hidden="true">
      {["hashes and verifies", "rejects a forged token", "keeps old hashes valid"].map((t, i) => (
        <span key={t} style={{ "--i": i }}>
          <em>✓</em>
          {t}
        </span>
      ))}
    </div>
  );
}

function NotesArt() {
  return (
    <div className="art art-notes" aria-hidden="true">
      <span className="hl" />
      {[90, 72, 84, 58].map((w, i) => (
        <i key={i} style={{ "--w": w + "%", "--i": i }} />
      ))}
    </div>
  );
}

function DepsArt() {
  return (
    <div className="art art-deps" aria-hidden="true">
      <span className="core" />
      <span className="ring r1" />
      <span className="ring r2" />
      <b className="mono">0</b>
    </div>
  );
}

function ShipCard({ s, i }) {
  const ref = useRef(null);
  const reveal = useReveal(0.15);
  const onMove = (e) => {
    const r = ref.current.getBoundingClientRect();
    ref.current.style.setProperty("--mx", e.clientX - r.left + "px");
    ref.current.style.setProperty("--my", e.clientY - r.top + "px");
  };
  return (
    <div
      className="ship-card reveal"
      ref={(el) => {
        ref.current = el;
        reveal.current = el;
      }}
      onPointerMove={onMove} style={{ "--d": 0.1 + i * 0.1 + "s" }}>
      <s.Art />
      <span className="mono n">{String(i + 1).padStart(2, "0")}</span>
      <h4>{s.t}</h4>
      <p>{s.d}</p>
    </div>
  );
}

function Step({ s, i, wm }) {
  const ref = useReveal(0.15);
  const [viewRef, inView] = useInView("0px");
  return (
    <div
      className="step reveal"
      ref={(el) => {
        ref.current = el;
        viewRef.current = el;
      }}
      style={{ "--d": i * 0.12 + "s" }}
    >
      <span className="step-n mono">{s.n}</span>
      <h3>{s.title}</h3>
      <p>{s.text}</p>
      <MacWindow id={s.id} wm={wm} title={s.win} className={s.cls}>
        <s.Demo run={inView} />
      </MacWindow>
    </div>
  );
}

export default function How() {
  const head = useReveal();
  const slab = useReveal(0.2);
  const wm = useWindows();
  const labels = { search: "infra-blocks", copy: "token-bucket.ts", ship: "terminal" };
  return (
    <section className="how" id="how">
      <div className="how-inner">
        <header className="reveal" ref={head}>
          <p className="eyebrow">( 02 ) How it works</p>
          <h2>
            Three steps.
            <br />
            <i>Nothing to rewrite.</i>
          </h2>
        </header>

        <WindowTray wm={wm} labels={labels} />

        <div className="steps">
          {STEPS.map((s, i) => (
            <Step key={s.n} s={s} i={i} wm={wm} />
          ))}
        </div>

        <div className="ships reveal" ref={slab}>
          <div className="ships-glow" aria-hidden="true" />
          <div className="ships-head">
            <p className="eyebrow">Every block ships with</p>
            <p className="ships-line">
              Write it once, properly. <i>Ship it everywhere.</i>
            </p>
          </div>
          <div className="ships-grid">
            {SHIPS.map((s, i) => (
              <ShipCard key={s.t} s={s} i={i} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
