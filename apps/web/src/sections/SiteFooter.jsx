import { useEffect, useRef, useState } from "react";
import { enterProgress } from "../lib/scroll.js";
import { goBrowse } from "../lib/route.js";
import { scrollToId } from "../lib/scroll.js";
import { useInView, useRaf, useReveal } from "../lib/dom.js";
import "./SiteFooter.css";

const COLUMNS = [
  { title: "Blocks", links: ["Auth", "Security", "Reliability", "Observability"], cat: true },
  { title: "Develop", links: [["GitHub", "https://github.com/Aniket-Rathour/infra-blocks"], "Registry · soon", "Roadmap · soon"] },
  { title: "For AI", links: ["Claude plugin · soon", "VS Code · soon", "Command line · soon"], go: "ai" },
];

// Stage i lasts durations[i] ms, then the loop restarts.
function useStages(durations, run, restartAfter = 2800) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!run) {
      setStage(0);
      return;
    }
    let k = 0;
    let t;
    const go = () => {
      setStage(k);
      const d = durations[k];
      k++;
      if (k >= durations.length) {
        k = 0;
        t = setTimeout(go, d + restartAfter);
      } else t = setTimeout(go, d);
    };
    go();
    return () => clearTimeout(t);
  }, [durations, run, restartAfter]);
  return stage;
}

// The project as it grows: each command adds a file to the tree.
const TREE = [
  { depth: 0, name: "my-project/" },
  { depth: 1, name: "src/" },
  { depth: 2, name: "auth/" },
  { depth: 3, name: "password.go", add: 1, tint: "#b9cdff" },
  { depth: 2, name: "security/" },
  { depth: 3, name: "csrf.go", add: 2, tint: "#d3c4ff" },
  { depth: 2, name: "reliability/" },
  { depth: 3, name: "retry.ts", add: 3, tint: "#ffd9a3" },
  { depth: 2, name: "observability/" },
  { depth: 3, name: "redact.go", add: 4, tint: "#b4ebe1" },
  { depth: 1, name: "main.go" },
];

const COMMANDS = [
  ["infra add password-hashing", "wrote src/auth/password.go"],
  ["infra add csrf-protection", "wrote src/security/csrf.go"],
  ["infra add retry-backoff", "wrote src/reliability/retry.ts"],
  ["infra add log-redaction", "wrote src/observability/redact.go"],
];

const POINTS = [
  { t: "Open source", d: "The whole library, and this site, live on GitHub. Read it, fork it, send a fix.", href: "https://github.com/Aniket-Rathour/infra-blocks", cta: "GitHub" },
  { t: "On the roadmap", d: "A Claude plugin, a VS Code extension and a command line tool, so blocks come to you." },
  { t: "Tested before it lands", d: "Every block ships with tests that run on their own. Suggest one, or send your own." },
];

const START_STAGES = [900, 1500, 1500, 1500, 1500];

function StartWindow({ run }) {
  const stage = useStages(START_STAGES, run);
  return (
    <div className="start-win">
      <div className="start-bar">
        <span className="lights" aria-hidden="true">
          <i /> <i /> <i />
        </span>
        <span className="start-title mono">my-project</span>
      </div>
      <div className="start-body">
        <div className="start-tree mono" aria-label="Project files">
          <div className="start-h">EXPLORER</div>
          {TREE.map((n) => {
            const on = n.add && stage >= n.add;
            return (
              <div
                key={n.name}
                className={"tn" + (n.add ? (on ? " on" : " off") : "")}
                style={{ paddingLeft: n.depth * 16 + "px" }}
              >
                {n.add ? <i style={{ background: n.tint }} /> : null}
                {n.name}
                {on && <small>added</small>}
              </div>
            );
          })}
        </div>
        <div className="start-term mono" aria-label="Terminal">
          <div className="start-h">TERMINAL</div>
          {COMMANDS.map(([cmd, out], i) =>
            stage > i ? (
              <div key={cmd} className="ln2">
                <div className="c">$ {cmd}</div>
                <div className="o">✓ {out}</div>
              </div>
            ) : null,
          )}
          {stage >= 4 && <div className="done">4 blocks added · tests passing</div>}
          <i className="caret2" />
        </div>
      </div>
    </div>
  );
}

// The footer proper. It sits below the particle scene, on its own, so nothing
// ever lands on top of the graphic.
export default function SiteFooter() {
  const top = useReveal(0.2);
  const cols = useRef(null);
  const poster = useRef(null);
  const [startView, startIn] = useInView("-60px");
  const startHead = useReveal();
  const startStage = useReveal(0.1);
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

      <section className="start" id="start" ref={startView}>
        <div className="start-inner">
          <header className="start-head reveal" ref={startHead}>
            <div>
              <p className="eyebrow">( 05 ) Start</p>
              <h2>
                Your next project,
                <br />
                <i>already half built.</i>
              </h2>
            </div>
            <p className="start-lede">
              Pick the blocks you need and add them in one command each. Spend
              your time on the part that is yours.
            </p>
          </header>

          <div className="start-stage reveal" ref={startStage} style={{ "--d": ".1s" }}>
            <StartWindow run={startIn} />
          </div>

          <div className="start-points">
            {POINTS.map((p, i) => (
              <div key={p.t}>
                <span className="mono">{String(i + 1).padStart(2, "0")}</span>
                <h3>{p.t}</h3>
                <p>{p.d}</p>
                {p.href && (
                  <a className="mono" href={p.href} target="_blank" rel="noreferrer">
                    {p.cta} ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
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

        <div className="sf-base mono">
          <span>© 2026 INFRA·BLOCKS. ALL RIGHTS RESERVED.</span>
          <span>BUILT IN PUBLIC</span>
        </div>
      </div>
    </div>
  );
}
