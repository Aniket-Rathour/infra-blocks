import { useEffect, useState } from "react";
import { useRaf } from "../lib/dom.js";
import { pinProgress } from "../lib/scroll.js";
import { go, goHome, Link } from "../lib/route.jsx";
import { useStore } from "../lib/store.js";
import { openPalette } from "../components/Palette.jsx";
import StarRepo from "../components/StarRepo.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import "./Nav.css";

const LINKS = [
  { to: "/browse", label: "Blocks", match: ["browse", "blocks", "saved"] },
  { to: "/stacks", label: "Stacks", match: ["stacks"] },
  { to: "/docs", label: "Docs", match: ["docs"] },
  { to: "/tools", label: "Integrations", match: ["tools"] },
  { to: "/roadmap", label: "Roadmap", match: ["roadmap", "changelog", "submit"] },
];

const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "·";

// Floating menu bar in the same translucent glass as everything else.
export default function Nav({ page }) {
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState(false);
  const saved = useStore((s) => s.saved.length);
  const user = useStore((s) => s.user);

  // close the mobile menu whenever the page changes
  useEffect(() => setOpen(false), [page]);

  useRaf(() => {
    let d = false;
    const f = document.getElementById("footer");
    if (f) d = f.getBoundingClientRect().bottom < 60 || pinProgress(f) > 0.38;
    const sf = document.querySelector(".site-footer");
    if (sf && sf.getBoundingClientRect().top < 40) d = true;
    setDark((v) => (v === d ? v : d));
  });

  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  return (
    <header className={"nav mac" + (dark ? " nav-dark" : "") + (open ? " nav-open" : "")}>
      <a
        className="nav-brand"
        href="#/"
        onClick={(e) => {
          e.preventDefault();
          goHome();
        }}
        aria-label="infra-blocks home"
      >
        <span className="brand-mark" aria-hidden="true">
          <i /> <i /> <i /> <i />
        </span>
        <span>
          infra<b>·</b>blocks
        </span>
      </a>

      <nav className="nav-links" aria-label="Primary">
        {LINKS.map((l) => (
          <Link key={l.to} to={l.to} className={l.match.includes(page) ? "on" : ""} aria-current={l.match.includes(page) ? "page" : undefined}>
            {l.label}
          </Link>
        ))}
      </nav>

      <div className="nav-right">
        <StarRepo />
        <ThemeToggle />
        <button className="nav-search" onClick={openPalette} aria-label="Search blocks and pages">
          <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13.5 13.5 4 4" strokeLinecap="round" />
          </svg>
          <span>Search</span>
          <kbd className="mono">{mac ? "⌘K" : "Ctrl K"}</kbd>
        </button>

        <Link to="/saved" className={"nav-icon" + (page === "saved" ? " on" : "")} aria-label={"Saved blocks: " + saved}>
          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" strokeLinejoin="round" />
          </svg>
          {saved > 0 && <b className="nav-badge mono">{saved}</b>}
        </Link>

        {user ? (
          <Link to="/account" className="nav-avatar" aria-label={"Account: " + user.name}>
            {initials(user.name)}
          </Link>
        ) : (
          <button className="nav-cta" onClick={() => go("/login")}>
            Sign in
          </button>
        )}

        <button className="nav-burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <i />
          <i />
        </button>
      </div>

      {open && (
        <div className="nav-sheet">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to}>
              {l.label}
              <span aria-hidden="true">↗</span>
            </Link>
          ))}
          <Link to="/saved">
            Saved{saved ? " (" + saved + ")" : ""}
            <span aria-hidden="true">↗</span>
          </Link>
          <Link to="/submit">
            Submit a block
            <span aria-hidden="true">↗</span>
          </Link>
          <Link to="/about">
            About
            <span aria-hidden="true">↗</span>
          </Link>
          <ThemeToggle wide />
          <StarRepo wide />
        </div>
      )}
    </header>
  );
}
