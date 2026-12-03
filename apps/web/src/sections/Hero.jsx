import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useInView, usePointer } from "../lib/dom.js";
import { scrollToId } from "../lib/scroll.js";
import Boundary from "../lib/Boundary.jsx";
import "./Hero.css";

const HeroScene = lazy(() => import("../three/HeroScene.jsx"));

const SECTIONS = ["Auth", "Security", "Reliability", "Observability"];

function StaticWord() {
  return (
    <div className="hero-canvas hero-fallback" aria-hidden="true">
      <span>BLOCKS</span>
    </div>
  );
}

function Dotted({ children, className = "" }) {
  return (
    <span className={"dotted " + className}>
      <i /> <i /> <i /> <i />
      {children}
    </span>
  );
}

export default function Hero() {
  const pointer = usePointer();
  const [viewRef, inView] = useInView();
  const [active, setActive] = useState(1);
  const chipRef = useRef(null);
  const last = useRef(0);

  // The little glass counter follows the morph cycle.
  const onMorph = (t) => {
    if (t - last.current < 0.12 || !chipRef.current) return;
    last.current = t;
    const v = Math.floor(((t % 24) / 24) * 100);
    chipRef.current.textContent = String(v).padStart(2, "0");
  };

  useEffect(() => {
    const id = setInterval(() => setActive((a) => (a + 1) % SECTIONS.length), 3200);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="hero" id="top" ref={viewRef}>
      <Boundary fallback={<StaticWord />}>
        <Suspense fallback={<div className="hero-canvas hero-fallback" />}>
          <HeroScene pointer={pointer} onMorph={onMorph} active={inView} />
        </Suspense>
      </Boundary>

      <div className="hero-hud">
        <header className="hud-top">
          <a className="hud-brand" href="#top" onClick={(e) => (e.preventDefault(), scrollToId("top"))}>
            <span className="brand-mark" aria-hidden="true">
              <i /> <i /> <i /> <i />
            </span>
            <span className="brand-name">infra<b>·</b>blocks</span>
          </a>

          <div className="hud-center" aria-hidden="true">
            <span className="hud-title">BLOCKS</span>
            <span className="hud-sub mono">v0.1 · 2026</span>
            <span className="hud-star">★</span>
          </div>

          <nav className="hud-icons" aria-label="Links">
            <a href="https://github.com/Aniket-Rathour/infra-blocks" target="_blank" rel="noreferrer" aria-label="GitHub">
              <Dotted>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                  <path d="M12 2a10 10 0 0 0-3.16 19.5c.5.1.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.46-1.16-1.11-1.47-1.11-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.9.83.1-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.1.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.3 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z" />
                </svg>
              </Dotted>
            </a>
            <button onClick={() => scrollToId("blocks")} aria-label="Find a block">
              <Dotted>
                <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <circle cx="9" cy="9" r="5.5" />
                  <path d="m13.5 13.5 4 4" strokeLinecap="round" />
                </svg>
              </Dotted>
            </button>
            <button onClick={() => scrollToId("ai")} aria-label="For AI">
              <Dotted>
                <span className="mono">AI</span>
              </Dotted>
            </button>
          </nav>
        </header>

        <aside className="hud-left" aria-hidden="true">
          <span className="mono">001</span>
          <Dotted className="hud-burger">
            <svg viewBox="0 0 20 14" width="16" height="12" fill="currentColor">
              <rect y="0" width="20" height="2" />
              <rect y="6" width="20" height="2" />
              <rect y="12" width="20" height="2" />
            </svg>
          </Dotted>
          <span className="mono">002</span>
        </aside>

        <ul className="hud-list" aria-label="Browse by category">
          {SECTIONS.map((s, i) => (
            <li key={s}>
              <button
                className={i === active ? "on" : ""}
                onMouseEnter={() => setActive(i)}
                onClick={() => scrollToId("blocks")}
              >
                {s}
                {i === active && <span className="marker" aria-hidden="true">◂</span>}
              </button>
            </li>
          ))}
        </ul>

        <div className="hud-chip glass" aria-hidden="true">
          <span ref={chipRef}>05</span>
          <small>%</small>
        </div>

        <article className="hud-card">
          <div className="card-thumb glass" aria-hidden="true">
            <svg viewBox="0 0 40 40" width="100%" height="100%">
              <rect x="6" y="9" width="28" height="3" rx="1.5" fill="currentColor" opacity=".8" />
              <rect x="6" y="17" width="20" height="3" rx="1.5" fill="currentColor" opacity=".5" />
              <rect x="6" y="25" width="24" height="3" rx="1.5" fill="currentColor" opacity=".65" />
            </svg>
          </div>
          <div className="card-body">
            <span className="card-tag mono">PASSWORD HASHING</span>
            <span className="card-role mono">BLOCK OF THE DAY</span>
            <p>
              Argon2id in one self-describing string, so you can raise the cost
              later and old hashes keep working.
            </p>
            <span className="card-dashes" aria-hidden="true">· · ·</span>
          </div>
        </article>

        <button className="hud-scroll" onClick={() => scrollToId("manifesto")}>
          <span className="mouse" aria-hidden="true">
            <i />
          </span>
          <span className="mono">SCROLL DOWN</span>
        </button>

        <button className="hud-watch glass" onClick={() => scrollToId("blocks")}>
          <span className="watch-label mono">TRY IT</span>
          <span className="watch-thumb" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </button>
      </div>
    </section>
  );
}
