import { useState } from "react";
import Page, { PageHead } from "../components/Page.jsx";
import { Link } from "../lib/route.jsx";
import { useBlocks } from "../lib/store.js";
import { changelogDays } from "../lib/changelog.js";
import "./pages.css";

const ENTRIES = [
  {
    v: "0.6",
    date: "2026-12-01",
    title: "Every page, connected",
    kind: "Site",
    items: [
      "Block pages with source, usage, tests and notes in one place.",
      "Docs, roadmap, changelog, tools and submit pages.",
      "Search everything with ⌘K, or press / anywhere.",
      "Save blocks with the star and find them under Saved.",
    ],
  },
  {
    v: "0.5",
    date: "2026-11-30",
    title: "Rate limiter and circuit breaker",
    kind: "Blocks",
    items: ["Rate limiter: refill is now computed from one clock read.", "New: circuit breaker with a cool-down probe."],
    blocks: ["token-bucket", "circuit-breaker"],
  },
  {
    v: "0.4",
    date: "2026-11-24",
    title: "Auth blocks",
    kind: "Blocks",
    items: ["Password hashing moves to self-describing Argon2id strings.", "New: JWT signing with a strict algorithm check."],
    blocks: ["password-hashing", "jwt-signing"],
  },
  {
    v: "0.3",
    date: "2026-11-16",
    title: "Observability",
    kind: "Blocks",
    items: ["Log redaction now walks groups and nested attributes.", "New: request ID and structured logger."],
    blocks: ["log-redaction", "request-id", "structured-logger"],
  },
  {
    v: "0.2",
    date: "2026-11-02",
    title: "Security blocks",
    kind: "Blocks",
    items: ["CSRF protection, CORS allowlist and client IP."],
    blocks: ["csrf-protection", "cors-allowlist", "client-ip"],
  },
  {
    v: "0.1",
    date: "2026-10-18",
    title: "First light",
    kind: "Site",
    items: ["The landing page and the first blocks go live."],
  },
];

const KINDS = ["All", "Blocks", "Site"];

export default function Changelog() {
  const [kind, setKind] = useState("All");
  const blocks = useBlocks();
  // entries written by the workshop itself, from each block's save history
  const auto = changelogDays(blocks).map((d) => ({
    v: d.date,
    date: d.date,
    title: d.title,
    kind: "Blocks",
    auto: true,
    items: d.items.map((c) => (c.isNew ? "New: " : "") + c.title + " " + c.version + (c.note ? " · " + c.note : "")),
    blocks: d.items.map((c) => c.id),
  }));
  const list = [...auto, ...ENTRIES].sort((a, z) => (a.date < z.date ? 1 : a.date > z.date ? -1 : 0)).filter((e) => kind === "All" || e.kind === kind);
  return (
    <Page className="changelog" narrow>
      <PageHead
        plate="press"
        solo
        eyebrow="What changed"
        title={
          <>
            Change<i>log.</i>
          </>
        }
        lede="Blocks are copied, not installed, so nothing changes under you. This is where you see what improved."
      >
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link> / <Link to="/roadmap">Roadmap</Link> / <b>Changelog</b>
        </nav>
      </PageHead>

      <div className="chips-row" role="group" aria-label="Filter">
        {KINDS.map((k) => (
          <button key={k} className={"chip mac" + (kind === k ? " on" : "")} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k}
          </button>
        ))}
      </div>

      <ol className="cl-list">
        {list.map((e) => (
          <li key={e.v + e.title} className="cl-item">
            <div className="cl-meta mono">
              <b>{e.auto ? "live" : "v" + e.v}</b>
              <span>{new Date(e.date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span>
            </div>
            <div className="cl-card mac">
              <span className={"tag" + (e.kind === "Site" ? " tag-ink" : "")}>{e.kind}</span>
              {e.auto && <span className="tag cl-auto">From the workshop</span>}
              <h3>{e.title}</h3>
              <ul>
                {e.items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              {e.blocks && (
                <div className="cl-blocks">
                  {e.blocks.map((id) => (
                    <Link key={id} className="cl-chip mono" to={"/blocks/" + id}>
                      {id} ↗
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </Page>
  );
}
