import { lazy, Suspense, useRef } from "react";
import { useInView, useRaf } from "../lib/dom.js";
import { pinProgress, scrollToId } from "../lib/scroll.js";
import { statusAt } from "../three/timeline.js";
import { goBrowse } from "../lib/route.js";
import Boundary from "../lib/Boundary.jsx";
import "./Hero.css";

const HeroScene = lazy(() => import("../three/HeroScene.jsx"));

// The five block types, in the same jewel tones as the glass blocks on the table.
export const DOCK = [
  { name: "AUTH", tint: "#b9cdff", note: "password hashing, signing keys" },
  { name: "SECURITY", tint: "#d3c4ff", note: "CSRF, CORS, client IP" },
  { name: "RATE LIMIT", tint: "#ffd9a3", note: "token bucket, backoff" },
  { name: "LOGS", tint: "#b4ebe1", note: "redaction, structured logs" },
  { name: "RETRY", tint: "#ffc2d4", note: "backoff with jitter" },
];

function Art() {
  return (
    <div className="hero-art" aria-hidden="true">
      <svg className="dial" viewBox="-500 -500 1000 1000">
        <g fill="none" stroke="#111214">
          <circle r="250" strokeWidth="1" opacity="0.22" />
          <circle r="330" strokeWidth="1" strokeDasharray="2 10" opacity="0.4" className="spin-a" />
          <circle r="410" strokeWidth="1.2" strokeDasharray="1 4" opacity="0.3" className="spin-b" />
          <circle r="470" strokeWidth="0.8" opacity="0.16" />
          <path d="M-500 0H-440M440 0H500M0 -500V-440M0 440V500" opacity="0.5" />
        </g>
      </svg>
      <span className="reg reg-1">+</span>
      <span className="reg reg-2">+</span>
      <span className="reg reg-3">+</span>
    </div>
  );
}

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

        <Art />

        <figure className="hero-statue" aria-hidden="true">
          <img src="/images/psyche.jpg" alt="" draggable="false" />
          <figcaption className="mono">Canova · Psyche Revived by Cupid&rsquo;s Kiss · Louvre</figcaption>
        </figure>
        <div className="hero-grain" aria-hidden="true" />
        <p className="hero-vertical mono" aria-hidden="true">
          Blocks · Vol. 01 · 2026
        </p>

        <div className="hero-copy">
          <p className="eyebrow">Production-ready code blocks</p>
          <h1 className="wordmark" aria-label="Blocks">
            <span aria-hidden="true">blocks.</span>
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

        <div className="floaters" aria-hidden="true">
          <span className="fl mac fl-1">
            <i /> tests passing
          </span>
          <span className="fl mac fl-2">
            <i /> Go · TypeScript
          </span>
          <span className="fl mac fl-3">
            <i /> no hidden deps
          </span>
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
              <span className="dock-icon" style={{ "--t": d.tint }}>
                <i />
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
