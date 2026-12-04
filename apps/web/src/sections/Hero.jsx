import { lazy, Suspense, useRef } from "react";
import { useInView, useMedia, useRaf } from "../lib/dom.js";
import { pinProgress, scrollToId } from "../lib/scroll.js";
import { statusAt } from "../three/timeline.js";
import { goBrowse } from "../lib/route.jsx";
import Boundary from "../lib/Boundary.jsx";
import { Command } from "../components/Page.jsx";
import "./Hero.css";

const HeroScene = lazy(() => import("../three/HeroScene.jsx"));

// The five block types, each swatch in the same material as its block on the table.
export const DOCK = [
  { name: "AUTH", kind: "stone", note: "password hashing, signing keys", go: ["", "Auth"] },
  { name: "SECURITY", kind: "glass", note: "CSRF, CORS, client IP", go: ["", "Security"] },
  { name: "RATE LIMIT", kind: "news", note: "token bucket, backoff", go: ["rate limit", ""] },
  { name: "LOGS", kind: "chart", note: "redaction, structured logs", go: ["", "Observability"] },
  { name: "RETRY", kind: "crumpled", note: "backoff with jitter", go: ["retry", ""] },
];

function Headline() {
  return (
    <h1>
      <span className="h-a">Blocks,</span>
      <span className="h-b">
        already <i>built.</i>
      </span>
    </h1>
  );
}

// On a phone, or for people who asked for less motion, the hero is just type:
// no table, no hand, no scroll choreography.
const PHONE = "(max-width: 760px), (prefers-reduced-motion: reduce)";

const HERO_CMD = "npx infra-blocks add retry-backoff";

// What the command leaves in your repo: plain code you call like any function.
function Peek() {
  return (
    <pre className="hero-peek mono" aria-label="What you write after adding a block">
      <span className="c">{"// blocks/retry-backoff: yours now, no runtime dependency"}</span>
      {"\n"}
      <span className="k">import</span> {"{ retry }"} <span className="k">from</span> <span className="s">"./blocks"</span>;{"\n\n"}
      <span className="k">const</span> user = <span className="k">await</span> retry(() =&gt; api.getUser(id), {"{ attempts: 5 }"});
    </pre>
  );
}

function StaticHero() {
  return (
    <section className="hero hero-static" id="top">
      <p className="hero-kicker mono">
        <i aria-hidden="true" /> Production-ready code blocks
      </p>
      <Headline />
      <p className="hero-para">
        Tested, typed code for the parts of every backend you keep rewriting. One command copies a block into your
        repo as plain source: yours to read, edit and ship. No runtime dependency, no lock-in.
      </p>
      <Command text={HERO_CMD} />
      <Peek />
      <div className="hero-cta">
        <button className="btn btn-ink" onClick={() => goBrowse()}>
          Browse all blocks <span aria-hidden="true">↗</span>
        </button>
        <button className="btn btn-line" onClick={() => scrollToId("how")}>
          How it works
        </button>
      </div>
      <p className="hero-static-foot mono" aria-hidden="true">
        <span>( pick · drop · ship )</span>
        <span>plain source, no runtime dep</span>
      </p>
    </section>
  );
}

export default function Hero() {
  const phone = useMedia(PHONE);
  return phone ? <StaticHero /> : <StageHero />;
}

function StageHero() {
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
      if (statusCount.current) statusCount.current.textContent = s.placed + " of 5 dropped into your repo";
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
          <p className="hero-kicker mono">
            <i aria-hidden="true" /> Production-ready code blocks
          </p>
          <Headline />
        </div>

        <div className="hero-foot">
          <p className="hero-para">
            Tested, typed code for the parts of every backend you keep
            rewriting. One command copies it into your repo as plain source. No runtime dependency, no lock-in.
          </p>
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

        <div className="hero-side" aria-hidden="true">
          <span className="hs-k mono">( pick · drop · ship )</span>
          <p className="hs-big">
            <span>Drop it</span>
            <span className="hs-in">
              <svg className="hs-star" viewBox="0 0 24 24">
                <path d="M12 0C12.9 7.6 16.4 11.1 24 12 16.4 12.9 12.9 16.4 12 24 11.1 16.4 7.6 12.9 0 12 7.6 11.1 11.1 7.6 12 0Z" />
              </svg>
              <i>in.</i>
            </span>
          </p>
          <span className="hs-note mono">
            one command
            <br />
            plain source
          </span>
        </div>

        <Boundary fallback={<div className="hero-canvas" aria-hidden="true" />}>
          <Suspense fallback={<div className="hero-canvas" aria-hidden="true" />}>
            <HeroScene progress={progress} hoverRef={hover} active={inView} />
          </Suspense>
        </Boundary>

        <div className="hero-grain" aria-hidden="true" />

        <p className="hero-status mono" aria-hidden="true">
          <b ref={statusText}>1 block on the table</b>
          <i ref={statusCount}>4 of 5 dropped into your repo</i>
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
              <span className="dock-icon">
                <i data-k={d.kind} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
