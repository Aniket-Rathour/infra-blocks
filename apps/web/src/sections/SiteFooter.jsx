import { useRef } from "react";
import { enterProgress } from "../lib/scroll.js";
import { goBrowse } from "../lib/route.js";
import { scrollToId } from "../lib/scroll.js";
import { useRaf, useReveal } from "../lib/dom.js";
import BlockWall from "./BlockWall.jsx";
import "./SiteFooter.css";

const COLUMNS = [
  { title: "Blocks", links: ["Auth", "Security", "Reliability", "Observability"], cat: true },
  { title: "Develop", links: [["GitHub", "https://github.com/Aniket-Rathour/infra-blocks"], "Registry · soon", "Roadmap · soon"] },
  { title: "For AI", links: ["Claude plugin · soon", "VS Code · soon", "Command line · soon"], go: "ai" },
];

// The footer proper. It sits below the particle scene, on its own, so nothing
// ever lands on top of the graphic.
export default function SiteFooter() {
  const wall = useReveal(0.3);
  const top = useReveal(0.2);
  const cols = useRef(null);
  const poster = useRef(null);
  const word = useRef(null);
  const statue = useRef(null);
  const mist = useRef(null);

  // the figure, the lettering and the mist drift at different speeds
  useRaf(() => {
    const p = enterProgress(poster.current);
    if (word.current) word.current.style.transform = "translate3d(0," + ((0.5 - p) * 70).toFixed(1) + "px,0)";
    if (statue.current) statue.current.style.transform = "translate3d(0," + ((0.5 - p) * -50).toFixed(1) + "px,0)";
    if (mist.current) mist.current.style.transform = "translate3d(" + ((p - 0.5) * 60).toFixed(1) + "px,0,0)";
  });

  return (
    <div className="site-footer">
      <section className="poster" ref={poster} aria-label="Proven code for every backend">
        <p className="poster-word" ref={word} aria-hidden="true">
          BLOCKS
        </p>
        <div className="poster-mist" ref={mist} aria-hidden="true" />
        <figure className="poster-statue" ref={statue} aria-hidden="true">
          <img src="/images/victory.jpg" alt="" draggable="false" />
        </figure>
        <div className="poster-vignette" aria-hidden="true" />

        <div className="poster-copy">
          <p className="mono poster-eyebrow">The library</p>
          <h2>
            Proven code for the parts of <i>every backend.</i>
          </h2>
          <p className="poster-para">
            Auth, security, rate limits, logs. Written once, tested hard, and
            ready to copy. Take what you need and leave the rest.
          </p>
          <div className="poster-cta">
            <button className="poster-btn" onClick={() => goBrowse()}>
              Browse blocks <span aria-hidden="true">↗</span>
            </button>
            <button className="poster-link" onClick={() => scrollToId("how")}>
              How it works <span aria-hidden="true">↗</span>
            </button>
          </div>
        </div>

        <p className="poster-side mono" aria-hidden="true">
          Scroll to explore
        </p>
        <p className="poster-index mono" aria-hidden="true">
          <b>01</b>
          <i />
          <span>05</span>
        </p>
        <p className="poster-credit mono">Winged Victory of Samothrace · Louvre · photo Wilfredor, CC0</p>
      </section>

      <div className="sf-inner">
        <div className="sf-top reveal" ref={top}>
          <nav className="sf-cols" ref={cols} aria-label="Footer">
            {COLUMNS.map((col) => (
              <div key={col.title} className="sf-col">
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
        </div>

        <div className="sf-wall reveal" ref={wall}>
          <BlockWall />
        </div>

        <div className="sf-base mono">
          <span>© 2026 INFRA·BLOCKS. ALL RIGHTS RESERVED.</span>
          <span>BUILT IN PUBLIC</span>
        </div>
      </div>
    </div>
  );
}
