import Page, { PageHead } from "../components/Page.jsx";
import { toast } from "../components/Toast.jsx";
import { actions, useStore } from "../lib/store.js";
import { go, Link } from "../lib/route.jsx";
import "./pages.css";

const COLUMNS = [
  {
    id: "now",
    title: "Now",
    note: "Being built",
    items: [
      { id: "cli", t: "Command line", d: "infra add, search and list, with tests written alongside.", tag: "Tools", base: 128, link: "/tools/cli" },
      { id: "registry", t: "Public registry", d: "Blocks served from packages/registry as the single source of truth.", tag: "Platform", base: 96 },
      { id: "session-cookies", t: "Session cookies", d: "Signed, rotating session cookies with sane defaults.", tag: "Auth block", base: 84 },
    ],
  },
  {
    id: "next",
    title: "Next",
    note: "Designed, not started",
    items: [
      { id: "claude", t: "Claude plugin", d: "search_blocks, get_block and add_block as plugin tools.", tag: "Tools", base: 212, link: "/tools/claude" },
      { id: "vscode", t: "VS Code extension", d: "Add a block from the command palette.", tag: "Tools", base: 143, link: "/tools/vscode" },
      { id: "webhooks", t: "Webhook signatures", d: "Verify and sign webhooks with replay protection.", tag: "Security block", base: 77 },
      { id: "python", t: "Python blocks", d: "The first ten blocks, ported with pytest suites.", tag: "Language", base: 164 },
    ],
  },
  {
    id: "later",
    title: "Later",
    note: "Ideas we like",
    items: [
      { id: "rust", t: "Rust blocks", d: "Starting with rate limiting and retries.", tag: "Language", base: 91 },
      { id: "updates", t: "Block update diffs", d: "See what changed upstream since you copied a block.", tag: "Platform", base: 58 },
      { id: "otel", t: "OpenTelemetry setup", d: "Tracing that works in one file, exporters included.", tag: "Observability block", base: 66 },
    ],
  },
];

function Item({ it }) {
  const voted = useStore((s) => !!s.votes[it.id]);
  return (
    <li className="rm-item mac">
      <span className="tag">{it.tag}</span>
      <h3>{it.t}</h3>
      <p>{it.d}</p>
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
