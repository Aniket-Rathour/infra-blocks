import { lazy, Suspense, useRef } from "react";
import { useInView, useRaf } from "../lib/dom.js";
import { pinProgress, scrollToId } from "../lib/scroll.js";
import { statusAt } from "../three/timeline.js";
import { goBrowse } from "../lib/route.js";
import Boundary from "../lib/Boundary.jsx";
import "./Hero.css";

const HeroScene = lazy(() => import("../three/HeroScene.jsx"));

export const DOCK = [
  { name: "AUTH", color: "#fcfcfa", ink: "#111214", note: "password hashing, signing keys" },
  { name: "SECURITY", color: "#0c0c0e", ink: "#f4f4f1", note: "CSRF, CORS, client IP" },
  { name: "RATE LIMIT", color: "linear-gradient(135deg,#f3f5f8,#b9bec6)", ink: "#111214", note: "token bucket, backoff" },
  { name: "LOGS", color: "linear-gradient(135deg,#5a5e64,#2f3236)", ink: "#f4f4f1", note: "redaction, structured logs" },
  { name: "RETRY", color: "#eef0f1", ink: "#111214", note: "backoff with jitter" },
];

export default function Hero() {
  const [viewRef, inView] = useInView("100px");
  const section = useRef(null);
  const progress = useRef(0);
  const hover = useRef(-1);
  const statusText = useRef(null);
  const statusCount = useRef(null);
  const hint = useRef(null);
  const last = useRef("");

  useRaf(() => {
    const p = pinProgress(section.current);
    progress.current = p;
    const s = statusAt(p);
    const key = s.text + s.placed;
    if (key !== last.current) {
      last.current = key;
      if (statusText.current) statusText.current.textContent = s.text;
      if (statusCount.current) statusCount.current.textContent = s.placed + " of 5 in project";
    }
    if (hint.current) hint.current.style.opacity = String(Math.max(0, 1 - p * 14));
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
        <Boundary fallback={<div className="hero-canvas hero-fallback" aria-hidden="true" />}>
          <Suspense fallback={<div className="hero-canvas hero-fallback" aria-hidden="true" />}>
            <HeroScene progress={progress} hoverRef={hover} active={inView} />
          </Suspense>
        </Boundary>

        <div className="hero-vignette" aria-hidden="true" />

        <div className="hero-copy">
          <div className="hud-row mono" aria-hidden="true">
            <span>( 001 )</span>
            <span>production-ready code blocks</span>
            <span>v0.1 · 2026</span>
          </div>
          <h1 className="wordmark" aria-label="Blocks">
            <span aria-hidden="true">BLOCKS</span>
          </h1>
          <p className="hero-sub">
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

        <div className="status mac" aria-live="polite">
          <span className="status-dot" aria-hidden="true" />
          <span className="status-text" ref={statusText}>
            1 block on the table
          </span>
          <span className="status-count mono" ref={statusCount}>
            4 of 5 in project
          </span>
        </div>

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
              <span className="dock-icon" style={{ background: d.color, color: d.ink }}>
                {d.name[0]}
              </span>
            </button>
          ))}
        </div>

        <div className="scrollhint mac mono" ref={hint}>
          Scroll to build <span aria-hidden="true">↓</span>
        </div>
      </div>
    </section>
  );
}
