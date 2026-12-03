import { useState } from "react";
import { useRaf } from "../lib/dom.js";
import { pinProgress } from "../lib/scroll.js";
import { goBrowse, goHome } from "../lib/route.js";
import { scrollToId } from "../lib/scroll.js";
import "./Nav.css";

// Floating menu bar in the same translucent glass as everything else.
export default function Nav({ page }) {
  const go = (id) => (e) => {
    e.preventDefault();
    if (page === "browse") goHome(id);
    else scrollToId(id);
  };
  const [dark, setDark] = useState(false);
  useRaf(() => {
    const f = document.getElementById("footer");
    const d = !!f && (f.getBoundingClientRect().bottom < 60 || pinProgress(f) > 0.38);
    setDark((v) => (v === d ? v : d));
  });
  return (
    <header className={"nav mac" + (dark ? " nav-dark" : "")}>
      <a className="nav-brand" href="#top" onClick={go("top")} aria-label="infra-blocks home">
        <span className="brand-mark" aria-hidden="true">
          <i /> <i /> <i /> <i />
        </span>
        <span>infra<b>·</b>blocks</span>
      </a>
      <nav className="nav-links" aria-label="Primary">
        <a href="#featured" onClick={go("featured")}>
          Blocks
        </a>
        <a href="#how" onClick={go("how")}>
          How it works
        </a>
        <a href="#ai" onClick={go("ai")}>
          For AI
        </a>
      </nav>
      <div className="nav-right">
        <a
          className="nav-gh"
          href="https://github.com/Aniket-Rathour/infra-blocks"
          target="_blank"
          rel="noreferrer"
          aria-label="GitHub"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d="M12 2a10 10 0 0 0-3.16 19.5c.5.1.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.46-1.16-1.11-1.47-1.11-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.9.83.1-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.1.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.3 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z" />
          </svg>
        </a>
        <button className="nav-cta" onClick={() => goBrowse()}>
          Browse
        </button>
      </div>
    </header>
  );
}
