import { lazy, Suspense, useEffect, useRef } from "react";
import { blocks, categories } from "../data/blocks.js";
import { useInView, usePointer, useRaf } from "../lib/dom.js";
import { clamp01, lerp, pinProgress, scrollToId, smooth } from "../lib/scroll.js";
import { goBrowse } from "../lib/route.js";
import { morphAt } from "../three/morph.js";
import Boundary from "../lib/Boundary.jsx";
import BlockWall from "./BlockWall.jsx";
import "./Footer.css";

const FooterField = lazy(() => import("../three/FooterField.jsx"));

const RAMP = " .:-=+*#%@";
const STAGES = ["BLOCKS", "TOOLS", "SHIP"];

const CATS = categories
  .filter((c) => c !== "All")
  .map((c) => ({ name: c, n: blocks.filter((b) => b.category === c).length }));

const TOOLS = [
  { name: "Claude plugin", what: "Searches this library and imports a block for you" },
  { name: "VS Code extension", what: "Find and insert a block without leaving the editor" },
  { name: "Command line", what: "infra add <block> from any terminal" },
];

const COLUMNS = [
  { title: "Blocks", links: ["Auth", "Security", "Reliability", "Observability"], cat: true },
  { title: "Develop", links: [["GitHub", "https://github.com/Aniket-Rathour/infra-blocks"], "Registry · soon", "Roadmap · soon"] },
  { title: "For AI", links: ["Claude plugin · soon", "VS Code · soon", "Command line · soon"], go: "ai" },
];

const win = (p, a, b, c, d) => smooth(a, b, p) * (1 - smooth(c, d, p));

