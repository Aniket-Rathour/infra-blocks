import { useRef } from "react";
import { usePointer, useRaf } from "../lib/dom.js";
import { lerp, pinProgress, smooth } from "../lib/scroll.js";
import "./Mid.css";

const SLAB_LINES = [
  "func Hash(pw string) (string, error)",
  "func Verify(pw, enc string) bool",
  "func NeedsRehash(enc string) bool",
  "",
  "type Guard struct { cfg Config }",
  "func (g *Guard) Protect(next)",
  "func (g *Guard) Issue(w, sid)",
  "",
  "func retry(fn, attempts, base)",
  "func take(cost int) bool",
  "func ClientIP(trusted) func",
  "",
  "slog.New(redact.NewHandler(h))",
];

// Shards drifting through the scene. --x/--y place them, --s is how far they
// travel with scroll, --r their resting angle, --w/--h their size.
const SHARDS = [
  { x: 8, y: 14, s: 1.2, r: -18, w: 120, h: 34 },
  { x: 74, y: 8, s: 0.8, r: 24, w: 170, h: 40 },
  { x: 62, y: 70, s: 1.5, r: -32, w: 110, h: 30 },
  { x: 22, y: 76, s: 1, r: 14, w: 150, h: 36 },
  { x: 46, y: 24, s: 0.6, r: 40, w: 70, h: 22 },
  { x: 88, y: 48, s: 1.3, r: -10, w: 130, h: 32 },
  { x: 3, y: 50, s: 0.9, r: 30, w: 90, h: 26 },
];

export default function Split() {
  const section = useRef(null);
  const stage = useRef(null);
  const dark = useRef(null);
  const slab = useRef(null);
  const pointer = usePointer();
  const tilt = useRef({ x: 0, y: 0 });

  useRaf(() => {
    const p = pinProgress(section.current);
    const e = smooth(0, 1, p);
    const top = lerp(22, 54, e);
    const bot = top - 16;
    if (dark.current) {
      dark.current.style.clipPath =
        "polygon(0 0," + top.toFixed(2) + "% 0," + bot.toFixed(2) + "% 100%,0 100%)";
    }
    if (stage.current) stage.current.style.setProperty("--p", p.toFixed(4));

    const t = tilt.current;
    t.x += (pointer.current.ny * -7 - t.x) * 0.06;
    t.y += (pointer.current.nx * 11 - t.y) * 0.06;
    if (slab.current) {
      slab.current.style.transform =
        "perspective(1100px) rotateX(" + t.x.toFixed(2) + "deg) rotateY(" + (t.y + (p - 0.5) * 18).toFixed(2) + "deg)";
    }
  });

  return (
    <section className="split" id="split" ref={section}>
      <div className="split-stage" ref={stage}>
        <div className="split-dark" ref={dark} aria-hidden="true" />

        {SHARDS.map((s, i) => (
          <span
            key={i}
            className="shard"
            aria-hidden="true"
            style={{
              "--x": s.x + "%",
              "--y": s.y + "%",
              "--s": s.s,
              "--r": s.r + "deg",
              "--w": s.w + "px",
              "--h": s.h + "px",
            }}
          />
        ))}

        <h2 className="split-word split-left">
          <span>Write</span>
          <span>it once</span>
        </h2>
        <h2 className="split-word split-right">
          <span>Ship it</span>
          <span>anywhere</span>
        </h2>

        <div className="slab-wrap">
          <div className="slab" ref={slab}>
            <div className="slab-glow" aria-hidden="true" />
            <div className="slab-code mono" aria-hidden="true">
              <div className="slab-scroll">
                {[...SLAB_LINES, ...SLAB_LINES].map((l, i) => (
                  <div key={i}>{l || " "}</div>
                ))}
              </div>
            </div>
            <span className="slab-label mono">BLOCK / 001</span>
          </div>
        </div>

        <p className="split-caption mono">( 03 ) One block, every project</p>
      </div>
    </section>
  );
}
