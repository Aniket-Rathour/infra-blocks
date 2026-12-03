import { useEffect, useState } from "react";
import { blocks } from "../data/blocks.js";
import { CodeLines } from "../lib/highlight.jsx";
import { useInView, useReveal } from "../lib/dom.js";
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
    <div className="demo mac win">
      <div className="win-bar">
        <span className="lights" aria-hidden="true">
          <i /> <i /> <i />
        </span>
        <span className="win-title">infra-blocks</span>
      </div>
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
    </div>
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
    <div className="demo mac win">
      <div className="win-bar">
        <span className="lights" aria-hidden="true">
          <i /> <i /> <i />
        </span>
        <span className="win-title">{block.filename}</span>
      </div>
      <div className="demo-body demo-code mono">
        <CodeLines code={block.code} max={9} />
      </div>
      <div className="d-actions">
        <span className={"d-btn d-ink" + (copied ? " done" : "")}>{copied ? "Copied ✓" : "Copy"}</span>
        <span className="d-btn">
          <b className="d-arrow" aria-hidden="true">↓</b> {block.filename}
        </span>
      </div>
    </div>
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
    <div className="demo mac win mac-dark">
      <div className="win-bar">
        <span className="lights" aria-hidden="true">
          <i /> <i /> <i />
        </span>
        <span className="win-title">terminal</span>
      </div>
      <div className="demo-body d-term mono">
        {TEST_LINES.slice(0, Math.min(n, TEST_LINES.length)).map(([t, c], i) => (
          <div key={i} className={"tl2 " + c}>
            {t}
          </div>
        ))}
        <i className="d-caret light" />
      </div>
    </div>
  );
}

const STEPS = [
  { n: "01", title: "Find it", text: "Search by the problem you have, or filter by category. Every block says what it does and what it needs.", Demo: SearchDemo },
  { n: "02", title: "Take it", text: "Copy the code, or download the file. It is plain source with no install step and no lock-in.", Demo: CopyDemo },
  { n: "03", title: "Ship it", text: "Tests come with it and run on their own, so you know it works in your project before you rely on it.", Demo: TestDemo },
];

const SHIPS = [
  { t: "Source", d: "One focused module. Typed, commented where it matters, easy to read in one sitting." },
  { t: "Tests", d: "Written with the code and run on their own, so a block never depends on a hidden harness." },
  { t: "Notes", d: "When to use it, what it assumes, and the trade-offs it makes. No surprises later." },
  { t: "No hidden deps", d: "Standard library first. Anything else is named up front, never pulled in quietly." },
];

function Step({ s, i }) {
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
      <s.Demo run={inView} />
    </div>
  );
}

export default function How() {
  const head = useReveal();
  const slab = useReveal(0.2);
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

        <div className="steps">
          {STEPS.map((s, i) => (
            <Step key={s.n} s={s} i={i} />
          ))}
        </div>

        <div className="ships mac-dark reveal" ref={slab}>
          <div className="ships-head">
            <p className="eyebrow">Every block ships with</p>
            <p className="ships-line">
              Write it once, properly. <i>Ship it everywhere.</i>
            </p>
          </div>
          <div className="ships-grid">
            {SHIPS.map((s, i) => (
              <div key={s.t}>
                <span className="mono">{String(i + 1).padStart(2, "0")}</span>
                <h4>{s.t}</h4>
                <p>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
