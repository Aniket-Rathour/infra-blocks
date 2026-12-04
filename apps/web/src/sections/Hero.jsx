import { useEffect, useRef, useState } from "react";
import { useInView, useMedia } from "../lib/dom.js";
import { goBrowse } from "../lib/route.jsx";
import { scrollToId } from "../lib/scroll.js";
import { blocks } from "../data/blocks.js";
import { Command } from "../components/Page.jsx";
import "./Hero.css";

const HERO_CMD = "npx infra-blocks add retry-backoff";
const REDUCED = "(prefers-reduced-motion: reduce)";

// The five block types. Each one has its own surface, and the board below
// drops them into a project one by one: that is the whole product in a loop.
const TILES = [
  { name: "AUTH", sub: "hashing, signing keys", lang: "go", cat: "Auth", kind: "ink", fly: [-160, -210, -14] },
  { name: "SECURITY", sub: "CSRF, CORS, client IP", lang: "go", cat: "Security", kind: "glass", fly: [60, -240, 9] },
  { name: "RATE LIMIT", sub: "token bucket", lang: "ts", q: "rate limit", kind: "paper", fly: [230, -170, 16] },
  { name: "LOGS", sub: "redaction, request ids", lang: "go", cat: "Observability", kind: "rule", fly: [-220, 120, -11] },
  { name: "RETRY", sub: "backoff with jitter", lang: "ts", q: "retry", kind: "dots", fly: [200, 230, 12] },
];

// Where each tile lands on the 3-column board (grid areas, see Hero.css).
const AREAS = ["a", "b", "c", "d", "e"];

const ICONS = {
  AUTH: <path d="M9 15.5a4.5 4.5 0 1 1 3.4-1.6L20 21m-3-3 2-2m-4-2 1.8-1.8" />,
  SECURITY: <path d="M12 3l7.5 3v5.5c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V6z" />,
  "RATE LIMIT": <path d="M5 7h14l-1.6 13H6.6zM8 7l.7-3h6.6l.7 3M8.5 12h7" />,
  LOGS: <path d="M4 6h16M4 11h11M4 16h14M4 21h8" />,
  RETRY: <path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5.2h-5.2" />,
};

// The loop: wait, drop the five, run the tests, hold, lift them out again.
const STEP = 640;
const HOLD = 4200;

function useLoop(run) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!run) return;
    let t;
    let s = 0;
    const next = () => {
      setStage(s);
      const wait = s === 0 ? 900 : s <= 5 ? STEP : s === 6 ? HOLD : 1100;
      s = (s + 1) % 8;
      t = setTimeout(next, wait);
    };
    next();
    return () => clearTimeout(t);
  }, [run]);
  return stage;
}

function useCountUp(to, run) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / 1400);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, run]);
  return n;
}

// Letters rise out of a mask, one after another.
function Rise({ text, from = 0, className = "" }) {
  return (
    <span className={"hline " + className}>
      {[...text].map((c, i) => (
        <span key={i} className="hl" style={{ "--i": from + i }} aria-hidden="true">
          {c === " " ? " " : c}
        </span>
      ))}
    </span>
  );
}

function Tile({ t, i, stage }) {
  const placed = stage > i && stage < 7;
  const landing = stage === i + 1;
  return (
    <div className={"cell cell-" + AREAS[i]}>
      <span className="slot" aria-hidden="true" />
      <div
        className={"tile" + (placed ? " in" : "") + (landing ? " land" : "")}
        style={{ "--fx": t.fly[0] + "px", "--fy": t.fly[1] + "px", "--fr": t.fly[2] + "deg", "--i": i }}
      >
        <button
          className={"face face-" + t.kind}
          onClick={() => goBrowse(t.q || "", t.cat || "")}
          aria-label={t.name + ": " + t.sub}
        >
          <span className="f-top">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {ICONS[t.name]}
            </svg>
            <small className="mono">{String(i + 1).padStart(2, "0")} · {t.lang}</small>
          </span>
          <span className="f-name mono">{t.name}</span>
          <span className="f-sub">{t.sub}</span>
          <span className="f-ok mono" aria-hidden="true">
            <i /> tests pass
          </span>
        </button>
      </div>
    </div>
  );
}

