import { useEffect, useMemo, useRef, useState } from "react";
import { useBlocks } from "../lib/store.js";
import { DOCS } from "../data/docs.jsx";
import { go } from "../lib/route.jsx";
import { lockScroll } from "../lib/scroll.js";
import "./Palette.css";

// A command palette: ⌘K (or Ctrl K, or "/") anywhere opens it. Search blocks,
// pages and docs, move with the arrow keys, Enter to go.

const listeners = new Set();
export const openPalette = () => listeners.forEach((l) => l(true));

const PAGES = [
  { label: "Home", to: "/", hint: "Landing page" },
  { label: "Browse all blocks", to: "/browse", hint: "Search and filter" },
  { label: "Saved blocks", to: "/saved", hint: "Your starred blocks" },
  { label: "Docs", to: "/docs", hint: "Guides and reference" },
  { label: "For AI: Claude, VS Code, CLI", to: "/tools", hint: "Integrations" },
  { label: "Roadmap", to: "/roadmap", hint: "What is coming next" },
  { label: "Changelog", to: "/changelog", hint: "What changed" },
  { label: "Submit a block", to: "/submit", hint: "Propose new code" },
  { label: "About", to: "/about", hint: "Why this exists" },
  { label: "Account", to: "/account", hint: "Profile and settings" },
  { label: "Sign in", to: "/login", hint: "Or create an account" },
  { label: "Admin: manage blocks", to: "/admin", hint: "Add and edit the library" },
];

function score(hay, q) {
  if (!q) return 1;
  hay = hay.toLowerCase();
  if (hay.startsWith(q)) return 3;
  if (hay.includes(" " + q)) return 2;
  if (hay.includes(q)) return 1;
  return 0;
}

export default function Palette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const blocks = useBlocks();
  const input = useRef(null);
  const list = useRef(null);

  useEffect(() => {
    const on = (v) => setOpen(v);
    listeners.add(on);
    const key = (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "");
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "/" && !typing) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      listeners.delete(on);
      window.removeEventListener("keydown", key);
    };
  }, []);

  useEffect(() => {
    lockScroll(open);
    // reset on close, so nothing typed right after opening is wiped
    if (!open) {
      setQ("");
      setSel(0);
    }
  }, [open]);

  const needle = q.trim().toLowerCase();
  const results = useMemo(() => {
    const b = blocks
      .map((x) => ({ s: score(x.title + " " + x.id + " " + x.category + " " + x.languages.join(" ") + " " + x.note, needle), x }))
      .filter((r) => r.s > 0)
      .sort((a, z) => z.s - a.s)
      .slice(0, needle ? 8 : 5)
      .map(({ s, x }) => ({ s, group: "Blocks", label: x.title, hint: x.category + " · " + x.languages.join(", "), to: "/blocks/" + x.id, icon: "▦" }));
    const p = PAGES.map((x) => ({ s: score(x.label + " " + x.hint, needle), x }))
      .filter((r) => r.s > 0)
      .sort((a, z) => z.s - a.s)
      .slice(0, needle ? 5 : 6)
      .map(({ s, x }) => ({ s, group: "Pages", ...x, icon: "↗" }));
    const d = needle
      ? DOCS.map((x) => ({ s: score(x.title + " " + x.summary, needle), x }))
          .filter((r) => r.s > 0)
          .sort((a, z) => z.s - a.s)
          .slice(0, 4)
          .map(({ s, x }) => ({ s, group: "Docs", label: x.title, hint: x.summary, to: "/docs/" + x.id, icon: "§" }))
      : [];
    // the group with the strongest match comes first
    const best = (g) => (g.length ? g[0].s : 0);
    const all = [b, d, p].sort((x, y) => best(y) - best(x)).flat();
    return all;
  }, [needle, q, blocks]);

  useEffect(() => setSel(0), [needle]);

  useEffect(() => {
    list.current?.querySelector('[data-sel="true"]')?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  if (!open) return null;

  const choose = (r) => {
    setOpen(false);
    go(r.to, r.query);
  };

  const onKey = (e) => {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((v) => Math.min(results.length - 1, v + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((v) => Math.max(0, v - 1));
    } else if (e.key === "Enter" && results[sel]) {
      e.preventDefault();
      choose(results[sel]);
    }
  };

  let lastGroup = "";
  return (
    <div className="pal-back" onMouseDown={() => setOpen(false)} role="presentation">
      <div className="pal mac" role="dialog" aria-modal="true" aria-label="Search" onMouseDown={(e) => e.stopPropagation()}>
        <div className="pal-top">
          <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13.5 13.5 4 4" strokeLinecap="round" />
          </svg>
          <input
            ref={input}
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search blocks, docs and pages…"
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
            aria-controls="pal-list"
          />
          <kbd className="mono" onClick={() => setOpen(false)}>
            esc
          </kbd>
        </div>
        <ul className="pal-list" id="pal-list" ref={list} role="listbox" data-lenis-prevent>
          {results.map((r, i) => {
            const head = r.group !== lastGroup;
            lastGroup = r.group;
            return (
              <li key={r.group + r.label} role="presentation">
                {head && <p className="pal-group mono">{r.group}</p>}
                <button
                  role="option"
                  aria-selected={i === sel}
                  data-sel={i === sel}
                  className={i === sel ? "on" : ""}
                  onMouseMove={() => setSel(i)}
                  onClick={() => choose(r)}
                >
                  <span className="pal-ico" aria-hidden="true">
                    {r.icon}
                  </span>
                  <span className="pal-label">{r.label}</span>
                  <small>{r.hint}</small>
                </button>
              </li>
            );
          })}
          {!results.length && <li className="pal-none mono">Nothing found. Try "retry" or "csrf".</li>}
        </ul>
        <div className="pal-foot mono">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>↵</kbd> open
          </span>
          <span>
            <kbd>/</kbd> anywhere to search
          </span>
        </div>
      </div>
    </div>
  );
}
