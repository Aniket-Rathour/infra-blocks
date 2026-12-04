import { useEffect, useMemo, useRef, useState } from "react";
import Page from "../components/Page.jsx";
import Markdown from "../lib/markdown.jsx";
import { useDocs } from "../lib/content.js";
import { useBlocks } from "../lib/store.js";
import { go, Link, useRoute } from "../lib/route.jsx";
import { toast } from "../components/Toast.jsx";
import NotFound from "./NotFound.jsx";
import "./pages.css";

function Helpful({ id }) {
  const [vote, setVote] = useState(null);
  return (
    <div className="doc-help mac">
      <span>{vote ? "Thanks for telling us." : "Was this page helpful?"}</span>
      {!vote && (
        <span className="doc-help-btns">
          {["Yes", "No"].map((v) => (
            <button
              key={v}
              onClick={() => {
                setVote(v);
                toast("Feedback sent", { sub: id + ": " + v.toLowerCase() });
              }}
            >
              {v}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}

// All the docs are one long page, in order: Introduction, then Quick start, and
// so on to the last one. The side list follows where you are, the address bar
// follows too, and the footer only comes after the final page.
export default function Docs({ section }) {
  const DOCS = useDocs();
  const route = useRoute(); // its counter changes on every real navigation, even to the same doc
  const nBlocks = useBlocks().length;
  const groups = useMemo(() => [...new Set(DOCS.map((d) => d.group))], [DOCS]);
  const wanted = section || DOCS[0]?.id;
  const [current, setCurrent] = useState(wanted);
  const jumping = useRef(0); // while a click is scrolling, the scroll-spy keeps quiet
  const els = useRef({});

  const scrollTo = (id, smooth) => {
    const el = els.current[id];
    if (!el) return;
    jumping.current = Date.now() + (smooth ? 900 : 200);
    setCurrent(id);
    if (id === DOCS[0]?.id) window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
    else el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  };

  // arriving on a page, or following a link to another doc: go to that article
  useEffect(() => {
    if (!wanted) return;
    scrollTo(wanted, document.documentElement.scrollTop > 0 && current !== wanted);
  }, [wanted, route.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // scroll-spy: whichever article crosses the upper third of the window is current
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        if (Date.now() < jumping.current) return;
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (!hit) return;
        const id = hit.target.dataset.id;
        setCurrent((c) => {
          if (c !== id) window.history.replaceState(null, "", "/docs/" + id);
          return id;
        });
      },
      { rootMargin: "-18% 0px -70% 0px" },
    );
    Object.values(els.current).forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [DOCS]);

  if (!DOCS.length || (section && !DOCS.some((d) => d.id === section))) return <NotFound what="doc" />;
  const cur = DOCS.find((d) => d.id === current) || DOCS[0];

  return (
    <Page className="docs docs-flow">
      <div className="docs-layout">
        <aside className="docs-side">
          <p className="eyebrow">Docs</p>
          {groups.map((g) => (
            <div key={g} className="docs-group">
              <h3 className="mono">{g}</h3>
              <ul>
                {DOCS.filter((d) => d.group === g).map((d) => (
                  <li key={d.id}>
                    <a
                      href={"/docs/" + d.id}
                      className={d.id === cur.id ? "on" : ""}
                      aria-current={d.id === cur.id ? "page" : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        window.history.replaceState(null, "", "/docs/" + d.id);
                        scrollTo(d.id, true);
                      }}
                    >
                      {d.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <select className="docs-jump mac" value={cur.id} onChange={(e) => scrollTo(e.target.value, true)} aria-label="Jump to a page">
            {DOCS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.group} · {d.title}
              </option>
            ))}
          </select>
        </aside>

        <div className="docs-stream">
          {DOCS.map((doc, i) => {
            const next = DOCS[i + 1];
            return (
              <article key={doc.id} className="doc" data-id={doc.id} id={"doc-" + doc.id} ref={(el) => (els.current[doc.id] = el)}>
                {i === 0 && (
                  <nav className="crumbs" aria-label="Breadcrumb">
                    <Link to="/">Home</Link> / <b>Docs</b>
                  </nav>
                )}
                <p className="doc-kicker mono">
                  {String(i + 1).padStart(2, "0")} · {doc.group}
                </p>
                <h1>{doc.title}</h1>
                <p className="doc-summary">{doc.summary}</p>
                <div className="doc-body">
                  <Markdown source={doc.body} vars={{ blocks: nBlocks }} />
                </div>

                <Helpful id={doc.id} />

                {next ? (
                  <button
                    className="doc-next"
                    onClick={() => {
                      window.history.replaceState(null, "", "/docs/" + next.id);
                      scrollTo(next.id, true);
                    }}
                  >
                    <small className="mono">Next ↓</small>
                    {next.title}
                  </button>
                ) : (
                  <button className="doc-next" onClick={() => go("/browse")}>
                    <small className="mono">That was the last page →</small>
                    Browse the blocks
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </Page>
  );
}