function Board({ stage }) {
  const placed = Math.min(5, Math.max(0, stage > 6 ? 0 : stage));
  const done = stage === 6;
  return (
    <div className={"board" + (done ? " done" : "")}>
      <div className="board-bar">
        <span className="lights" aria-hidden="true">
          <i /> <i /> <i />
        </span>
        <span className="board-title mono">my-project / src</span>
        <span className="board-count mono">
          {done ? 5 : placed} / 5 blocks
        </span>
      </div>

      <div className="board-grid">
        {TILES.map((t, i) => (
          <Tile key={t.name} t={t} i={i} stage={stage} />
        ))}

        <div className="cell cell-y">
          <div className="yours" aria-hidden="true">
            <span className="mono y-file">main.go</span>
            <span className="mono y-note">your code, the part that is yours</span>
            <span className="y-lines">
              <i style={{ "--w": "72%" }} />
              <i style={{ "--w": "46%" }} />
              <i style={{ "--w": "60%" }} />
            </span>
          </div>
        </div>

        <div className="cell cell-t">
          <div className="term mono" aria-live="polite">
            <span className="term-line">
              <b>$</b> go test ./...
            </span>
            <span className="term-ok">
              <i aria-hidden="true">✓</i> 5 blocks · tests passing
            </span>
            <span className="term-bar" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Hero() {
  const [viewRef, inView] = useInView("0px");
  const reduced = useMedia(REDUCED);
  const stage = useLoop(inView && !reduced);
  const count = useCountUp(blocks.length, inView);
  const board = useRef(null);
  const ghost = useRef(null);

  // the board leans toward the pointer; the ghost word drifts as you scroll
  useEffect(() => {
    const move = (e) => {
      const el = board.current;
      if (!el || !matchMedia("(pointer: fine)").matches) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      const cl = (v) => Math.max(-0.9, Math.min(0.9, v));
      el.style.setProperty("--ry", (cl(x) * 9).toFixed(2) + "deg");
      el.style.setProperty("--rx", (-cl(y) * 7).toFixed(2) + "deg");
    };
    const scroll = () => {
      if (ghost.current) ghost.current.style.setProperty("--sy", window.scrollY.toFixed(0));
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll);
    };
  }, []);

  const shownStage = reduced ? 6 : stage;

  return (
    <section className="hero" id="top" ref={viewRef}>
      <div className="hero-dots" aria-hidden="true" />
      <div className="hero-ghost" ref={ghost} aria-hidden="true">
        <span>AUTH · SECURITY · RATE LIMIT · LOGS · RETRY · AUTH · SECURITY · RATE LIMIT · LOGS · RETRY ·&nbsp;</span>
      </div>

      <div className="hero-inner">
        <div className="hero-copy">
          <p className="hero-kicker mono">
            <i aria-hidden="true" /> Production-ready code blocks
          </p>

          <h1 aria-label="Blocks, already built.">
            <Rise text="Blocks," />
            <span className="hline hline-b">
              <span className="hl hl-word" style={{ "--i": 8 }} aria-hidden="true">
                already{" "}
              </span>
              <span className="hl hl-word hl-built" style={{ "--i": 10 }} aria-hidden="true">
                <i>built.</i>
                <svg className="scribble" viewBox="0 0 220 24" preserveAspectRatio="none">
                  <path d="M3 17C40 4 78 21 112 11s70-9 105-3" pathLength="1" />
                </svg>
              </span>
            </span>
          </h1>

          <p className="hero-para">
            Tested, typed code for the parts of every backend you keep rewriting. One command copies a block into your
            repo as plain source: yours to read, edit and ship. No runtime dependency, no lock-in.
          </p>

          <div className="hero-act">
            <Command text={HERO_CMD} />
            <div className="hero-cta">
              <button className="btn btn-ink" onClick={() => goBrowse()}>
                Browse all blocks <span aria-hidden="true">↗</span>
              </button>
              <button className="btn btn-line" onClick={() => scrollToId("how")}>
                How it works
              </button>
            </div>
          </div>

          <ul className="hero-stats mono">
            <li>
              <b>{count}</b> blocks
            </li>
            <li>tests in every one</li>
            <li>
              <b>0</b> runtime deps
            </li>
          </ul>
        </div>

        <div className="hero-board" ref={board}>
          <Board stage={shownStage} />
          <p className="hero-caption mono" aria-hidden="true">
            ( pick · drop · ship )
          </p>
        </div>
      </div>
    </section>
  );
}
