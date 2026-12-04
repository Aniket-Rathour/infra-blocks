import { useRoute } from "../lib/route.jsx";
import { useEffect, useState } from "react";
import { CodeLines } from "../lib/highlight.jsx";
import MorphCode from "./MorphCode.jsx";
import { copyText, useFlash } from "../lib/dom.js";
import { refreshScroll } from "../lib/scroll.js";
import { actions, useStore } from "../lib/store.js";
import { FooterLinks } from "../sections/SiteFooter.jsx";
import { goBrowse } from "../lib/route.jsx";
import { toast } from "./Toast.jsx";
import { track } from "../lib/analytics.js";
import "../sections/SiteFooter.css";
import "./Page.css";
import Plate from "./Plate.jsx";

// The frame every inner page uses: soft lights, a centred column, and the
// same dark footer the landing page ends on.
export const isWorkshop = (r) => r.page === "admin" || (r.page === "aniket" && r.parts[1] === "admin");

export default function Page({ children, narrow, className = "", cta = true }) {
  const route = useRoute();
  useEffect(() => {
    // the page height changed; let smooth scrolling know
    const t = setTimeout(refreshScroll, 60);
    return () => clearTimeout(t);
  });
  return (
    <>
      <main className={"page " + className}>
        <div className={"page-inner page-enter" + (narrow ? " page-narrow" : "")}>{children}</div>
      </main>
      {!isWorkshop(route) && <PageFooter cta={cta} />}
    </>
  );
}

export function PageHead({ eyebrow, title, lede, solo, plate, children }) {
  return (
    <header className={"page-head" + (solo ? " solo" : "")}>
      <div>
        {children}
        {eyebrow && <p className="eyebrow" style={{ marginTop: children ? 26 : 0 }}>{eyebrow}</p>}
        <h1>{title}</h1>
      </div>
      {plate && <Plate name={plate} />}
      {lede && <p className="page-lede">{lede}</p>}
    </header>
  );
}

export function PageFooter({ cta = true }) {
  return (
    <footer className="site-footer page-foot">
      {cta && (
        <div className="pf-cta">
          <h2>
            <span>Stop rewriting.</span>
            <br />
            Start <i>shipping.</i>
          </h2>
          <button className="pf-btn" onClick={() => goBrowse()}>
            Browse blocks <span aria-hidden="true">↗</span>
          </button>
        </div>
      )}
      <FooterLinks compact />
    </footer>
  );
}

// A code panel with tabs (Source, Usage, Tests...) and a copy button.
export function CodePanel({ tabs, title }) {
  const [i, setI] = useState(0);
  const [label, flash] = useFlash("Copy", "Copied ✓");
  const cur = tabs[Math.min(i, tabs.length - 1)];
  return (
    <div className="code-panel mac win">
      <div className="win-bar">
        <span className="lights" aria-hidden="true">
          <i /> <i /> <i />
        </span>
        <div className="cp-tabs" role="tablist" aria-label={title || "Files"}>
          {tabs.map((t, k) => (
            <button key={t.label} role="tab" aria-selected={k === i} className={k === i ? "on" : ""} onClick={() => setI(k)}>
              {t.label}
            </button>
          ))}
        </div>
        <button
          className="cp-copy"
          onClick={async () => {
            if (await copyText(cur.code)) {
              flash();
              actions.countCopy();
              toast("Copied to clipboard", { sub: cur.label });
            }
          }}
        >
          {label}
        </button>
      </div>
      <div className="code-view anim mono" key={cur.label} tabIndex={0} data-lenis-prevent>
        {cur.morph ? <MorphCode code={cur.code} added={cur.added} /> : <CodeLines code={cur.code} added={cur.added} />}
      </div>
    </div>
  );
}

// A one-line shell command you can copy.
export function Command({ text, dark }) {
  const [label, flash] = useFlash("Copy", "Copied");
  return (
    <div className={"cmd " + (dark ? "mac-dark" : "mac")}>
      <code>{text}</code>
      <button
        onClick={async () => {
          if (await copyText(text)) {
            flash();
            if (/infra-blocks add/.test(text)) track("install");
            toast("Command copied", { sub: text });
          }
        }}
      >
        {label}
      </button>
    </div>
  );
}

const Star = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="currentColor" aria-hidden="true">
    <path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" />
  </svg>
);

const StarLine = () => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
    <path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" strokeLinejoin="round" />
  </svg>
);

export function SaveButton({ id, title, wide }) {
  const on = useStore((s) => s.saved.includes(id));
  return (
    <button
      className={"save-btn" + (on ? " on" : "") + (wide ? " wide" : "")}
      aria-pressed={on}
      aria-label={(on ? "Remove " : "Save ") + (title || id)}
      title={on ? "Saved" : "Save"}
      onClick={(e) => {
        e.stopPropagation();
        const now = actions.toggleSaved(id);
        toast(now ? "Saved" : "Removed from saved", { sub: title || id, icon: now ? "★" : "☆" });
      }}
    >
      {on ? <Star /> : <StarLine />}
      {wide && (on ? "Saved" : "Save")}
    </button>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="empty mac">
      <span className="empty-mark" aria-hidden="true">
        <i /> <i /> <i /> <i />
      </span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
