import Page, { PageHead } from "../components/Page.jsx";
import { toast } from "../components/Toast.jsx";
import { actions, useStore } from "../lib/store.js";
import { useRoadmap } from "../lib/content.js";
import { go, Link } from "../lib/route.jsx";
import "./pages.css";

function Item({ it }) {
  const voted = useStore((s) => !!s.votes[it.id]);
  return (
    <li className="rm-item mac">
      <span className="tag">{it.tag}</span>
      <h3>{it.t}</h3>
      <p>{it.d}</p>
      {typeof it.progress === "number" && (
        <div className="rm-prog" aria-label={it.progress + "% done"}>
          <span className="rm-bar">
            <i style={{ width: it.progress + "%" }} />
          </span>
          <b className="mono">{it.progress}% done</b>
        </div>
      )}
      <div className="rm-foot">
        <button
          className={"rm-vote" + (voted ? " on" : "")}
          aria-pressed={voted}
          onClick={() => {
            actions.toggleVote(it.id);
            toast(voted ? "Vote removed" : "Voted", { sub: it.t, icon: voted ? "−" : "▲" });
          }}
        >
          <span aria-hidden="true">▲</span> {it.base + (voted ? 1 : 0)}
        </button>
        {it.link && (
          <button className="arrow-link" onClick={() => go(it.link)}>
            Details <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </li>
  );
}

export default function Roadmap() {
  const COLUMNS = useRoadmap();
  const votes = useStore((s) => Object.keys(s.votes).length);
  return (
    <Page className="roadmap">
      <PageHead
        plate="flock"
        eyebrow="Built in public"
        title={
          <>
            The <i>roadmap.</i>
          </>
        }
        lede="What we are building now, what comes next, and what we would like to get to. Vote for what you need and it moves up."
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <b>Roadmap</b>
        </nav>
      </PageHead>

      <div className="rm-bar">
        <p className="mono">
          {votes ? "You have voted for " + votes + (votes === 1 ? " item" : " items") : "Click ▲ to vote"}
        </p>
        <div className="rm-links">
          <Link className="btn btn-line" to="/changelog">
            Changelog
          </Link>
          <Link className="btn btn-ink" to="/submit">
            Request a block ↗
          </Link>
        </div>
      </div>

      <div className="rm-cols">
        {COLUMNS.map((c) => (
          <section key={c.id} className={"rm-col rm-" + c.id}>
            <header>
              <h2>{c.title}</h2>
              <span className="mono">
                {c.note} · {c.items.length}
              </span>
            </header>
            <ul>
              {c.items.map((it) => (
                <Item key={it.id} it={it} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  );
}
