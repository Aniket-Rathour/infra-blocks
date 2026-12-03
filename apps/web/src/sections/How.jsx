import { useEffect, useState } from "react";
import { blocks } from "../data/blocks.js";
import { CodeLines } from "../lib/highlight.jsx";
import { useInView, useReveal } from "../lib/dom.js";
import { Link } from "../lib/route.jsx";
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
  { n: "01", title: "Find it", win: "infra-blocks", cls: "demo mac win", text: "Search by the problem you have, or filter by category. Every block says what it does and what it needs.", Demo: SearchDemo },
  { n: "02", title: "Take it", win: "token-bucket.ts", cls: "demo mac win", text: "Copy the code, or download the file. Plain source, no install step, no lock-in.", Demo: CopyDemo },
  { n: "03", title: "Ship it", win: "terminal", cls: "demo mac-dark win", text: "Tests come with it and run on their own, so you know it works in your project before you rely on it.", Demo: TestDemo },
];

const SPEC = [
  { k: "Source", d: "One focused module. Typed, and commented where it matters." },
  { k: "Tests", d: "Written with the code and run on their own." },
  { k: "Notes", d: "When to use it, what it assumes, what it trades away." },
  { k: "Nothing hidden", d: "Standard library first. Anything else is named up front." },
];

export default function How() {
  const head = useReveal();
  const spec = useReveal(0.2);
  const [viewRef, inView] = useInView("-80px");
  const [open, setOpen] = useState(0);
  const [held, setHeld] = useState(false);

  // walk through the steps on their own until someone takes over
  useEffect(() => {
    if (!inView || held) return;
    const id = setInterval(() => setOpen((v) => (v + 1) % STEPS.length), 6500);
    return () => clearInterval(id);
  }, [inView, held]);

  return (
    <section className="how" id="how" ref={viewRef}>
      <div className="how-inner">
        <header className="how-head reveal" ref={head}>
          <p className="eyebrow">( 02 ) How it works</p>
          <p className="how-lede">
            From a problem to working code in the time it takes to <i>read this row.</i>
          </p>
        </header>

        <ol className="rows" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
          {STEPS.map((s, i) => (
            <li key={s.n} className={"row" + (open === i ? " on" : "")}>
              <button className="row-head" onClick={() => setOpen(i)} aria-expanded={open === i}>
                <span className="row-n mono">{s.n}</span>
                <span className="row-title">{s.title}</span>
                <span className="row-arrow" aria-hidden="true">
                  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M4 10h12M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </button>
              <div className="row-panel">
                <div className="row-inner">
                  <p className="row-text">{s.text}</p>
                  <div className={s.cls}>
                    <div className="win-bar">
                      <span className="lights" aria-hidden="true">
                        <i /> <i /> <i />
                      </span>
                      <span className="win-title">{s.win}</span>
                    </div>
                    <s.Demo run={inView && open === i} />
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>

        <div className="spec reveal" ref={spec}>
          <p className="eyebrow">Every block ships with</p>
          <dl>
            {SPEC.map((s) => (
              <div key={s.k}>
                <dt>{s.k}</dt>
                <dd>{s.d}</dd>
              </div>
            ))}
          </dl>
          <div className="how-links">
            <Link className="btn btn-ink" to="/docs/quick-start">
              Quick start <span aria-hidden="true">↗</span>
            </Link>
            <Link className="btn btn-line" to="/docs/anatomy">
              What is in a block
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
