import { lazy, Suspense, useEffect, useRef } from "react";
import { useInView, usePointer, useRaf } from "../lib/dom.js";
import { clamp01, lerp, pinProgress, scrollToId, smooth } from "../lib/scroll.js";
import { morphAt } from "../three/morph.js";
import Boundary from "../lib/Boundary.jsx";
import "./Footer.css";

const FooterField = lazy(() => import("../three/FooterField.jsx"));

const STAGES = ["TILES", "GALAXY", "ORBIT", "EVENT HORIZON", "SPHERE"];
const RAMP = " .:-=+*#%@";

const HEADLINE = [
  ["Stop", 0.4],
  ["rewriting.", 0.4],
  ["Start", 0.42],
  ["shipping.", 1],
];

const COLUMNS = [
  { title: "Blocks", links: ["Auth", "Security", "Reliability", "Observability"], go: "blocks" },
  {
    title: "Develop",
    links: [["GitHub", "https://github.com/Aniket-Rathour/infra-blocks"], "Registry · soon", "Roadmap · soon"],
  },
  { title: "For AI", links: ["Claude plugin · soon", "VS Code · soon", "Command line · soon"], go: "ai" },
  { title: "Status", links: ["Early stage", "Building in public", "2026"] },
];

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
  const words = useRef([]);
  const reveal = useRef(null);
  const pointer = usePointer();
  const [viewRef, inView] = useInView("200px");
  const split = useRef(0.6);
  const frame = useRef(0);
  const lastStage = useRef(-1);
  const state = useRef({ p: 0, morph: 0, dark: 0 });

  // scene size for the ASCII layer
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
    const dark = smooth(0.0, 0.8, p);
    const morph = morphAt(p);
    state.current = { p, morph, dark };

    // white at the top of the footer, pitch black at the bottom
    const bg = Math.round(lerp(255, 4, dark));
    const fgv = Math.round(lerp(17, 255, smooth(0.46, 0.54, dark)));
    el.style.background = "rgb(" + bg + "," + bg + "," + Math.min(255, bg + 1) + ")";
    el.style.setProperty("--fg", "rgb(" + fgv + "," + fgv + "," + fgv + ")");
    el.style.setProperty("--fg-dim", "rgba(" + fgv + "," + fgv + "," + fgv + ",0.5)");
    el.style.setProperty("--bg", "rgb(" + bg + "," + bg + "," + Math.min(255, bg + 1) + ")");
    el.style.setProperty("--fg-line", "rgba(" + fgv + "," + fgv + "," + fgv + ",0.22)");

    el.style.setProperty("--shade", String(clamp01((p - 0.78) * 8)));

    const idx = Math.min(4, Math.round(morph));
    if (idx !== lastStage.current && labelRef.current) {
      lastStage.current = idx;
      labelRef.current.textContent = "[ 0" + (idx + 1) + " / 05 ]  " + STAGES[idx];
      if (railRef.current) {
        Array.from(railRef.current.children).forEach((c, i) => c.classList.toggle("on", i === idx));
      }
    }

    // headline, then links
    words.current.forEach((w, i) => {
      if (!w) return;
      const t = clamp01((p - 0.8 - i * 0.03) / 0.07);
      const final = HEADLINE[i][1];
      w.style.opacity = String(t * final);
      w.style.filter = t >= 1 ? "none" : "blur(" + ((1 - t) * 6).toFixed(1) + "px)";
      w.style.transform = "translateY(" + ((1 - t) * 18).toFixed(1) + "px)";
    });
    if (reveal.current) {
      const t = clamp01((p - 0.9) / 0.08);
      reveal.current.style.opacity = String(t);
      reveal.current.style.transform = "translateY(" + ((1 - t) * 24).toFixed(1) + "px)";
      reveal.current.style.pointerEvents = t > 0.5 ? "auto" : "none";
    }

    // the divider follows the pointer: points on the left, ASCII on the right
    const w = size.current.w || window.innerWidth;
    const target = pointer.current.moved ? clamp01(pointer.current.x / w) : 0.6;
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

    ctx.font = (ch - 1) + 'px "JetBrains Mono", monospace';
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
          <span>( 05 ) INFRA·BLOCKS</span>
          <span ref={labelRef}>[ 01 / 05 ] TILES</span>
        </div>

        <div className="footer-rail" ref={railRef} aria-hidden="true">
          {STAGES.map((s, i) => (
            <i key={s} className={i === 0 ? "on" : ""} />
          ))}
        </div>

        <div className="footer-content">
          <div className="footer-row-top">
            <h2 className="footer-headline">
              {HEADLINE.map(([w], i) => (
                <span key={i} ref={(el) => (words.current[i] = el)} className="fw">
                  {w}
                </span>
              ))}
            </h2>
          </div>

          <div className="footer-reveal" ref={reveal}>
            <button className="footer-cta" onClick={() => scrollToId("blocks")}>
              Browse blocks <span aria-hidden="true">↗</span>
            </button>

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

            <div className="footer-base mono">
              <span>© 2026 INFRA·BLOCKS. ALL RIGHTS RESERVED.</span>
              <span>BUILT IN PUBLIC</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