export default function Footer() {
  const section = useRef(null);
  const stage = useRef(null);
  const glCanvas = useRef(null);
  const glWrap = useRef(null);
  const asciiRef = useRef(null);
  const sampleRef = useRef(null);
  const lineRef = useRef(null);
  const labelRef = useRef(null);
  const railRef = useRef(null);
  const slides = useRef([]);
  const wallRef = useRef(null);
  const pointer = usePointer();
  const [viewRef, inView] = useInView("200px");
  const split = useRef(0.64);
  const frame = useRef(0);
  const lastStage = useRef(-1);
  const landed = useRef(false);
  const state = useRef({ p: 0, morph: 0, dark: 0 });
  const size = useRef({ w: 0, h: 0, dpr: 1 });

  useEffect(() => {
    const measure = () => {
      const el = stage.current;
      if (!el) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size.current = { w: el.clientWidth, h: el.clientHeight, dpr };
      const c = asciiRef.current;
      if (c) {
        c.width = Math.round(size.current.w * dpr);
        c.height = Math.round(size.current.h * dpr);
        c.style.width = size.current.w + "px";
        c.style.height = size.current.h + "px";
      }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useRaf(() => {
    const el = stage.current;
    if (!el || !inView) return;
    const p = pinProgress(section.current);
    const dark = smooth(0.0, 0.7, p);
    const morph = morphAt(p);
    state.current = { p, morph, dark };

    // white at the top of the footer, pitch black by the end
    const bg = Math.round(lerp(255, 4, dark));
    const fgv = Math.round(lerp(17, 255, smooth(0.46, 0.54, dark)));
    const bgs = "rgb(" + bg + "," + bg + "," + Math.min(255, bg + 1) + ")";
    el.style.background = bgs;
    el.style.setProperty("--bg", bgs);
    el.style.setProperty("--fg", "rgb(" + fgv + "," + fgv + "," + fgv + ")");
    el.style.setProperty("--fg-dim", "rgba(" + fgv + "," + fgv + "," + fgv + ",0.55)");
    el.style.setProperty("--fg-line", "rgba(" + fgv + "," + fgv + "," + fgv + ",0.22)");

    // each stage has its own message, and a slide to carry it
    const o = [win(p, 0.0, 0.05, 0.2, 0.27), win(p, 0.36, 0.44, 0.54, 0.6), smooth(0.7, 0.8, p)];
    slides.current.forEach((s, i) => {
      if (!s) return;
      s.style.opacity = o[i].toFixed(3);
      s.style.transform = "translateY(" + ((1 - o[i]) * 22).toFixed(1) + "px)";
      s.style.pointerEvents = o[i] > 0.5 ? "auto" : "none";
    });

    const idx = p < 0.3 ? 0 : p < 0.64 ? 1 : 2;
    if (idx !== lastStage.current && labelRef.current) {
      lastStage.current = idx;
      labelRef.current.textContent = "[ 0" + (idx + 1) + " / 03 ]  " + STAGES[idx];
      if (railRef.current) Array.from(railRef.current.children).forEach((c, i) => c.classList.toggle("on", i === idx));
    }

    const isLanded = p > 0.9;
    if (isLanded !== landed.current && wallRef.current) {
      landed.current = isLanded;
      wallRef.current.classList.toggle("land", isLanded);
    }

    // the divider follows the pointer: points on the left, ASCII on the right
    const w = size.current.w || window.innerWidth;
    const target = pointer.current.moved ? clamp01(pointer.current.x / w) : 0.64;
    split.current += (Math.min(0.95, Math.max(0.3, target)) - split.current) * 0.08;
    const sx = split.current;
    if (glWrap.current) glWrap.current.style.clipPath = "inset(0 " + ((1 - sx) * 100).toFixed(2) + "% 0 0)";
    if (lineRef.current) lineRef.current.style.left = (sx * 100).toFixed(2) + "%";

    frame.current++;
    if (frame.current % 2 === 0) drawAscii(sx, fgv);
  });

  function drawAscii(sx, fgv) {
    const gl = glCanvas.current;
    const c = asciiRef.current;
    if (!gl || !c) return;
    const { w, h, dpr } = size.current;
    if (!w || !h) return;
    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cw = w < 700 ? 6.6 : 7.4;
    const ch = w < 700 ? 11 : 13;
    const cols = Math.ceil(w / cw);
    const rows = Math.ceil(h / ch);
    let s = sampleRef.current;
    if (!s || s.width !== cols || s.height !== rows) {
      s = document.createElement("canvas");
      s.width = cols;
      s.height = rows;
      sampleRef.current = s;
    }
    const sctx = s.getContext("2d", { willReadFrequently: true });
    sctx.imageSmoothingQuality = "high";
    sctx.clearRect(0, 0, cols, rows);
    try {
      sctx.drawImage(gl, 0, 0, cols, rows);
    } catch {
      return;
    }
    const data = sctx.getImageData(0, 0, cols, rows).data;
    ctx.font = ch - 1 + 'px "JetBrains Mono", monospace';
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgb(" + fgv + "," + fgv + "," + fgv + ")";
    const startCol = Math.floor((sx * w) / cw);
    for (let r = 0; r < rows; r++) {
      let line = "";
      for (let col = startCol; col < cols; col++) {
        const a = data[(r * cols + col) * 4 + 3] / 255;
        const v = Math.min(1, a * 3.2);
        line += v < 0.06 ? " " : RAMP[Math.min(RAMP.length - 1, Math.floor(v * (RAMP.length - 1)) + 1)];
      }
      if (line.trim()) ctx.fillText(line, startCol * cw, r * ch);
    }
  }

  return (
    <footer
      className="footer"
      id="footer"
      ref={(el) => {
        section.current = el;
        viewRef.current = el;
      }}
    >
      <div className="footer-stage" ref={stage}>
        <Boundary>
          <Suspense fallback={null}>
            <div className="footer-gl-wrap" ref={glWrap}>
              <FooterField
                sectionRef={section}
                pointer={pointer}
                state={state}
                active={inView}
                onCanvas={(c) => {
                  glCanvas.current = c;
                }}
              />
            </div>
          </Suspense>
        </Boundary>
        <canvas className="footer-ascii" ref={asciiRef} aria-hidden="true" />
        <div className="footer-line" ref={lineRef} aria-hidden="true">
          <span className="mono">ASCII ▸</span>
        </div>

        <div className="footer-hud mono" aria-hidden="true">
          <span>( 04 ) INFRA·BLOCKS</span>
          <span ref={labelRef}>[ 01 / 03 ] BLOCKS</span>
        </div>
        <div className="footer-rail" ref={railRef} aria-hidden="true">
          {STAGES.map((s, i) => (
            <i key={s} className={i === 0 ? "on" : ""} />
          ))}
        </div>

        {/* 01: the blocks */}
        <div className="f-slide f-left" ref={(el) => (slides.current[0] = el)}>
          <p className="f-eyebrow mono">01 · The blocks</p>
          <h2>
            Pick a <i>block.</i>
          </h2>
          <p className="f-copy">
            Small, tested pieces of code for the parts of a backend everyone
            ends up writing. {blocks.length} to start.
          </p>
          <ul className="f-rows">
            {CATS.map((c) => (
              <li key={c.name}>
                <button onClick={() => goBrowse("", c.name)}>
                  <span>{c.name}</span>
                  <b className="mono">{String(c.n).padStart(2, "0")}</b>
                  <i aria-hidden="true">→</i>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* 02: the tools */}
        <div className="f-slide f-left" ref={(el) => (slides.current[1] = el)}>
          <p className="f-eyebrow mono">02 · Where it runs</p>
          <h2>
            Use it where <i>you work.</i>
          </h2>
          <p className="f-copy">Your tools find the block and import it. You keep writing the part that is yours.</p>
          <ul className="f-rows">
            {TOOLS.map((t) => (
              <li key={t.name}>
                <button onClick={() => scrollToId("ai")}>
                  <span>
                    {t.name}
                    <small>{t.what}</small>
                  </span>
                  <b className="mono">soon</b>
                  <i aria-hidden="true">→</i>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* 03: ship it */}
        <div className="f-slide f-final" ref={(el) => (slides.current[2] = el)}>
          <div className="f-final-top">
            <h2>
              <span className="dim">Stop rewriting.</span>
              <br />
              Start shipping.
            </h2>
            <button className="footer-cta" onClick={() => goBrowse()}>
              Browse blocks <span aria-hidden="true">↗</span>
            </button>
          </div>

          <div className="f-final-bottom">
            <nav className="footer-cols" aria-label="Footer">
              {COLUMNS.map((col) => (
                <div key={col.title} className="fcol">
                  <h3 className="mono">{col.title}</h3>
                  <ul>
                    {col.links.map((l) => {
                      const [label, href] = Array.isArray(l) ? l : [l, null];
                      return (
                        <li key={label}>
                          {href ? (
                            <a href={href} target="_blank" rel="noreferrer">
                              {label}
                            </a>
                          ) : col.cat ? (
                            <button onClick={() => goBrowse("", label)}>{label}</button>
                          ) : col.go ? (
                            <button onClick={() => scrollToId(col.go)}>{label}</button>
                          ) : (
                            <span>{label}</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
            <div className="wall-wrap" ref={wallRef}>
              <BlockWall landed={false} />
            </div>
          </div>

          <div className="footer-base mono">
            <span>© 2026 INFRA·BLOCKS. ALL RIGHTS RESERVED.</span>
            <span>BUILT IN PUBLIC</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
