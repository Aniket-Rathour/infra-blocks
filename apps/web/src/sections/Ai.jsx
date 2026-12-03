import { useReveal } from "../lib/dom.js";
import "./Mid.css";

const LINES = [
  { t: "$ infra search \"rate limit\"", c: "cmd" },
  { t: "  2 blocks found", c: "dim" },
  { t: "$ infra add token-bucket", c: "cmd" },
  { t: "  ✓ fetched token-bucket", c: "ok" },
  { t: "  ✓ wrote token-bucket.ts", c: "ok" },
  { t: "  ✓ tests passing", c: "ok" },
];

export default function Ai() {
  const a = useReveal();
  const b = useReveal();
  return (
    <section className="ai" id="ai">
      <div className="ai-glow" aria-hidden="true" />
      <div className="ai-inner">
        <div className="ai-left reveal" ref={a}>
          <p className="eyebrow">( 04 ) For your AI</p>
          <h2 className="ai-title">
            <span>Where AI</span>
            <span>merges</span>
            <span className="it">with</span>
            <span className="ind">// your code</span>
          </h2>
          <p className="ai-copy">
            A Claude plugin and a VS Code extension are on the way. Ask for a
            rate limiter and your assistant finds the block here, then imports
            it straight into your project.
          </p>
          <ul className="ai-links mono">
            <li>
              <span>Claude plugin</span>
              <i>soon ↗</i>
            </li>
            <li>
              <span>VS Code extension</span>
              <i>soon ↗</i>
            </li>
            <li>
              <span>Command line</span>
              <i>soon ↗</i>
            </li>
          </ul>
          <a className="btn btn-line" href="https://github.com/Aniket-Rathour/infra-blocks" target="_blank" rel="noreferrer">
            Follow the build <span aria-hidden="true">↗</span>
          </a>
        </div>

        <div className="ai-right reveal" ref={b} style={{ "--d": ".15s" }}>
          <div className="ai-meta mono">
            <span>[ v0.1b ]</span>
            <span>( A )</span>
            <span>001 / 004</span>
          </div>
          <div className="term glass">
            <div className="term-head mono">
              <i /> <i /> <i />
              <span>terminal · infra</span>
            </div>
            <div className="term-body mono" aria-label="Example terminal session">
              {LINES.map((l, i) => (
                <div key={i} className={"tl " + l.c} style={{ "--i": i }}>
                  {l.t}
                </div>
              ))}
              <span className="caret" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
