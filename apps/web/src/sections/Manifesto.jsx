import { Fragment, useRef } from "react";
import { useRaf } from "../lib/dom.js";
import { clamp01, pinProgress } from "../lib/scroll.js";
import { blocks, categories } from "../data/blocks.js";
import "./Mid.css";

// [word, style]: 0 plain, 1 serif italic
const WORDS = [
  ["Production", 0], ["code", 0], ["is", 0], ["boring", 1], ["on", 0], ["purpose.", 0],
  ["We", 0], ["write", 0], ["it", 0], ["once,", 1], ["test", 0], ["it", 0], ["hard,", 0],
  ["and", 0], ["hand", 0], ["it", 0], ["to", 0], ["you", 0], ["in", 0], ["a", 0],
  ["single", 1], ["click.", 1],
];

export default function Manifesto() {
  const section = useRef(null);
  const words = useRef([]);
  const stats = useRef(null);

  useRaf(() => {
    const p = pinProgress(section.current);
    const n = WORDS.length;
    words.current.forEach((el, i) => {
      if (!el) return;
      const t = clamp01(p * 1.25 * (n + 4) - i - 2);
      el.style.opacity = String(0.12 + 0.88 * t);
      el.style.filter = t >= 1 ? "none" : "blur(" + ((1 - t) * 4).toFixed(2) + "px)";
      el.style.transform = "translateY(" + ((1 - t) * 14).toFixed(2) + "px)";
    });
    if (stats.current) stats.current.style.opacity = String(clamp01((p - 0.72) * 4));
  });

  return (
    <section className="manifesto" id="manifesto" ref={section}>
      <div className="manifesto-stage">
        <div className="breathe breathe-a" aria-hidden="true" />
        <div className="breathe breathe-b" aria-hidden="true" />

        <div className="manifesto-inner">
          <p className="eyebrow">( 01 ) What we do</p>
          <p className="statement">
            {WORDS.map(([w, s], i) => (
              <Fragment key={i}>
                <span ref={(el) => (words.current[i] = el)} className={"w" + (s ? " serif" : "")}>
                  {w}
                </span>{" "}
              </Fragment>
            ))}
          </p>
          <div className="manifesto-stats mono" ref={stats}>
            <span>
              <b>{String(blocks.length).padStart(2, "0")}</b> blocks to start
            </span>
            <span>
              <b>{String(categories.length - 1).padStart(2, "0")}</b> categories
            </span>
            <span>
              <b>01</b> click to copy
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
