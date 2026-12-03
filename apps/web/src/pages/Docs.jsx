import { useState } from "react";
import Page from "../components/Page.jsx";
import { DOCS, docById } from "../data/docs.jsx";
import { go, Link } from "../lib/route.jsx";
import { toast } from "../components/Toast.jsx";
import NotFound from "./NotFound.jsx";
import "./pages.css";

const GROUPS = [...new Set(DOCS.map((d) => d.group))];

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

export default function Docs({ section }) {
  const doc = docById(section || "introduction");
  if (!doc) return <NotFound what="doc" />;
  const i = DOCS.indexOf(doc);
  const prev = DOCS[i - 1];
  const next = DOCS[i + 1];

  return (
    <Page className="docs">
      <div className="docs-layout">
        <aside className="docs-side">
          <p className="eyebrow">Docs</p>
          {GROUPS.map((g) => (
            <div key={g} className="docs-group">
              <h3 className="mono">{g}</h3>
              <ul>
                {DOCS.filter((d) => d.group === g).map((d) => (
                  <li key={d.id}>
                    <Link to={"/docs/" + d.id} className={d.id === doc.id ? "on" : ""} aria-current={d.id === doc.id ? "page" : undefined}>
                      {d.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <select className="docs-jump mac" value={doc.id} onChange={(e) => go("/docs/" + e.target.value)} aria-label="Jump to a page">
            {DOCS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.group} · {d.title}
              </option>
            ))}
          </select>
        </aside>

        <article className="doc" key={doc.id}>
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link> / <Link to="/docs">Docs</Link> / <b>{doc.title}</b>
          </nav>
          <h1>{doc.title}</h1>
          <p className="doc-summary">{doc.summary}</p>
          <div className="doc-body">{doc.body}</div>

          <Helpful id={doc.id} />

          <nav className="pager" aria-label="Docs pages">
            {prev ? (
              <button onClick={() => go("/docs/" + prev.id)}>
                <small className="mono">← Previous</small>
                {prev.title}
              </button>
            ) : (
              <span />
            )}
            {next ? (
              <button onClick={() => go("/docs/" + next.id)}>
                <small className="mono">Next →</small>
                {next.title}
              </button>
            ) : (
              <button onClick={() => go("/browse")}>
                <small className="mono">Done reading →</small>
                Browse the blocks
              </button>
            )}
          </nav>
        </article>
      </div>
    </Page>
  );
}
