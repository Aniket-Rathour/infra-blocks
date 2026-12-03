import { lazy, Suspense, useRef } from "react";
import { useInView, useRaf } from "../lib/dom.js";
import { pinProgress, scrollToId } from "../lib/scroll.js";
import { statusAt } from "../three/timeline.js";
import { goBrowse } from "../lib/route.jsx";
import Boundary from "../lib/Boundary.jsx";
import "./Hero.css";

const HeroScene = lazy(() => import("../three/HeroScene.jsx"));

// The five block types, in the same pale tints as the glass blocks on the table.
export const DOCK = [
  { name: "AUTH", tint: "#cfd3da", note: "password hashing, signing keys", go: ["", "Auth"] },
  { name: "SECURITY", tint: "#dfe6f3", note: "CSRF, CORS, client IP", go: ["", "Security"] },
  { name: "RATE LIMIT", tint: "#17181b", note: "token bucket, backoff", go: ["rate limit", ""] },
  { name: "LOGS", tint: "#e8d5ae", note: "redaction, structured logs", go: ["", "Observability"] },
  { name: "RETRY", tint: "#ffffff", note: "backoff with jitter", go: ["retry", ""] },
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
        <div className="hero-text">
          <p className="eyebrow">Production-ready code blocks</p>
          <h1>
            <span className="h-a">blocks</span>
            <span className="h-b">already built</span>
          </h1>
        </div>

        <div className="hero-foot">
          <p className="hero-para">
            Tested, typed code for the parts of every backend you keep
            rewriting. Pick a block, drop it in, ship. No install step, no lock-in.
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

        <p className="hero-side mono" aria-hidden="true">
          <span>drop</span>
          <span>it</span>
          <b>IN</b>
        </p>

        <Boundary fallback={<div className="hero-canvas" aria-hidden="true" />}>
          <Suspense fallback={<div className="hero-canvas" aria-hidden="true" />}>
            <HeroScene progress={progress} hoverRef={hover} active={inView} />
          </Suspense>
        </Boundary>

        <p className="hero-status mono" aria-live="polite">
          <b ref={statusText}>1 block on the table</b>
          <i ref={statusCount}>4 of 5 placed</i>
        </p>

        <div className="dock mac" role="group" aria-label="Block types">
          {DOCK.map((d, i) => (
            <button
              key={d.name}
              className="dock-item"
              onMouseEnter={() => (hover.current = i)}
              onMouseLeave={() => (hover.current = -1)}
              onFocus={() => (hover.current = i)}
              onBlur={() => (hover.current = -1)}
              onClick={() => goBrowse(...d.go)}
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
    </section>
  );
}
