import { lazy, Suspense, useRef } from "react";
import { useInView, useRaf } from "../lib/dom.js";
import { pinProgress, scrollToId } from "../lib/scroll.js";
import { statusAt } from "../three/timeline.js";
import { goBrowse } from "../lib/route.js";
import Boundary from "../lib/Boundary.jsx";
import "./Hero.css";

const HeroScene = lazy(() => import("../three/HeroScene.jsx"));

// The five block types, in the same pale tints as the glass blocks on the table.
export const DOCK = [
  { name: "AUTH", tint: "#b9cdff", note: "password hashing, signing keys" },
  { name: "SECURITY", tint: "#d3c4ff", note: "CSRF, CORS, client IP" },
  { name: "RATE LIMIT", tint: "#ffd9a3", note: "token bucket, backoff" },
  { name: "LOGS", tint: "#b4ebe1", note: "redaction, structured logs" },
  { name: "RETRY", tint: "#ffc2d4", note: "backoff with jitter" },
];

export default function Hero() {
  const [viewRef, inView] = useInView("100px");
  const section = useRef(null);
  const progress = useRef(0);
  const hover = useRef(-1);
  const statusText = useRef(null);
  const statusCount = useRef(null);
  const last = useRef("");

  useRaf(() => {
    const p = pinProgress(section.current);
    progress.current = p;
    const s = statusAt(p);
    const key = s.text + s.placed;
    if (key !== last.current) {
      last.current = key;
      if (statusText.current) statusText.current.textContent = s.text;
      if (statusCount.current) statusCount.current.textContent = s.placed + " of 5 placed";
    }
  });

  return (
    <section
      className="hero"
      id="top"
      ref={(el) => {
        section.current = el;
        viewRef.current = el;
      }}
    >
      <div className="hero-stage">
        <div className="hero-glow hero-glow-a" aria-hidden="true" />
        <div className="hero-glow hero-glow-b" aria-hidden="true" />

        <header className="hero-head">
          <div>
            <p className="eyebrow">Production-ready code blocks</p>
            <h1>
              Build with blocks
              <br />
              that are <i>already built.</i>
            </h1>
          </div>
          <div className="hero-side">
            <p>
              Tested, typed code for the parts of every backend you keep
              rewriting. Pick a block, drop it in, ship.
            </p>
            <div className="hero-cta">
              <button className="btn btn-ink" onClick={() => goBrowse()}>
                Browse blocks <span aria-hidden="true">↗</span>
              </button>
              <button className="btn btn-line" onClick={() => scrollToId("how")}>
                How it works
              </button>
            </div>
          </div>
        </header>

        <div className="hero-win mac win">
          <div className="win-bar">
            <span className="lights" aria-hidden="true">
              <i /> <i /> <i />
            </span>
            <span className="hero-bar-title">project</span>
            <span className="hero-status mono" aria-live="polite">
              <b ref={statusText}>1 block on the table</b>
              <i ref={statusCount}>4 of 5 placed</i>
            </span>
          </div>

          <div className="hero-view">
            <Boundary fallback={<div className="hero-canvas hero-fallback" aria-hidden="true" />}>
              <Suspense fallback={<div className="hero-canvas hero-fallback" aria-hidden="true" />}>
                <HeroScene progress={progress} hoverRef={hover} active={inView} />
              </Suspense>
            </Boundary>

            <div className="dock mac" role="group" aria-label="Block types">
              {DOCK.map((d, i) => (
                <button
                  key={d.name}
                  className="dock-item"
                  onMouseEnter={() => (hover.current = i)}
                  onMouseLeave={() => (hover.current = -1)}
                  onFocus={() => (hover.current = i)}
                  onBlur={() => (hover.current = -1)}
                  onClick={() => goBrowse("")}
                  aria-label={d.name + ": " + d.note}
                >
                  <span className="dock-tip mac">
                    <b>{d.name}</b>
                    <small>{d.note}</small>
                  </span>
                  <span className="dock-icon" style={{ "--t": d.tint }}>
                    <i />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
